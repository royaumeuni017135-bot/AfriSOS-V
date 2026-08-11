import { db } from '../config/firebase';
import { collection, doc, setDoc, getDoc, updateDoc, query, where, getDocs, onSnapshot } from 'firebase/firestore';
import { ServiceRequest, ServiceRequestStatus } from '../types';
import { NotificationService } from './NotificationService';

const REQUESTS_COLLECTION = 'serviceRequests';
const LOCAL_STORAGE_KEY = 'afrisos_service_requests_v1';

export class ServiceRequestService {
  private static getLocalRequests(): ServiceRequest[] {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  private static saveLocalRequests(requests: ServiceRequest[]) {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(requests));
    } catch (e) {
      console.error('[ServiceRequestService] LocalStorage save error:', e);
    }
  }

  /**
   * Creates a new service request
   */
  static async createRequest(request: ServiceRequest): Promise<boolean> {
    // Save to local storage first
    const local = this.getLocalRequests();
    const existingIndex = local.findIndex(r => r.requestId === request.requestId);
    if (existingIndex >= 0) {
      local[existingIndex] = request;
    } else {
      local.unshift(request);
    }
    this.saveLocalRequests(local);

    // Save to Firestore if available
    if (db) {
      try {
        const docRef = doc(db, REQUESTS_COLLECTION, request.requestId);
        await setDoc(docRef, request);
      } catch (error) {
        console.warn('[ServiceRequestService] Firestore create warning (saved locally):', error);
      }
    }

    // Dispatch system notification
    NotificationService.dispatchNotification({
      title: 'Nouvelle demande de service',
      message: `Demande pour ${request.category} lancée. AfriSOS Intelligence recherche un partenaire...`,
      type: 'system',
    });

    return true;
  }

  /**
   * Updates the status of a service request
   */
  static async updateStatus(
    requestId: string, 
    status: ServiceRequestStatus, 
    assignedPartnerId?: string,
    additionalData?: Partial<ServiceRequest>
  ): Promise<boolean> {
    const updatedAt = new Date().toISOString();

    // 1. Update Local Storage
    const local = this.getLocalRequests();
    const req = local.find(r => r.requestId === requestId);
    if (req) {
      req.status = status;
      req.updatedAt = updatedAt;
      if (assignedPartnerId) req.assignedPartnerId = assignedPartnerId;
      if (additionalData) Object.assign(req, additionalData);
      this.saveLocalRequests(local);
    }

    // 2. Update Firestore
    if (db) {
      try {
        const docRef = doc(db, REQUESTS_COLLECTION, requestId);
        const updateData: Partial<ServiceRequest> = { 
          status, 
          updatedAt,
          ...(assignedPartnerId ? { assignedPartnerId } : {}),
          ...(additionalData || {})
        };
        await updateDoc(docRef, updateData);
      } catch (error) {
        console.warn('[ServiceRequestService] Firestore update status warning:', error);
      }
    }

    // 3. Status Notification Trigger
    const notificationMap: Partial<Record<ServiceRequestStatus, { title: string; msg: string }>> = {
      MATCHED: { title: 'Partenaire Identifié', msg: 'AfriSOS Intelligence a sélectionné le meilleur partenaire.' },
      SENT: { title: 'Demande Transmise', msg: 'Votre demande a été envoyée au partenaire.' },
      ACCEPTED: { title: 'Demande Acceptée', msg: 'Le partenaire a accepté votre demande d\'assistance.' },
      EN_ROUTE: { title: 'Partenaire en Route', msg: 'Votre partenaire fait route vers votre position.' },
      ARRIVED: { title: 'Partenaire Arrivé', msg: 'Le partenaire est arrivé sur les lieux de l\'intervention.' },
      IN_PROGRESS: { title: 'Intervention en Cours', msg: 'Le service d\'assistance est en cours d\'exécution.' },
      COMPLETED: { title: 'Intervention Terminée', msg: 'Le service a été finalisé avec succès. Vous pouvez évaluer la prestation.' },
      CANCELLED: { title: 'Demande Annulée', msg: 'La demande d\'assistance a été annulée.' },
      REJECTED: { title: 'Partenaire Indisponible', msg: 'Recherche d\'un autre partenaire compatible en cours...' },
      EXPIRED: { title: 'Demande Expirée', msg: 'Aucun partenaire disponible n\'a pu prendre en charge la demande.' }
    };

    const notif = notificationMap[status];
    if (notif) {
      NotificationService.dispatchNotification({
        title: notif.title,
        message: notif.msg,
        type: 'system',
      });
    }

    return true;
  }

  /**
   * Rate a completed request
   */
  static async rateRequest(requestId: string, stars: number, comment?: string): Promise<boolean> {
    const ratingData = {
      stars,
      comment: comment?.trim() || undefined,
      createdAt: new Date().toISOString()
    };

    return this.updateStatus(requestId, 'COMPLETED', undefined, { rating: ratingData });
  }

  /**
   * Fetches request by ID
   */
  static async getRequest(requestId: string): Promise<ServiceRequest | null> {
    const local = this.getLocalRequests();
    const foundLocal = local.find(r => r.requestId === requestId);
    if (foundLocal) return foundLocal;

    if (!db) return null;
    try {
      const docRef = doc(db, REQUESTS_COLLECTION, requestId);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        return docSnap.data() as ServiceRequest;
      }
      return null;
    } catch (error) {
      console.error('[ServiceRequestService] Error fetching request:', error);
      return null;
    }
  }

  /**
   * Fetches active requests for a user
   */
  static async getUserActiveRequests(userId: string): Promise<ServiceRequest[]> {
    const local = this.getLocalRequests();
    const activeLocal = local.filter(r => 
      r.userId === userId && 
      !['COMPLETED', 'CANCELLED', 'EXPIRED', 'REJECTED'].includes(r.status)
    );

    if (!db) return activeLocal;

    try {
      const q = query(
        collection(db, REQUESTS_COLLECTION),
        where('userId', '==', userId),
        where('status', 'in', ['SEARCHING', 'MATCHED', 'SENT', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'])
      );
      const querySnapshot = await getDocs(q);
      const firestoreReqs = querySnapshot.docs.map(doc => doc.data() as ServiceRequest);
      
      return firestoreReqs.length > 0 ? firestoreReqs : activeLocal;
    } catch (error) {
      console.warn('[ServiceRequestService] Firestore fetch active error, using local:', error);
      return activeLocal;
    }
  }

  /**
   * Fetches past request history for a user
   */
  static async getUserRequestHistory(userId: string): Promise<ServiceRequest[]> {
    const local = this.getLocalRequests();
    const historyLocal = local.filter(r => 
      r.userId === userId && 
      ['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(r.status)
    );

    if (!db) return historyLocal;

    try {
      const q = query(
        collection(db, REQUESTS_COLLECTION),
        where('userId', '==', userId),
        where('status', 'in', ['COMPLETED', 'CANCELLED', 'EXPIRED'])
      );
      const querySnapshot = await getDocs(q);
      const firestoreHistory = querySnapshot.docs.map(doc => doc.data() as ServiceRequest);
      
      return firestoreHistory.length > 0 ? firestoreHistory : historyLocal;
    } catch (error) {
      console.warn('[ServiceRequestService] Firestore fetch history error, using local:', error);
      return historyLocal;
    }
  }

  /**
   * Subscribes to request updates (Real-time Firestore + Window Storage event listener fallback)
   */
  static subscribeToRequest(requestId: string, callback: (req: ServiceRequest | null) => void): () => void {
    const notifyLocal = () => {
      const local = this.getLocalRequests();
      const req = local.find(r => r.requestId === requestId);
      if (req) callback(req);
    };

    // Initial check
    notifyLocal();

    let unsubscribeFs = () => {};
    if (db) {
      try {
        const docRef = doc(db, REQUESTS_COLLECTION, requestId);
        unsubscribeFs = onSnapshot(docRef, (docSnap) => {
          if (docSnap.exists()) {
            callback(docSnap.data() as ServiceRequest);
          } else {
            notifyLocal();
          }
        }, (err) => {
          console.warn('[ServiceRequestService] Snapshot listener warning:', err);
          notifyLocal();
        });
      } catch (e) {
        notifyLocal();
      }
    }

    const storageHandler = (e: StorageEvent) => {
      if (e.key === LOCAL_STORAGE_KEY) {
        notifyLocal();
      }
    };
    window.addEventListener('storage', storageHandler);

    return () => {
      unsubscribeFs();
      window.removeEventListener('storage', storageHandler);
    };
  }
}
