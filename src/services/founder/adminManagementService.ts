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
  'deployment.manage': false, // Sensitive - unchecked by default
  'business.manage': false,
  'intelligence.manage': false
};

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  city: string;
  role: 'ADMIN';
  status: 'ACTIVE' | 'SUSPENDED';
  permissions: Record<AdminPermission, boolean>;
  promotedAt: string;
  promotedBy: string;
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
    promotedBy: 'Fondateur Suprême (jhs.kmj7@gmail.com)'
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
    promotedBy: 'Fondateur Suprême (jhs.kmj7@gmail.com)'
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
    timestamp: new Date(Date.now() - 30 * 86400000).toISOString()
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
    timestamp: new Date(Date.now() - 14 * 86400000).toISOString()
  }
];

export class AdminManagementService {
  static getAdmins(): AdminUser[] {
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

  static getAuditLogs(): AdminAuditLog[] {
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

  private static saveAdmins(admins: AdminUser[]): void {
    try {
      localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(admins));
    } catch (e) {
      console.error('Failed to save admins', e);
    }
  }

  private static saveAuditLog(log: AdminAuditLog): void {
    try {
      const logs = this.getAuditLogs();
      const updated = [log, ...logs];
      localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(updated));
    } catch (e) {
      console.error('Failed to save audit log', e);
    }
  }

  static promoteUserToAdmin(
    actor: { id: string; name: string; isFounder: boolean },
    targetUser: { id: string; name: string; email: string; city?: string },
    permissions: Record<AdminPermission, boolean>
  ): AdminUser {
    if (!actor.isFounder) {
      throw new Error('Action refusée : Seul le Fondateur Suprême possède l\'autorité pour nommer un administrateur.');
    }

    const admins = this.getAdmins();
    const existingIndex = admins.findIndex(a => a.id === targetUser.id);

    const activePermissions = Object.entries(permissions)
      .filter(([_, enabled]) => enabled)
      .map(([key, _]) => key);

    const newAdmin: AdminUser = {
      id: targetUser.id,
      name: targetUser.name,
      email: targetUser.email,
      city: targetUser.city || 'Abidjan',
      role: 'ADMIN',
      status: 'ACTIVE',
      permissions: { ...permissions },
      promotedAt: new Date().toISOString(),
      promotedBy: actor.name
    };

    if (existingIndex >= 0) {
      admins[existingIndex] = newAdmin;
    } else {
      admins.push(newAdmin);
    }

    this.saveAdmins(admins);

    this.saveAuditLog({
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      actorId: actor.id,
      actorName: actor.name,
      targetUserId: targetUser.id,
      targetUserName: targetUser.name,
      action: 'PROMOTE_ADMIN',
      permissionsGranted: activePermissions,
      details: `Promotion au rôle Administrateur avec ${activePermissions.length} permissions accordées.`,
      timestamp: new Date().toISOString()
    });

    return newAdmin;
  }

  static updateAdminPermissions(
    actor: { id: string; name: string; isFounder: boolean },
    targetUserId: string,
    permissions: Record<AdminPermission, boolean>
  ): AdminUser {
    if (!actor.isFounder) {
      throw new Error('Action refusée : Seul le Fondateur Suprême peut modifier les permissions d\'un administrateur.');
    }

    const admins = this.getAdmins();
    const admin = admins.find(a => a.id === targetUserId);
    if (!admin) {
      throw new Error('Administrateur introuvable.');
    }

    admin.permissions = { ...permissions };
    this.saveAdmins(admins);

    const activePermissions = Object.entries(permissions)
      .filter(([_, enabled]) => enabled)
      .map(([key, _]) => key);

    this.saveAuditLog({
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      actorId: actor.id,
      actorName: actor.name,
      targetUserId: admin.id,
      targetUserName: admin.name,
      action: 'UPDATE_PERMISSIONS',
      permissionsGranted: activePermissions,
      details: `Mise à jour des permissions administratives (${activePermissions.length} actives).`,
      timestamp: new Date().toISOString()
    });

    return admin;
  }

  static revokeAdminRights(
    actor: { id: string; name: string; isFounder: boolean },
    targetUserId: string
  ): void {
    if (!actor.isFounder) {
      throw new Error('Action refusée : Seul le Fondateur Suprême peut révoquer les droits d\'un administrateur.');
    }

    const admins = this.getAdmins();
    const admin = admins.find(a => a.id === targetUserId);
    if (!admin) {
      throw new Error('Administrateur introuvable.');
    }

    const updatedAdmins = admins.filter(a => a.id !== targetUserId);
    this.saveAdmins(updatedAdmins);

    this.saveAuditLog({
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      actorId: actor.id,
      actorName: actor.name,
      targetUserId: admin.id,
      targetUserName: admin.name,
      action: 'REVOKE_ADMIN',
      details: `Révocation complète des privilèges d'administrateur. Rétrogradation au statut d'utilisateur standard.`,
      timestamp: new Date().toISOString()
    });
  }

  static toggleAdminStatus(
    actor: { id: string; name: string; isFounder: boolean },
    targetUserId: string
  ): AdminUser {
    if (!actor.isFounder) {
      throw new Error('Action refusée : Seul le Fondateur Suprême peut modifier le statut d\'un administrateur.');
    }

    const admins = this.getAdmins();
    const admin = admins.find(a => a.id === targetUserId);
    if (!admin) {
      throw new Error('Administrateur introuvable.');
    }

    admin.status = admin.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    this.saveAdmins(admins);

    this.saveAuditLog({
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      actorId: actor.id,
      actorName: actor.name,
      targetUserId: admin.id,
      targetUserName: admin.name,
      action: admin.status === 'SUSPENDED' ? 'SUSPEND_ADMIN' : 'RESTORE_ADMIN',
      details: `Statut de l'administrateur passé à ${admin.status === 'SUSPENDED' ? 'SUSPENDU' : 'ACTIF'}.`,
      timestamp: new Date().toISOString()
    });

    return admin;
  }
}
