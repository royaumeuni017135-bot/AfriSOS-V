import { 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  deleteDoc, 
  onSnapshot, 
  query, 
  where, 
  orderBy, 
  addDoc 
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { isSupremeFounder } from '../config/founder';
import { FounderAnnouncement } from '../types';

export class FounderAnnouncementService {
  /**
   * Souscription temps réel aux annonces publiées (citoyens et non-fondateurs)
   */
  static subscribeToPublishedAnnouncements(
    onUpdate: (announcements: FounderAnnouncement[]) => void
  ): () => void {
    return this.subscribeAnnouncements(onUpdate, false);
  }

  /**
   * Souscription temps réel aux annonces
   */
  static subscribeAnnouncements(
    onUpdate: (announcements: FounderAnnouncement[]) => void,
    includeDrafts: boolean = false
  ): () => void {
    const canIncludeDrafts = includeDrafts && isSupremeFounder();
    const colRef = collection(db, 'founderAnnouncements');
    const q = canIncludeDrafts ? colRef : query(colRef, where('status', '==', 'published'));
    return onSnapshot(q, (snap) => {
      const items: FounderAnnouncement[] = [];
      const now = new Date().toISOString();

      snap.forEach((docSnap) => {
        const data = docSnap.data() as FounderAnnouncement;
        const item: FounderAnnouncement = {
          ...data,
          id: docSnap.id,
          features: Array.isArray(data.features) ? data.features : []
        };

        if (canIncludeDrafts) {
          items.push(item);
        } else if (item.status === 'published') {
          // Filtrer selon les dates startAt / endAt pour les citoyens
          if (item.startAt && item.startAt > now) return;
          if (item.endAt && item.endAt < now) return;
          items.push(item);
        }
      });

      // Tri : prioritaires d'abord, puis par date de début décroissante
      items.sort((a, b) => {
        if (a.priority !== b.priority) {
          return a.priority ? -1 : 1;
        }
        return new Date(b.startAt || b.createdAt).getTime() - new Date(a.startAt || a.createdAt).getTime();
      });

      onUpdate(items);
    }, (err) => {
      console.warn('[FounderAnnouncementService] Subscription fallback:', err);
      onUpdate([]);
    });
  }

  /**
   * Récupérer une annonce par son ID
   */
  static async getAnnouncementById(id: string): Promise<FounderAnnouncement | null> {
    try {
      const docRef = doc(db, 'founderAnnouncements', id);
      const snap = await getDoc(docRef);
      if (snap.exists()) {
        const data = snap.data() as FounderAnnouncement;
        return {
          ...data,
          id: snap.id,
          features: Array.isArray(data.features) ? data.features : []
        };
      }
    } catch (err) {
      console.warn('[FounderAnnouncementService] getAnnouncementById error:', err);
    }
    return null;
  }

  /**
   * Enregistrer ou créer une annonce du Fondateur avec Journalisation Audit
   */
  static async saveAnnouncement(
    announcement: Partial<FounderAnnouncement> & { title: string; summary: string },
    founderEmail: string
  ): Promise<{ success: boolean; id?: string; error?: string }> {
    try {
      const nowIso = new Date().toISOString();
      const id = announcement.id || `announcement_${Date.now()}`;
      const docRef = doc(db, 'founderAnnouncements', id);

      const finalData: FounderAnnouncement = {
        id,
        type: announcement.type || 'INFO',
        title: announcement.title,
        summary: announcement.summary,
        body: announcement.body || announcement.summary,
        mediaUrl: announcement.mediaUrl || null,
        ctaLabel: announcement.ctaLabel || null,
        ctaRoute: announcement.ctaRoute || null,
        priority: Boolean(announcement.priority),
        startAt: announcement.startAt || nowIso,
        endAt: announcement.endAt || null,
        status: announcement.status || 'published',
        versionTag: announcement.versionTag || null,
        plannedDate: announcement.plannedDate || null,
        features: Array.isArray(announcement.features) ? announcement.features : [],
        notified: Boolean(announcement.notified),
        createdAt: announcement.createdAt || nowIso,
        updatedAt: nowIso,
        updatedBy: founderEmail
      };

      await setDoc(docRef, finalData);

      // Log d'audit
      try {
        await addDoc(collection(db, 'deploymentAuditLogs'), {
          timestamp: nowIso,
          who: founderEmail,
          action: announcement.id ? 'UPDATE_ANNOUNCEMENT' : 'CREATE_ANNOUNCEMENT',
          targetId: `founderAnnouncements/${id}`,
          details: `Annonce "${finalData.title}" (${finalData.type}, status=${finalData.status}, priority=${finalData.priority})`
        });
      } catch (auditErr) {
        console.warn('[FounderAnnouncementService] Audit log error:', auditErr);
      }

      return { success: true, id };
    } catch (err: any) {
      console.error('[FounderAnnouncementService] saveAnnouncement error:', err);
      return { success: false, error: err?.message || 'Échec de l\'enregistrement.' };
    }
  }

  /**
   * Supprimer une annonce
   */
  static async deleteAnnouncement(id: string, founderEmail: string): Promise<{ success: boolean; error?: string }> {
    try {
      const docRef = doc(db, 'founderAnnouncements', id);
      await deleteDoc(docRef);

      try {
        await addDoc(collection(db, 'deploymentAuditLogs'), {
          timestamp: new Date().toISOString(),
          who: founderEmail,
          action: 'DELETE_ANNOUNCEMENT',
          targetId: `founderAnnouncements/${id}`,
          details: `Suppression de l'annonce ID: ${id}`
        });
      } catch {}

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Échec de la suppression.' };
    }
  }

  /**
   * Marquer l'annonce comme notifiée (Bouton Notifier)
   */
  static async markAsNotified(id: string, founderEmail: string): Promise<{ success: boolean; error?: string }> {
    try {
      const docRef = doc(db, 'founderAnnouncements', id);
      const snap = await getDoc(docRef);
      if (!snap.exists()) return { success: false, error: 'Annonce introuvable.' };

      const data = snap.data() as FounderAnnouncement;
      if (data.notified) {
        return { success: false, error: 'Une notification a déjà été envoyée pour cette annonce.' };
      }

      await setDoc(docRef, { notified: true, updatedAt: new Date().toISOString() }, { merge: true });

      try {
        await addDoc(collection(db, 'deploymentAuditLogs'), {
          timestamp: new Date().toISOString(),
          who: founderEmail,
          action: 'NOTIFY_ANNOUNCEMENT',
          targetId: `founderAnnouncements/${id}`,
          details: `Notification push envoyée pour l'annonce "${data.title}"`
        });
      } catch {}

      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Erreur lors de la notification.' };
    }
  }
}
