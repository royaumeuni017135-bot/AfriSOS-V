import { EmergencyContact, TrustedContactStatus } from '../types';
import { UserRepository } from './UserRepository';
import { auth } from '../config/firebase';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';

const CONTACTS_STORAGE_KEY = 'afrisos_emergency_contacts_v1';
const CONTACTS_QUEUE_KEY = 'afrisos_emergency_contacts_queue_v1';
const CONTACTS_MIGRATED_KEY = 'afrisos_emergency_contacts_migrated_v1';
const LAST_KNOWN_GPS_KEY = 'afrisos_last_known_gps_v1';

export interface TrustedContactsSyncQueue {
  upserts: EmergencyContact[];
  deletedIds: string[];
  deletedPhones: string[];
}

export interface LastKnownGpsPosition {
  lat: number;
  lng: number;
  city?: string;
  addressName?: string;
  updatedAt: string;
}

function normalizePhoneDigits(phone: string): string {
  return String(phone || '').replace(/[^0-9]/g, '');
}

/**
 * Deux écritures du même numéro (« 0707070707 » vs « +225 07 07 07 07 07 »)
 * doivent être reconnues comme le même proche : on compare les 8 derniers chiffres.
 */
function samePhoneDigits(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length < 8 || b.length < 8) return false;
  return a.slice(-8) === b.slice(-8);
}

export class EmergencyContactRepository {
  private static getCurrentUid(): string {
    try {
      if (auth?.currentUser?.uid) {
        return auth.currentUser.uid;
      }
      const user = UserRepository.get();
      if (user && user.id && user.id !== 'guest_user_id') {
        return user.id;
      }
    } catch {
      // ignore
    }
    return 'guest';
  }

  private static async getAuthToken(tokenOverride?: string): Promise<string | null> {
    if (tokenOverride) return tokenOverride;
    try {
      if (auth?.currentUser && typeof auth.currentUser.getIdToken === 'function') {
        return await auth.currentUser.getIdToken();
      }
    } catch {
      // ignore
    }
    return null;
  }

