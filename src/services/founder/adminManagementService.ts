import { db } from '../../config/firebase';
import { 
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  getDocs, 
  onSnapshot, 
  query, 
  orderBy, 
  limit 
} from 'firebase/firestore';
import { PublicationService } from '../PublicationService';

export const SUPREME_FOUNDER_EMAILS = [
  'jhs.kmj7@gmail.com'
];

export function isSupremeFounder(email?: string | null, userId?: string | null): boolean {
  if (!email && !userId) return false;
  const cleanEmail = (email || '').toLowerCase().trim();
  if (SUPREME_FOUNDER_EMAILS.includes(cleanEmail)) return true;
  if (userId === 'founder_primary' || userId === 'usr_founder') return true;
  return false;
}

export interface RegisteredUser {
  id: string; // ID Firestore réel (Firebase UID)
  name: string;
  email: string;
  city: string;
  trustScore: number;
  role: 'USER' | 'SENTINEL' | 'DRIVER' | 'PRO' | 'MODERATOR' | 'ADMIN' | 'FOUNDER';
  displayRole?: 'COFOUNDER' | 'ADMIN' | string;
  isFounder?: boolean;
  isCoFounder?: boolean;
  status: 'ACTIVE' | 'SUSPENDED';
  contributionsCount: number;
  photoURL?: string;
  createdAt?: string;
  updatedAt?: string;
  isRealDoc?: boolean;
}

export type AdminPermission =
  | 'users.read'
  | 'moderation.manage'
  | 'sentinels.manage'
  | 'support.manage'
  | 'alerts.manage'
  | 'broadcast.manage'
  | 'deployment.manage'
  | 'business.manage'
  | 'intelligence.manage';

export interface PermissionDefinition {
  key: AdminPermission;
  label: string;
  category: 'GÉNÉRAL' | 'SÉCURITÉ' | 'OPÉRATIONS' | 'SENSIBLE';
  description: string;
  isSensitive?: boolean;
}

export const ADMIN_PERMISSION_DEFINITIONS: PermissionDefinition[] = [
  { key: 'users.read', label: 'Consulter les utilisateurs', category: 'GÉNÉRAL', description: 'Recherche et consultation des profils utilisateurs' },
  { key: 'moderation.manage', label: 'Modération & Litiges', category: 'SÉCURITÉ', description: 'Valider les signalements et trancher les litiges' },
  { key: 'sentinels.manage', label: 'Accréditer les Sentinelles', category: 'SÉCURITÉ', description: 'Gérer les promotions et badges des Sentinelles' },
  { key: 'support.manage', label: 'Assistance 24/7', category: 'OPÉRATIONS', description: 'Répondre aux tickets de support et citoyens' },
  { key: 'alerts.manage', label: 'Alertes de Sécurité', category: 'OPÉRATIONS', description: 'Créer, diffuser et clôturer les alertes de sécurité' },
  { key: 'broadcast.manage', label: 'Décrets & Broadcast', category: 'OPÉRATIONS', description: 'Émettre des diffusions d\'urgence ciblées' },
  { key: 'deployment.manage', label: 'Déploiement & Modules', category: 'SENSIBLE', description: 'Activer, désactiver ou restreindre les modules applicatifs', isSensitive: true },
  { key: 'business.manage', label: 'Gestion Business B2B', category: 'GÉNÉRAL', description: 'Accès aux comptes partenaires et flottes' },
  { key: 'intelligence.manage', label: 'Analytics & Supervision IA', category: 'GÉNÉRAL', description: 'Supervision des indicateurs globaux du réseau' }
];

export const DEFAULT_ADMIN_PERMISSIONS: Record<AdminPermission, boolean> = {
  'users.read': true,
  'moderation.manage': true,
  'sentinels.manage': true,
  'support.manage': true,
  'alerts.manage': true,
  'broadcast.manage': false,
  'deployment.manage': false, // Sensible - décoché par défaut
  'business.manage': false,
  'intelligence.manage': false
};

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  city: string;
  role: 'ADMIN';
  displayRole?: 'COFOUNDER' | 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED';
  permissions: Record<AdminPermission, boolean>;
  promotedAt: string;
  promotedBy: string;
  updatedAt?: string;
  isFirestoreDoc?: boolean;
}

