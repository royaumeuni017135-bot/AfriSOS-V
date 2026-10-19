import { EmergencyContact } from '../types';
import { UserRepository } from './UserRepository';
import { auth } from '../config/firebase';

const CONTACTS_STORAGE_KEY = 'afrisos_emergency_contacts_v1';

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
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  static saveAll(contacts: EmergencyContact[]): void {
    try {
      const key = `${CONTACTS_STORAGE_KEY}_${this.getCurrentUid()}`;
      localStorage.setItem(key, JSON.stringify(contacts));
    } catch (e) {
      console.error('[EmergencyContactRepository] Failed to save contacts:', e);
    }
  }

  static add(contact: Omit<EmergencyContact, 'id'>): EmergencyContact[] {
    const contacts = this.getAll();
    const newContact: EmergencyContact = {
      ...contact,
      id: `cnt_${Date.now()}`
    };
    const updated = [newContact, ...contacts];
    this.saveAll(updated);
    return updated;
  }

  static remove(id: string): EmergencyContact[] {
    const contacts = this.getAll();
    const updated = contacts.filter(c => c.id !== id);
    this.saveAll(updated);
    return updated;
  }
}
