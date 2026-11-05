import { SharedLocation } from '../types';
import { db, isFirestore } from '../config/firebase';
import { doc, getDoc, setDoc, updateDoc, onSnapshot, Unsubscribe } from 'firebase/firestore';

const SHARED_LOCATIONS_STORAGE_KEY = 'afrisos_shared_locations_v1';

/**
 * Enveloppe une promesse avec un délai d'expiration pour garantir la réactivité
 * en environnement instable, hors-ligne ou contraint.
 */
function withTimeout<T>(promise: Promise<T>, timeoutMs = 1500): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`Opération distante expirée après ${timeoutMs}ms`)), timeoutMs)
    )
  ]);
}

export class ShareLocationRepository {
  /**
   * Récupère la table locale des partages (fallback / cache hors-ligne)
   */
  private static getLocalShares(): Record<string, SharedLocation> {
    try {
      if (typeof localStorage === 'undefined') return {};
      const raw = localStorage.getItem(SHARED_LOCATIONS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  /**
   * Enregistre un partage dans le cache local
   */
  private static saveLocalShare(share: SharedLocation): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const shares = this.getLocalShares();
      shares[share.shareId] = share;
      localStorage.setItem(SHARED_LOCATIONS_STORAGE_KEY, JSON.stringify(shares));
    } catch (e) {
      console.warn('[ShareLocationRepository] Échec de sauvegarde locale du partage:', e);
    }
  }

  /**
   * Enregistre un nouveau partage de position.
   * Persistance distante prioritaire (Firestore) avec fallback local.
   */
  static async create(sharedLocation: SharedLocation): Promise<SharedLocation> {
    // 1. Sauvegarde locale immédiate
    this.saveLocalShare(sharedLocation);

    // 2. Persistance distante Firestore si disponible
    if (isFirestore(db)) {
      try {
        const docRef = doc(db, 'sharedLocations', sharedLocation.shareId);
        await withTimeout(setDoc(docRef, sharedLocation), 1500);
      } catch (err) {
        console.warn('[ShareLocationRepository] Échec écriture Firestore, maintien en cache local:', err);
      }
    }

    return sharedLocation;
  }

  /**
   * Récupère un partage par son shareId.
   * Récupération distante prioritaire pour permettre au destinataire de lire le partage.
   */
  static async getByShareId(shareId: string): Promise<SharedLocation | null> {
    if (!shareId || typeof shareId !== 'string') return null;

    // 1. Tentative de lecture distante Firestore (source de vérité pour les destinataires)
    if (isFirestore(db)) {
      try {
        const docRef = doc(db, 'sharedLocations', shareId);
        const snap = await withTimeout(getDoc(docRef), 1500);
        if (snap && snap.exists()) {
          let share = snap.data() as SharedLocation;

          // Détection d'expiration automatique
          if (share.status === 'ACTIVE') {
            const expiresMs =
              typeof (share as any).expiresAtMs === 'number' && Number.isFinite((share as any).expiresAtMs)
                ? (share as any).expiresAtMs
                : new Date(share.expiresAt).getTime();
            if (!isNaN(expiresMs) && expiresMs <= Date.now()) {
              share = { ...share, status: 'EXPIRED' };
              this.markExpired(shareId).catch(() => {});
            }
          }

          this.saveLocalShare(share);
          return share;
        }
      } catch (err) {
        console.warn('[ShareLocationRepository] Erreur lecture distante, bascule sur le cache local:', err);
      }
    }

    // 2. Fallback cache local
    const local = this.getLocalShares()[shareId] || null;
    if (local) {
      if (local.status === 'ACTIVE') {
        const expiresMs =
          typeof (local as any).expiresAtMs === 'number' && Number.isFinite((local as any).expiresAtMs)
            ? (local as any).expiresAtMs
            : new Date(local.expiresAt).getTime();
        if (!isNaN(expiresMs) && expiresMs <= Date.now()) {
          local.status = 'EXPIRED';
          this.saveLocalShare(local);
        }
      }
      return local;
    }

    return null;
  }

  /**
   * Révoque un partage de position existant.
   * Seul le créateur légitime (userId) est autorisé à révoquer son partage.
   * Aucune suppression physique n'est effectuée : status = 'REVOKED'.
   */
  static async revoke(shareId: string, userId: string): Promise<{ success: boolean; error?: string }> {
    if (!shareId || !userId) {
      return { success: false, error: 'Identifiant de partage et identifiant utilisateur requis.' };
    }

    const share = await this.getByShareId(shareId);
    if (!share) {
      return { success: false, error: 'Partage introuvable.' };
    }

    // Contrôle d'accès strict : Seul le propriétaire peut révoquer
    if (share.userId !== userId) {
      return { success: false, error: 'Non autorisé: seul le propriétaire de ce partage peut le révoquer.' };
    }

    const updatedShare: SharedLocation = {
      ...share,
      status: 'REVOKED'
    };

    // 1. Mise à jour locale
    this.saveLocalShare(updatedShare);

    // 2. Mise à jour distante Firestore
    if (isFirestore(db)) {
      try {
        const docRef = doc(db, 'sharedLocations', shareId);
        await withTimeout(updateDoc(docRef, { status: 'REVOKED' }), 1500);
      } catch (err) {
        console.warn('[ShareLocationRepository] Échec mise à jour statut révoqué sur Firestore:', err);
      }
    }

    return { success: true };
  }

  /**
   * Marque un partage comme expiré lorsqu'expiresAt est dépassé.
   */
  static async markExpired(shareId: string): Promise<void> {
    if (!shareId) return;

    const localShares = this.getLocalShares();
    if (localShares[shareId] && localShares[shareId].status !== 'REVOKED') {
      localShares[shareId].status = 'EXPIRED';
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(SHARED_LOCATIONS_STORAGE_KEY, JSON.stringify(localShares));
        }
      } catch {}
    }