  static getAll(): EmergencyContact[] {
    try {
      const uid = this.getCurrentUid();
      const key = `${CONTACTS_STORAGE_KEY}_${uid}`;
      let raw = localStorage.getItem(key);
      if (!raw && uid !== 'guest') {
        const legacyRaw = localStorage.getItem(CONTACTS_STORAGE_KEY);
        if (legacyRaw) {
          localStorage.setItem(key, legacyRaw);
          localStorage.removeItem(CONTACTS_STORAGE_KEY);
          raw = legacyRaw;
        }
      }
      if (!raw) {
        return [];
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map((c: EmergencyContact) => ({
        ...c,
        status: (c.status || 'PENDING') as TrustedContactStatus
      }));
    } catch {
      return [];
    }
  }

  static saveAll(contacts: EmergencyContact[]): void {
    try {
      const key = `${CONTACTS_STORAGE_KEY}_${this.getCurrentUid()}`;
      const normalized = contacts.map((c) => ({
        ...c,
        status: (c.status || 'PENDING') as TrustedContactStatus
      }));
      localStorage.setItem(key, JSON.stringify(normalized));
    } catch (e) {
      console.error('[EmergencyContactRepository] Failed to save contacts:', e);
    }
  }

  static getSyncQueue(): TrustedContactsSyncQueue {
    try {
      const uid = this.getCurrentUid();
      const raw = localStorage.getItem(`${CONTACTS_QUEUE_KEY}_${uid}`);
      if (!raw) return { upserts: [], deletedIds: [], deletedPhones: [] };
      const parsed = JSON.parse(raw);
      return {
        upserts: Array.isArray(parsed?.upserts) ? parsed.upserts : [],
        deletedIds: Array.isArray(parsed?.deletedIds) ? parsed.deletedIds : [],
        deletedPhones: Array.isArray(parsed?.deletedPhones) ? parsed.deletedPhones : []
      };
    } catch {
      return { upserts: [], deletedIds: [], deletedPhones: [] };
    }
  }

  static saveSyncQueue(queue: TrustedContactsSyncQueue): void {
    try {
      const uid = this.getCurrentUid();
      localStorage.setItem(`${CONTACTS_QUEUE_KEY}_${uid}`, JSON.stringify(queue));
    } catch {
      // ignore
    }
  }

  static isMigrated(): boolean {
    try {
      const uid = this.getCurrentUid();
      if (uid === 'guest') return false;
      return localStorage.getItem(`${CONTACTS_MIGRATED_KEY}_${uid}`) === '1';
    } catch {
      return false;
    }
  }

  static markMigrated(): void {
    try {
      const uid = this.getCurrentUid();
      if (uid === 'guest') return;
      localStorage.setItem(`${CONTACTS_MIGRATED_KEY}_${uid}`, '1');
    } catch {
      // ignore
    }
  }

  static add(contact: Omit<EmergencyContact, 'id'>): EmergencyContact[] {
    const contacts = this.getAll();
    if (!assertEmailVerifiedForAction()) {
      return contacts;
    }
    // Un numéro déjà présent n'est jamais ajouté une 2e fois.
    const newDigits = normalizePhoneDigits(contact.phone);
    if (newDigits && contacts.some((c) => samePhoneDigits(normalizePhoneDigits(c.phone), newDigits))) {
      return contacts;
    }
    const newContact: EmergencyContact = {
      ...contact,
      id: `cnt_${Date.now()}`,
      status: (contact.status || 'PENDING') as TrustedContactStatus
    };
    const updated = [newContact, ...contacts];
    this.saveAll(updated);

    // Enqueue for cloud sync (works offline & flushes on reconnect)
    const queue = this.getSyncQueue();
    const digits = normalizePhoneDigits(newContact.phone);
    queue.upserts = [
      newContact,
      ...queue.upserts.filter((u) => normalizePhoneDigits(u.phone) !== digits)
    ];
    queue.deletedPhones = queue.deletedPhones.filter((p) => normalizePhoneDigits(p) !== digits);
    this.saveSyncQueue(queue);

    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      void this.syncWithServer().catch(() => {});
    }

    return updated;
  }

  static remove(id: string): EmergencyContact[] {
    const contacts = this.getAll();
    if (!assertEmailVerifiedForAction()) {
      return contacts;
    }
    const removed = contacts.find((c) => c.id === id);
    const updated = contacts.filter((c) => c.id !== id);
    this.saveAll(updated);

    // Enqueue deletion for cloud sync
    const queue = this.getSyncQueue();
    if (!queue.deletedIds.includes(id)) {
      queue.deletedIds.push(id);
    }
    if (removed?.phone && !removed.phone.includes('*')) {
      const digits = normalizePhoneDigits(removed.phone);
      queue.upserts = queue.upserts.filter((u) => normalizePhoneDigits(u.phone) !== digits);
      if (!queue.deletedPhones.includes(removed.phone)) {
        queue.deletedPhones.push(removed.phone);
      }
    } else {
      queue.upserts = queue.upserts.filter((u) => u.id !== id);
    }
    this.saveSyncQueue(queue);

    if (typeof navigator === 'undefined' || navigator.onLine !== false) {
      void this.syncWithServer().catch(() => {});
    }

    return updated;
  }

