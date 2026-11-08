import { doc, setDoc, getDoc, collection, getDocs, onSnapshot, query, orderBy, deleteDoc } from 'firebase/firestore';
import { auth, db, isFirestore } from '../config/firebase';
import { SentinelleUser } from '../types';
import { NotificationRepository } from './NotificationRepository';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';

export type BugStatus = 'NOUVEAU' | 'EN_ANALYSE' | 'EN_COURS' | 'RESOLU' | 'REJETE';
export type SuggestionStatus = 'NOUVELLE' | 'ANALYSEE' | 'PLANIFIEE' | 'REALISEE' | 'REJETEE';

export interface UserFeedbackItem {
  id: string;
  type: 'BUG' | 'SUGGESTION';
  category: string;
  title?: string;
  description: string;
  affectedModule?: string;
  mediaUrl?: string;
  priority?: 'FAIBLE' | 'MOYENNE' | 'HAUTE';
  context?: string;
  userId?: string;
  userName?: string;
  userEmail?: string;
  status: BugStatus | SuggestionStatus;
  createdAt: string;
  updatedAt: string;
  adminNotes?: string;
  isLocalOnly?: boolean;
  source?: 'raphael' | 'app';
}

const STORAGE_KEY = 'afrisos_feedback_items_v1';

export class UserFeedbackRepository {
  private static getLocalItems(): UserFeedbackItem[] {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        return JSON.parse(raw);
      }
    } catch (e) {
      console.error('[UserFeedbackRepository] Error reading local storage:', e);
    }
    return [];
  }

  private static saveLocalItems(items: UserFeedbackItem[]): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch (e) {
      console.error('[UserFeedbackRepository] Error saving local storage:', e);
    }
  }

  private static async syncToFirestore(item: UserFeedbackItem): Promise<void> {
    if (!isFirestore) return;
    try {
      const ref = doc(db, 'afrisos_feedbacks', item.id);
      const cleanedItem: Record<string, any> = {};
      for (const [key, value] of Object.entries(item)) {
        if (value !== undefined) {
          cleanedItem[key] = value;
        }
      }
      await setDoc(ref, cleanedItem, { merge: true });
    } catch (e) {
      console.warn('[UserFeedbackRepository] Firestore sync warning (saved locally):', e);
    }
  }

  /**
   * Créer un signalement de bug réel
   */
  static async createBugReport(params: {
    category: string;
    description: string;
    affectedModule?: string;
    mediaUrl?: string;
    user?: SentinelleUser;
    source?: 'raphael' | 'app';
  }): Promise<UserFeedbackItem> {
    if (!assertEmailVerifiedForAction(params.user)) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const trimmedDesc = params.description.trim();
    if (!trimmedDesc) {
      throw new Error('La description du bug est obligatoire.');
    }

    const newItem: UserFeedbackItem = {
      id: `bug_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: 'BUG',
      category: params.category || 'Général',
      description: trimmedDesc,
      affectedModule: params.affectedModule || 'Non spécifié',
      mediaUrl: params.mediaUrl,
      userId: params.user?.id || 'anonymous',
      userName: params.user?.name || 'Citoyen AfriSOS',
      userEmail: params.user?.email,
      status: 'NOUVEAU',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...(params.source === 'raphael' ? { source: 'raphael' } : {})
    };

    const all = this.getLocalItems();
    all.unshift(newItem);
    this.saveLocalItems(all);

    // Notification système interne pour l'équipe
    try {
      NotificationRepository.add({
        type: 'system',
        title: `🛠️ Nouveau bug signalé : ${newItem.category}`,
        message: `Signalé par ${newItem.userName} sur le module ${newItem.affectedModule}.`
      });
    } catch (err) {
      console.warn('[UserFeedbackRepository] Notification creation warning:', err);
    }

    await this.syncToFirestore(newItem);
    await this.notifyFounderServer(newItem.id);
    return newItem;
  }

  /**
   * Helper d'envoi de la notification au Fondateur (In-App + Push VAPID) via la route serveur dédiée
   */
  private static async notifyFounderServer(feedbackId: string): Promise<void> {
    try {
      if (typeof window !== 'undefined') {
        const currentUser = auth?.currentUser;
        const idToken = currentUser ? await currentUser.getIdToken().catch(() => null) : null;
        if (idToken) {
          await fetch('/api/suggestions/notify-founder', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${idToken}`
            },
            body: JSON.stringify({ feedbackId, suggestionId: feedbackId })
          }).catch((err) => console.warn('[UserFeedbackRepository] notify-founder fetch warning:', err));
        }
      }
    } catch (err) {
      console.warn('[UserFeedbackRepository] notify-founder trigger warning:', err);
    }
  }

  /**
   * Créer une suggestion / recommandation réelle
   */
  static async createSuggestion(params: {
    category: string;
    content: string;
    priority?: 'FAIBLE' | 'MOYENNE' | 'HAUTE';
    context?: string;
    user?: SentinelleUser;
    source?: 'raphael' | 'app';
  }): Promise<UserFeedbackItem> {
    if (!assertEmailVerifiedForAction(params.user)) {
      throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
    }
    const trimmedContent = params.content.trim();
    if (!trimmedContent) {
      throw new Error('Le contenu de la suggestion est obligatoire.');
    }

    const newItem: UserFeedbackItem = {
      id: `sug_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      type: 'SUGGESTION',
      category: params.category || 'Général',
      description: trimmedContent,
      priority: params.priority || 'MOYENNE',
      context: params.context?.trim() || undefined,
      userId: params.user?.id || 'anonymous',
      userName: params.user?.name || 'Citoyen AfriSOS',
      userEmail: params.user?.email,
      status: 'NOUVELLE',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      ...(params.source === 'raphael' ? { source: 'raphael' } : {})
    };

    const all = this.getLocalItems();
    all.unshift(newItem);
    this.saveLocalItems(all);

    // Notification système interne
    try {
      NotificationRepository.add({
        type: 'community',
        title: `💡 Nouvelle suggestion : ${newItem.category}`,
        message: `Soumise par ${newItem.userName} (Priorité : ${newItem.priority}).`
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('afrisos:toast', {
            detail: { message: `💡 Suggestion enregistrée avec succès pour l'équipe !` }
          })
        );
      }
    } catch (err) {
      console.warn('[UserFeedbackRepository] Notification creation warning:', err);
    }

    await this.syncToFirestore(newItem);
    await this.notifyFounderServer(newItem.id);

    return newItem;
  }

  /**
   * Récupérer la liste des bugs
   */
  static getBugs(): UserFeedbackItem[] {
    return this.getLocalItems().filter(item => item.type === 'BUG');
  }

  /**
   * Récupérer la liste des suggestions / recommandations
   */
  static getSuggestions(): UserFeedbackItem[] {
    return this.getLocalItems().filter(item => item.type === 'SUGGESTION');
  }

  /**
   * Récupérer tous les retours locaux
   */
  static getAll(): UserFeedbackItem[] {
    return this.getLocalItems();
  }

  /**
   * Sauvegarder la liste des retours locaux
   */
  static saveAllLocal(items: UserFeedbackItem[]): void {
    this.saveLocalItems(items);
  }

  /**
   * Mettre à jour le statut d'un bug ou d'une recommandation
   */
  static async updateStatus(id: string, status: BugStatus | SuggestionStatus, notes?: string): Promise<UserFeedbackItem | null> {
    const all = this.getLocalItems();
    const index = all.findIndex(i => i.id === id);
    let item: UserFeedbackItem;

    if (index !== -1) {
      all[index].status = status;
      all[index].updatedAt = new Date().toISOString();
      if (notes !== undefined) {
        all[index].adminNotes = notes;
      }
      item = all[index];
    } else {
      item = {
        id,
        type: id.startsWith('bug_') ? 'BUG' : 'SUGGESTION',
        category: 'Général',
        description: '',
        status,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        adminNotes: notes
      };
      all.unshift(item);
    }

    this.saveLocalItems(all);

    if (isFirestore) {
      try {
        const ref = doc(db, 'afrisos_feedbacks', id);
        const updatePayload: any = {
          status,
          updatedAt: new Date().toISOString()
        };
        if (notes !== undefined) {
          updatePayload.adminNotes = notes;
        }
        await setDoc(ref, updatePayload, { merge: true });
      } catch (e) {
        console.warn('[UserFeedbackRepository] Error updating in Firestore:', e);
      }
    }

    return item;
  }

  /**
   * Mettre à jour les notes administrateur
   */
  static async updateAdminNotes(id: string, notes: string): Promise<void> {
    const all = this.getLocalItems();
    const index = all.findIndex(i => i.id === id);
    if (index !== -1) {
      all[index].adminNotes = notes;
      all[index].updatedAt = new Date().toISOString();
      this.saveLocalItems(all);
    }

    if (isFirestore) {
      try {
        const ref = doc(db, 'afrisos_feedbacks', id);
        await setDoc(ref, {
          adminNotes: notes,
          updatedAt: new Date().toISOString()
        }, { merge: true });
      } catch (e) {
        console.warn('[UserFeedbackRepository] Error updating adminNotes in Firestore:', e);
      }
    }
  }

  /**
   * Supprimer un retour
   */
  static async deleteItem(id: string): Promise<boolean> {
    const all = this.getLocalItems();
    const filtered = all.filter(i => i.id !== id);
    this.saveLocalItems(filtered);

    if (isFirestore) {
      try {
        const ref = doc(db, 'afrisos_feedbacks', id);
        await deleteDoc(ref);
      } catch (e) {
        console.warn('[UserFeedbackRepository] Error deleting from Firestore:', e);
      }
    }
    return true;
  }
}
