import { doc, setDoc, getDoc, collection, getDocs, onSnapshot, query, orderBy } from 'firebase/firestore';
import { db, isFirestore } from '../config/firebase';
import { SentinelleUser } from '../types';
import { NotificationRepository } from './NotificationRepository';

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
      await setDoc(ref, item, { merge: true });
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
  }): Promise<UserFeedbackItem> {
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
      updatedAt: new Date().toISOString()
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
    return newItem;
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
  }): Promise<UserFeedbackItem> {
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
      updatedAt: new Date().toISOString()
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
    } catch (err) {
      console.warn('[UserFeedbackRepository] Notification creation warning:', err);
    }

    await this.syncToFirestore(newItem);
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
   * Récupérer tous les retours
   */
  static getAll(): UserFeedbackItem[] {
    return this.getLocalItems();
  }

  /**
   * Mettre à jour le statut d'un bug ou d'une recommandation
   */
  static async updateStatus(id: string, status: BugStatus | SuggestionStatus, notes?: string): Promise<UserFeedbackItem | null> {
    const all = this.getLocalItems();
    const index = all.findIndex(i => i.id === id);
    if (index === -1) return null;

    all[index].status = status;
    all[index].updatedAt = new Date().toISOString();
    if (notes !== undefined) {
      all[index].adminNotes = notes;
    }

    this.saveLocalItems(all);
    await this.syncToFirestore(all[index]);
    return all[index];
  }

  /**
   * Supprimer un retour
   */
  static async deleteItem(id: string): Promise<boolean> {
    const all = this.getLocalItems();
    const filtered = all.filter(i => i.id !== id);
    if (filtered.length === all.length) return false;

    this.saveLocalItems(filtered);
    return true;
  }
}