  static mergeLocalAndServerContacts(
    localContacts: EmergencyContact[],
    serverContacts: EmergencyContact[],
    deletedIds: string[] = [],
    deletedPhones: string[] = []
  ): EmergencyContact[] {
    const deletedIdSet = new Set(deletedIds);
    const deletedDigitsSet = new Set(deletedPhones.map(normalizePhoneDigits).filter(Boolean));

    const result: EmergencyContact[] = [];
    const matchedLocalIndices = new Set<number>();

    for (const srv of serverContacts) {
      if (deletedIdSet.has(srv.id)) continue;
      const srvDigits = normalizePhoneDigits(srv.phone || '');
      if (srvDigits && deletedDigitsSet.has(srvDigits)) continue;

      const localIdx = localContacts.findIndex((loc, idx) => {
        if (matchedLocalIndices.has(idx)) return false;
        if (loc.id === srv.id) return true;
        const locDigits = normalizePhoneDigits(loc.phone || '');
        return Boolean(srvDigits && locDigits && samePhoneDigits(srvDigits, locDigits));
      });

      if (localIdx !== -1) {
        matchedLocalIndices.add(localIdx);
        const loc = localContacts[localIdx];
        const bestPhone =
          srv.phone && !srv.phone.includes('*')
            ? srv.phone
            : loc.phone && !loc.phone.includes('*')
              ? loc.phone
              : srv.phone || loc.phone;
        result.push({
          ...loc,
          ...srv,
          id: srv.id || loc.id,
          name: srv.name || loc.name,
          relation: srv.relation || loc.relation,
          phone: bestPhone,
          whatsappEnabled: srv.whatsappEnabled !== undefined ? srv.whatsappEnabled : loc.whatsappEnabled,
          status: (srv.status || loc.status || 'PENDING') as TrustedContactStatus,
          inviteUrl: loc.inviteUrl || srv.inviteUrl,
          inviteToken: loc.inviteToken || srv.inviteToken,
          inviteExpiresAt: srv.inviteExpiresAt || loc.inviteExpiresAt || null
        });
      } else {
        result.push({
          ...srv,
          status: (srv.status || 'PENDING') as TrustedContactStatus
        });
      }
    }

    // Keep any local contacts that were not deleted and not yet on server
    localContacts.forEach((loc, idx) => {
      if (matchedLocalIndices.has(idx)) return;
      if (deletedIdSet.has(loc.id)) return;
      const locDigits = normalizePhoneDigits(loc.phone || '');
      if (locDigits && deletedDigitsSet.has(locDigits)) return;
      result.push({
        ...loc,
        status: (loc.status || 'PENDING') as TrustedContactStatus
      });
    });

    // Sécurité anti-doublon : un même id ou un même numéro n'apparaît qu'une seule fois.
    const seenIds = new Set<string>();
    const seenDigits: string[] = [];
    return result.filter((c) => {
      const d = normalizePhoneDigits(c.phone || '');
      const isMasked = String(c.phone || '').includes('*');
      if (seenIds.has(c.id)) return false;
      if (d && !isMasked && seenDigits.some((x) => samePhoneDigits(x, d))) return false;
      seenIds.add(c.id);
      if (d && !isMasked) seenDigits.push(d);
      return true;
    });
  }