    if (isFirestore(db)) {
      try {
        const docRef = doc(db, 'sharedLocations', shareId);
        await withTimeout(updateDoc(docRef, { status: 'EXPIRED' }), 1500);
      } catch {
        // Silencieux si déjà expiré ou échec distant
      }
    }
  }

  /**
   * Met à jour en direct les coordonnées GPS et l'horodatage updatedAt d'un partage actif.
   */
  static async updateCoordinates(
    shareId: string,
    coordinates: { lat: number; lng: number; accuracy: number }
  ): Promise<boolean> {
    if (!shareId) return false;
    const updatedAt = new Date().toISOString();
    const localShares = this.getLocalShares();
    if (localShares[shareId]) {
      localShares[shareId] = {
        ...localShares[shareId],
        coordinates,
        updatedAt
      };
      this.saveLocalShare(localShares[shareId]);
    }

    if (isFirestore(db)) {
      try {
        const docRef = doc(db, 'sharedLocations', shareId);
        await withTimeout(
          updateDoc(docRef, {
            coordinates,
            updatedAt
          }),
          1500
        );
        return true;
      } catch (err) {
        console.warn('[ShareLocationRepository] Échec mise à jour coordonnées en direct:', err);
        return false;
      }
    }

    return Boolean(localShares[shareId]);
  }

  /**
   * Abonnement temps réel (onSnapshot) à un partage de position public /s/:shareId
   */
  static subscribeByShareId(
    shareId: string,
    onUpdate: (share: SharedLocation | null) => void
  ): Unsubscribe {
    if (!shareId || typeof shareId !== 'string') {
      onUpdate(null);
      return () => {};
    }

    if (isFirestore(db)) {
      const docRef = doc(db, 'sharedLocations', shareId);
      return onSnapshot(
        docRef,
        (snap) => {
          if (snap.exists()) {
            let share = snap.data() as SharedLocation;
            if (share.status === 'ACTIVE') {
              const expiresMs =
                typeof (share as any).expiresAtMs === 'number' && Number.isFinite((share as any).expiresAtMs)
                  ? (share as any).expiresAtMs
                  : new Date(share.expiresAt).getTime();
              if (!isNaN(expiresMs) && expiresMs <= Date.now()) {
                share = { ...share, status: 'EXPIRED' };
              }
            }
            this.saveLocalShare(share);
            onUpdate(share);
          } else {
            const local = this.getLocalShares()[shareId] || null;
            onUpdate(local);
          }
        },
        () => {
          const local = this.getLocalShares()[shareId] || null;
          onUpdate(local);
        }
      );
    }

    const local = this.getLocalShares()[shareId] || null;
    onUpdate(local);
    return () => {};
  }
}