export interface AdminAuditLog {
  id: string;
  actorId: string;
  actorName: string;
  targetUserId: string;
  targetUserName: string;
  action: 'PROMOTE_ADMIN' | 'UPDATE_PERMISSIONS' | 'REVOKE_ADMIN' | 'SUSPEND_ADMIN' | 'RESTORE_ADMIN';
  permissionsGranted?: string[];
  details: string;
  timestamp: string;
  isFirestoreDoc?: boolean;
}

const ADMIN_STORAGE_KEY = 'afrisos_admin_users_v1';
const AUDIT_STORAGE_KEY = 'afrisos_admin_audit_v1';

const INITIAL_ADMINS: AdminUser[] = [
  {
    id: 'usr_04',
    name: 'Fatou Bamba',
    email: 'fatou.bamba@afrisos.org',
    city: 'Abidjan - Abobo',
    role: 'ADMIN',
    status: 'ACTIVE',
    permissions: { ...DEFAULT_ADMIN_PERMISSIONS, 'broadcast.manage': true },
    promotedAt: new Date(Date.now() - 30 * 86400000).toISOString(),
    promotedBy: 'Fondateur Suprême (jhs.kmj7@gmail.com)',
    isFirestoreDoc: false
  },
  {
    id: 'usr_02',
    name: 'Awa Koné',
    email: 'awa.kone@afrisos.org',
    city: 'Abidjan - Cocody',
    role: 'ADMIN',
    status: 'ACTIVE',
    permissions: { ...DEFAULT_ADMIN_PERMISSIONS, 'intelligence.manage': true },
    promotedAt: new Date(Date.now() - 14 * 86400000).toISOString(),
    promotedBy: 'Fondateur Suprême (jhs.kmj7@gmail.com)',
    isFirestoreDoc: false
  }
];

const INITIAL_AUDITS: AdminAuditLog[] = [
  {
    id: 'audit_init_1',
    actorId: 'founder_primary',
    actorName: 'Fondateur Suprême',
    targetUserId: 'usr_04',
    targetUserName: 'Fatou Bamba',
    action: 'PROMOTE_ADMIN',
    permissionsGranted: ['users.read', 'moderation.manage', 'sentinels.manage', 'support.manage', 'alerts.manage', 'broadcast.manage'],
    details: 'Nomination d\'administrateur délégué secteur Abidjan Nord',
    timestamp: new Date(Date.now() - 30 * 86400000).toISOString(),
    isFirestoreDoc: false
  },
  {
    id: 'audit_init_2',
    actorId: 'founder_primary',
    actorName: 'Fondateur Suprême',
    targetUserId: 'usr_02',
    targetUserName: 'Awa Koné',
    action: 'PROMOTE_ADMIN',
    permissionsGranted: ['users.read', 'moderation.manage', 'sentinels.manage', 'support.manage', 'alerts.manage', 'intelligence.manage'],
    details: 'Nomination d\'administrateur délégué secteur Abidjan Est',
    timestamp: new Date(Date.now() - 14 * 86400000).toISOString(),
    isFirestoreDoc: false
  }
];

export class AdminManagementService {
  /**
   * Écoute en temps réel des administrateurs depuis Firestore collection /adminPermissions
   */
  static subscribeAdmins(callback: (admins: AdminUser[]) => void): () => void {
    if (!db) {
      callback(this.getAdminsLocal());
      return () => {};
    }

    try {
      const colRef = collection(db, 'adminPermissions');
      const unsubscribe = onSnapshot(
        colRef,
        (snapshot) => {
          if (!snapshot.empty) {
            const list: AdminUser[] = [];
            snapshot.forEach((d) => {
              const data = d.data();
              const email = (data.email || '').toLowerCase().trim();
              if (isSupremeFounder(email, d.id) || email === 'jhs.kmj7@gmail.com') {
                return; // Le fondateur suprême n'apparaît jamais dans la liste des administrateurs nommés
              }
              list.push({
                id: d.id,
                name: data.name || 'Administrateur',
                email: data.email || 'Non renseigné',
                city: data.city || 'Abidjan',
                role: 'ADMIN',
                displayRole: data.displayRole,
                status: data.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
                permissions: data.permissions || { ...DEFAULT_ADMIN_PERMISSIONS },
                promotedAt: data.promotedAt || new Date().toISOString(),
                promotedBy: data.promotedBy || 'Fondateur Suprême',
                updatedAt: data.updatedAt,
                isFirestoreDoc: true
              });

              if (data.displayRole === 'COFOUNDER' && data.email) {
                PublicationService.registerCofounderEmail(data.email);
              }
            });
            this.saveAdminsLocal(list);
            callback(list);
          } else {
            const local = this.getAdminsLocal();
            callback(local);
          }
        },
        (err) => {
          console.warn('[AdminManagementService] Erreur lecture Firestore /adminPermissions:', err?.message || err);
          callback(this.getAdminsLocal());
        }
      );
      return unsubscribe;
    } catch (e) {
      console.warn('[AdminManagementService] Subscription error:', e);
      callback(this.getAdminsLocal());
      return () => {};
    }
  }