  static async syncWithServer(tokenOverride?: string): Promise<EmergencyContact[]> {
    const localContacts = this.getAll();
    if (!assertEmailVerifiedForAction({ silent: true })) {
      return localContacts;
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return localContacts;
    }

    const uid = this.getCurrentUid();
    if (uid === 'guest' && !tokenOverride) {
      return localContacts;
    }

    const token = await this.getAuthToken(tokenOverride);
    if (!token) {
      return localContacts;
    }

    const queue = this.getSyncQueue();
    const migrated = this.isMigrated();

    // One-time migration: push all existing localStorage contacts to server on first sync
    const upsertsMap = new Map<string, EmergencyContact>();
    if (!migrated) {
      for (const c of localContacts) {
        const key = normalizePhoneDigits(c.phone) || c.id;
        upsertsMap.set(key, c);
      }
    }
    for (const c of queue.upserts) {
      const key = normalizePhoneDigits(c.phone) || c.id;
      upsertsMap.set(key, c);
    }

    const contactsToPush = Array.from(upsertsMap.values());

    try {
      const response = await fetch('/api/contacts/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          contacts: contactsToPush,
          deletedIds: queue.deletedIds,
          deletedPhones: queue.deletedPhones
        })
      });

      if (!response.ok) {
        return localContacts;
      }

      const data = await response.json();
      const serverContacts: EmergencyContact[] = Array.isArray(data?.contacts) ? data.contacts : [];
      const merged = this.mergeLocalAndServerContacts(
        localContacts,
        serverContacts,
        queue.deletedIds,
        queue.deletedPhones
      );

      this.saveAll(merged);
      this.markMigrated();
      this.saveSyncQueue({ upserts: [], deletedIds: [], deletedPhones: [] });
      return merged;
    } catch {
      // Offline or transient network error: keep local contacts and sync queue intact
      return localContacts;
    }
  }

  static async inviteContact(
    contact: EmergencyContact,
    tokenOverride?: string
  ): Promise<{
    ok: boolean;
    contactId?: string;
    status?: TrustedContactStatus;
    token?: string;
    inviteUrl?: string;
    invitePath?: string;
    inviterName?: string;
    expiresAt?: string;
    alreadyVerified?: boolean;
    error?: string;
  }> {
    if (!assertEmailVerifiedForAction()) {
      return {
        ok: false,
        error: UNVERIFIED_EMAIL_ACTION_MESSAGE
      };
    }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return {
        ok: false,
        error: 'Connexion internet requise pour générer le lien de vérification.'
      };
    }

    const token = await this.getAuthToken(tokenOverride);
    if (!token) {
      return {
        ok: false,
        error: 'Connecte-toi pour générer un lien de vérification.'
      };
    }

    try {
      const response = await fetch('/api/contacts/invite', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          phone: contact.phone,
          name: contact.name,
          relation: contact.relation,
          whatsappEnabled: contact.whatsappEnabled,
          mode: 'link',
          sendSms: false
        })
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.success) {
        return {
          ok: false,
          error: data?.error || "Impossible de générer le lien d'invitation."
        };
      }

      const origin = typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin.replace(/\/+$/, '')
        : 'https://afrisos.online';
      const invitePath = data.invitePath || (data.token ? `/c/${data.token}` : '');
      const inviteUrl = invitePath ? `${origin}${invitePath}` : data.inviteUrl;

      const currentContacts = this.getAll();
      const targetDigits = normalizePhoneDigits(contact.phone);
      const updated = currentContacts.map((c) => {
        const cDigits = normalizePhoneDigits(c.phone);
        if (c.id === contact.id || (targetDigits && samePhoneDigits(cDigits, targetDigits))) {
          return {
            ...c,
            id: data.contactId || c.id,
            phoneMasked: data.phoneMasked || c.phoneMasked,
            status: (data.status || c.status || 'PENDING') as TrustedContactStatus,
            inviteToken: data.token || c.inviteToken,
            inviteUrl: inviteUrl || c.inviteUrl,
            inviteExpiresAt: data.expiresAt || c.inviteExpiresAt || null
          };
        }
        return c;
      });
      const seenInviteIds = new Set<string>();
      this.saveAll(updated.filter((c) => (seenInviteIds.has(c.id) ? false : (seenInviteIds.add(c.id), true))));

      return {
        ok: true,
        contactId: data.contactId,
        status: data.status || 'PENDING',
        token: data.token,
        inviteUrl,
        invitePath,
        inviterName: data.inviterName,
        expiresAt: data.expiresAt,
        alreadyVerified: Boolean(data.alreadyVerified)
      };
    } catch {
      return {
        ok: false,
        error: "Erreur réseau lors de la génération du lien d'invitation."
      };
    }
  }

  static saveLastKnownPosition(pos: {
    lat: number;
    lng: number;
    city?: string;
    addressName?: string;
  }): void {
    try {
      if (typeof pos.lat !== 'number' || typeof pos.lng !== 'number') return;
      if (Math.abs(pos.lat - 5.3484) < 0.0001 && Math.abs(pos.lng - -4.0305) < 0.0001) return;
      const payload: LastKnownGpsPosition = {
        lat: pos.lat,
        lng: pos.lng,
        city: pos.city,
        addressName: pos.addressName,
        updatedAt: new Date().toISOString()
      };
      localStorage.setItem(LAST_KNOWN_GPS_KEY, JSON.stringify(payload));
    } catch {
      // ignore
    }
  }

  static getLastKnownPosition(): LastKnownGpsPosition | null {
    try {
      const raw = localStorage.getItem(LAST_KNOWN_GPS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (typeof parsed?.lat === 'number' && typeof parsed?.lng === 'number') {
        return parsed as LastKnownGpsPosition;
      }
      return null;
    } catch {
      return null;
    }
  }
}