  /**
   * Écoute en temps réel de tous les utilisateurs enregistrés dans Firestore (/users)
   * Aucune simulation : lit directement les profils citoyens créés en base de données.
   */
  static subscribeRegisteredUsers(callback: (users: RegisteredUser[]) => void): () => void {
    if (!db) {
      callback([]);
      return () => {};
    }

    try {
      const usersRef = collection(db, 'users');
      const q = query(usersRef, limit(300));
      return onSnapshot(
        q,
        (snapshot) => {
          const list: RegisteredUser[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            const rawRole = (data.role || (data.isAdmin ? 'ADMIN' : data.isFounder ? 'FOUNDER' : 'USER')).toUpperCase() as any;
            const displayRole = data.displayRole;
            const email = (data.email || '').toLowerCase().trim();

            // Le fondateur suprême unique (jhs.kmj7@gmail.com) n'apparaît jamais dans la liste des utilisateurs
            if (isSupremeFounder(email, docSnap.id) || email === 'jhs.kmj7@gmail.com') {
              return;
            }

            const isCoFounder = (displayRole === 'COFOUNDER' || data.isCoFounder === true) && !data.revokedAt && data.role !== 'USER';
            const isFounder = (!data.revokedAt && (rawRole === 'FOUNDER' || data.isFounder === true)) || isCoFounder;

            list.push({
              id: docSnap.id,
              name: data.displayName || data.name || data.fullName || 'Citoyen AfriSOS',
              email: data.email || 'Non renseigné',
              city: data.city || data.location?.city || 'Abidjan',
              trustScore: typeof data.trustScore === 'number' ? data.trustScore : 90,
              role: isCoFounder || isFounder ? 'FOUNDER' : rawRole,
              displayRole: isCoFounder ? 'COFOUNDER' : displayRole,
              isFounder,
              isCoFounder,
              status: data.status === 'SUSPENDED' ? 'SUSPENDED' : 'ACTIVE',
              contributionsCount: data.contributions || data.contributionsCount || data.contributionsTotal || 0,
              photoURL: data.photoURL || data.avatar,
              createdAt: data.createdAt,
              updatedAt: data.updatedAt,
              isRealDoc: true
            });
          });
          callback(list);
        },
        (error) => {
          console.warn('[AdminManagementService] Erreur écoute /users:', error);
          callback([]);
        }
      );
    } catch (e) {
      console.warn('[AdminManagementService] Erreur init écoute /users:', e);
      callback([]);
      return () => {};
    }
  }

  /**
   * Écoute en temps réel des logs d'audit admin depuis Firestore collection /adminAuditLogs
   */
  static subscribeAuditLogs(callback: (audits: AdminAuditLog[]) => void): () => void {
    if (!db) {
      callback(this.getAuditLogsLocal());
      return () => {};
    }

    try {
      const colRef = collection(db, 'adminAuditLogs');
      const q = query(colRef, orderBy('timestamp', 'desc'), limit(100));
      const unsubscribe = onSnapshot(
        q,
        (snapshot) => {
          if (!snapshot.empty) {
            const list: AdminAuditLog[] = [];
            snapshot.forEach((d) => {
              const data = d.data();
              list.push({
                id: d.id,
                actorId: data.actorId || 'founder',
                actorName: data.actorName || 'Fondateur Suprême',
                targetUserId: data.targetUserId || '',
                targetUserName: data.targetUserName || '',
                action: data.action || 'UPDATE_PERMISSIONS',
                permissionsGranted: data.permissionsGranted || [],
                details: data.details || '',
                timestamp: data.timestamp || new Date().toISOString(),
                isFirestoreDoc: true
              });
            });
            this.saveAuditLogsLocal(list);
            callback(list);
          } else {
            callback(this.getAuditLogsLocal());
          }
        },
        (err) => {
          console.warn('[AdminManagementService] Erreur lecture Firestore /adminAuditLogs:', err?.message || err);
          callback(this.getAuditLogsLocal());
        }
      );
      return unsubscribe;
    } catch (e) {
      console.warn('[AdminManagementService] Audit subscription error:', e);
      callback(this.getAuditLogsLocal());
      return () => {};
    }
  }

  static getAdminsLocal(): AdminUser[] {
    try {
      const raw = localStorage.getItem(ADMIN_STORAGE_KEY);
      if (!raw) {
        localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(INITIAL_ADMINS));
        return INITIAL_ADMINS;
      }
      return JSON.parse(raw);
    } catch (e) {
      console.error('Failed to parse admin users storage', e);
      return INITIAL_ADMINS;
    }
  }

  static getAuditLogsLocal(): AdminAuditLog[] {
    try {
      const raw = localStorage.getItem(AUDIT_STORAGE_KEY);
      if (!raw) {
        localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(INITIAL_AUDITS));
        return INITIAL_AUDITS;
      }
      return JSON.parse(raw);
    } catch (e) {
      console.error('Failed to parse admin audit logs storage', e);
      return INITIAL_AUDITS;
    }
  }

  private static saveAdminsLocal(admins: AdminUser[]): void {
    try {
      localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(admins));
    } catch (e) {
      console.error('Failed to save admins', e);
    }
  }

  private static saveAuditLogsLocal(logs: AdminAuditLog[]): void {
    try {
      localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(logs));
    } catch (e) {
      console.error('Failed to save audit log', e);
    }
  }

  private static async syncAuditLogFirestore(log: AdminAuditLog): Promise<void> {
    if (!db) return;
    try {
      const docRef = doc(db, 'adminAuditLogs', log.id);
      await setDoc(docRef, { ...log, isFirestoreDoc: true });
    } catch (e: any) {
      console.warn('[AdminManagementService] Non-blocking audit write warning:', e?.message || e);
    }
  }

  /**
   * Promouvoir un utilisateur au rôle Administrateur avec écriture Firestore
   */
  static async promoteUserToAdmin(
    actor: { id: string; name: string; isFounder: boolean },
    targetUser: { id: string; name: string; email: string; city?: string },
    permissions: Record<AdminPermission, boolean>,
    displayRole?: 'COFOUNDER' | 'ADMIN'
  ): Promise<AdminUser> {
    if (!actor.isFounder) {
      throw new Error('Action refusée : Seul le Fondateur Suprême possède l\'autorité pour nommer un administrateur.');
    }

    const activePermissions = Object.entries(permissions)
      .filter(([_, enabled]) => enabled)
      .map(([key, _]) => key);

    const nowIso = new Date().toISOString();
    const newAdmin: AdminUser = {
      id: targetUser.id,
      name: targetUser.name,
      email: targetUser.email,
      city: targetUser.city || 'Abidjan',
      role: 'ADMIN',
      ...(displayRole ? { displayRole } : {}),
      status: 'ACTIVE',
      permissions: { ...permissions },
      promotedAt: nowIso,
      promotedBy: actor.name,
      updatedAt: nowIso,
      isFirestoreDoc: true
    };

    // 1. Sauvegarde locale
    const admins = this.getAdminsLocal();
    const existingIndex = admins.findIndex(a => a.id === targetUser.id);
    if (existingIndex >= 0) {
      admins[existingIndex] = newAdmin;
    } else {
      admins.push(newAdmin);
    }
    this.saveAdminsLocal(admins);

    // 2. Journal d'audit
    const isCofounder = displayRole === 'COFOUNDER';
    const auditLog: AdminAuditLog = {
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      actorId: actor.id,
      actorName: actor.name,
      targetUserId: targetUser.id,
      targetUserName: targetUser.name,
      action: 'PROMOTE_ADMIN',
      permissionsGranted: activePermissions,
      details: isCofounder
        ? `Nomination au titre de Cofondateur (Rôle technique ADMIN avec ${activePermissions.length} permissions accordées).`
        : `Promotion au rôle Administrateur avec ${activePermissions.length} permissions accordées.`,
      timestamp: nowIso,
      isFirestoreDoc: true
    };

    const audits = [auditLog, ...this.getAuditLogsLocal()];
    this.saveAuditLogsLocal(audits);

    // 3. Écriture Firestore dans /adminPermissions, /users et /adminAuditLogs
    if (db) {
      try {
        const adminDocRef = doc(db, 'adminPermissions', targetUser.id);
        await setDoc(adminDocRef, newAdmin, { merge: true });

        // Mise à jour impérative du document utilisateur réel dans Firestore (/users)
        const userDocRef = doc(db, 'users', targetUser.id);
        await setDoc(userDocRef, {
          role: isCofounder ? 'FOUNDER' : 'ADMIN',
          displayRole: isCofounder ? 'COFOUNDER' : 'ADMIN',
          isFounder: isCofounder,
          isCoFounder: isCofounder,
          badgeTitle: isCofounder ? '👑 Cofondateur' : '🛡️ Administrateur',
          email: targetUser.email,
          updatedAt: nowIso
        }, { merge: true });

        if (isCofounder) {
          PublicationService.registerCofounderEmail(targetUser.email);
        }

        await this.syncAuditLogFirestore(auditLog);
      } catch (err: any) {
        console.error('[AdminManagementService] Firestore write failed:', err);
        throw new Error(`Erreur lors de l'enregistrement dans Firestore : ${err?.message || err}`);
      }
    }

    return newAdmin;
  }

  /**
   * Mettre à jour les permissions d'un administrateur avec écriture Firestore
   */
  static async updateAdminPermissions(
    actor: { id: string; name: string; isFounder: boolean },
    targetUserId: string,
    permissions: Record<AdminPermission, boolean>
  ): Promise<AdminUser> {
    if (!actor.isFounder) {
      throw new Error('Action refusée : Seul le Fondateur Suprême peut modifier les permissions.');
    }

    if (isSupremeFounder(undefined, targetUserId)) {
      throw new Error('Action strictement interdite : Le Fondateur Suprême possède l\'immunité souveraine absolue et ses droits sont inviolables.');
    }

    const admins = this.getAdminsLocal();
    const admin = admins.find(a => a.id === targetUserId);
    if (!admin) {
      throw new Error('Administrateur introuvable.');
    }

    if (isSupremeFounder(admin.email, admin.id)) {
      throw new Error('Action strictement interdite : Le Fondateur Suprême possède l\'immunité souveraine absolue et ses droits sont inviolables.');
    }

    const nowIso = new Date().toISOString();
    admin.permissions = { ...permissions };
    admin.updatedAt = nowIso;
    this.saveAdminsLocal(admins);

    const activePermissions = Object.entries(permissions)
      .filter(([_, enabled]) => enabled)
      .map(([key, _]) => key);

    const auditLog: AdminAuditLog = {
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      actorId: actor.id,
      actorName: actor.name,
      targetUserId: admin.id,
      targetUserName: admin.name,
      action: 'UPDATE_PERMISSIONS',
      permissionsGranted: activePermissions,
      details: `Mise à jour des permissions administratives (${activePermissions.length} actives).`,
      timestamp: nowIso,
      isFirestoreDoc: true
    };

    const audits = [auditLog, ...this.getAuditLogsLocal()];
    this.saveAuditLogsLocal(audits);

    if (db) {
      try {
        const adminDocRef = doc(db, 'adminPermissions', targetUserId);
        await setDoc(adminDocRef, admin, { merge: true });
        await this.syncAuditLogFirestore(auditLog);
      } catch (err: any) {
        console.error('[AdminManagementService] Firestore update failed:', err);
        throw new Error(`Erreur mise à jour Firestore : ${err?.message || err}`);
      }
    }

    return admin;
  }

  /**
   * Révoquer les droits d'un administrateur ou cofondateur avec suppression immédiate et irrévocable
   */
  static async revokeAdminRights(
    actor: { id: string; name: string; isFounder: boolean },
    targetUserId: string,
    targetEmail?: string
  ): Promise<void> {
    if (!actor.isFounder) {
      throw new Error('Action refusée : Seul le Fondateur Suprême peut révoquer les droits.');
    }

    if (isSupremeFounder(targetEmail, targetUserId)) {
      throw new Error('Action strictement interdite : Le Fondateur Suprême possède l\'immunité souveraine inviolable et ne peut jamais être révoqué.');
    }

    const admins = this.getAdminsLocal();
    const admin = admins.find(a => a.id === targetUserId);
    const adminName = admin ? admin.name : targetUserId;
    const emailToClean = targetEmail || admin?.email;

    if (emailToClean && isSupremeFounder(emailToClean, targetUserId)) {
      throw new Error('Action strictement interdite : Le Fondateur Suprême possède l\'immunité souveraine inviolable et ne peut jamais être révoqué.');
    }

    // Retirer immédiatement l'e-mail des cofondateurs autorisés
    if (emailToClean) {
      PublicationService.removeCofounderEmail(emailToClean);
    }

    const updatedAdmins = admins.filter(a => a.id !== targetUserId);
    this.saveAdminsLocal(updatedAdmins);

    const auditLog: AdminAuditLog = {
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      actorId: actor.id,
      actorName: actor.name,
      targetUserId: targetUserId,
      targetUserName: adminName,
      action: 'REVOKE_ADMIN',
      details: `Révocation immédiate et irrévocable de tous les privilèges. Rétrogradation définitive au statut de citoyen standard.`,
      timestamp: new Date().toISOString(),
      isFirestoreDoc: true
    };

    const audits = [auditLog, ...this.getAuditLogsLocal()];
    this.saveAuditLogsLocal(audits);

    if (db) {
      try {
        const adminDocRef = doc(db, 'adminPermissions', targetUserId);
        await deleteDoc(adminDocRef);

        // Rétablir le statut citoyen standard dans /users avec horodatage de révocation
        const userDocRef = doc(db, 'users', targetUserId);
        await setDoc(userDocRef, {
          role: 'USER',
          displayRole: null,
          isFounder: false,
          isCoFounder: false,
          isAdmin: false,
          badgeTitle: 'Membre AfriSOS',
          revokedAt: new Date().toISOString(),
          revokedBy: actor.name,
          updatedAt: new Date().toISOString()
        }, { merge: true });

        await this.syncAuditLogFirestore(auditLog);
      } catch (err: any) {
        console.error('[AdminManagementService] Firestore delete failed:', err);
      }
    }
  }

  /**
   * Suspendre ou réactiver un administrateur avec synchronisation Firestore
   */
  static async toggleAdminStatus(
    actor: { id: string; name: string; isFounder: boolean },
    targetUserId: string
  ): Promise<AdminUser> {
    if (!actor.isFounder) {
      throw new Error('Action refusée : Seul le Fondateur Suprême peut modifier le statut.');
    }

    if (isSupremeFounder(undefined, targetUserId)) {
      throw new Error('Action strictement interdite : Le Fondateur Suprême ne peut pas être suspendu.');
    }

    const admins = this.getAdminsLocal();
    const admin = admins.find(a => a.id === targetUserId);
    if (!admin) {
      throw new Error('Administrateur introuvable.');
    }

    if (isSupremeFounder(admin.email, admin.id)) {
      throw new Error('Action strictement interdite : Le Fondateur Suprême ne peut pas être suspendu.');
    }

    const nowIso = new Date().toISOString();
    admin.status = admin.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    admin.updatedAt = nowIso;
    this.saveAdminsLocal(admins);

    const auditLog: AdminAuditLog = {
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      actorId: actor.id,
      actorName: actor.name,
      targetUserId: admin.id,
      targetUserName: admin.name,
      action: admin.status === 'SUSPENDED' ? 'SUSPEND_ADMIN' : 'RESTORE_ADMIN',
      details: `Statut de l'administrateur passé à ${admin.status === 'SUSPENDED' ? 'SUSPENDU' : 'ACTIF'}.`,
      timestamp: nowIso,
      isFirestoreDoc: true
    };

    const audits = [auditLog, ...this.getAuditLogsLocal()];
    this.saveAuditLogsLocal(audits);

    if (db) {
      try {
        const adminDocRef = doc(db, 'adminPermissions', targetUserId);
        await setDoc(adminDocRef, admin, { merge: true });
        await this.syncAuditLogFirestore(auditLog);
      } catch (err: any) {
        console.error('[AdminManagementService] Firestore toggle failed:', err);
      }
    }

    return admin;
  }
}
