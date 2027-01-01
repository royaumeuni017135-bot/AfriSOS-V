import { db, auth } from '../config/firebase';
import { 
  collection, 
  doc, 
  getDoc, 
  updateDoc, 
  query, 
  where, 
  getDocs, 
  onSnapshot, 
  orderBy,
  limit 
} from 'firebase/firestore';
import { ServiceRequest, ServiceRequestStatus } from '../types';
import { NotificationService } from './NotificationService';
import { AuditLogRepository } from '../repositories/AuditLogRepository';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';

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
   * Creates a new service request via Sovereign Server Endpoint POST /api/services/request
   * Estimated price is strictly evaluated on the server from serviceCatalog (Zero-Trust client pricing)
   */
  static async createRequest(params: {
    serviceId: string;
    category: string;
    urgency: string;
    location: {
      lat?: number;
      lng?: number;
      address?: string;
      locationAvailable: boolean;
    };
    description?: string;
    /** Numéro du client, montré au prestataire seulement après acceptation. */
    contactPhone?: string;
    /** Option payante : prestataire choisi (jetons) + règles acceptées. */
    chosenPartnerId?: string;
    acceptChoiceRules?: boolean;
    /** Le client veut un devis avant l'intervention. */
    needsQuote?: boolean;
  }): Promise<{ success: boolean; request?: ServiceRequest; error?: string; code?: string }> {
    if (!assertEmailVerifiedForAction()) {
      return {
        success: false,
        error: UNVERIFIED_EMAIL_ACTION_MESSAGE
      };
    }
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        return { 
          success: false, 
          error: "Authentification requise pour commander un service." 
        };
      }

      const res = await fetch('/api/services/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          serviceId: params.serviceId,
          category: params.category,
          urgency: params.urgency,
          location: params.location,
          description: params.description,
          contactPhone: params.contactPhone,
          chosenPartnerId: params.chosenPartnerId,
          acceptChoiceRules: params.acceptChoiceRules,
          needsQuote: params.needsQuote === true
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        return { 
          success: false, 
          error: data.error || "Impossible de créer la demande de service.",
          code: data.code
        };
      }

      const newRequest: ServiceRequest = data.request;

      // Save to local storage cache
      const local = this.getLocalRequests();
      local.unshift(newRequest);
      this.saveLocalRequests(local);

      // Dispatch system notification
      NotificationService.dispatchNotification({
        title: 'Demande d\'assistance enregistrée',
        message: `Votre demande pour ${newRequest.category} est en recherche active d'un prestataire.`,
        type: 'system',
      });

      return { success: true, request: newRequest };
    } catch (err: any) {
      console.error('[ServiceRequestService] createRequest error:', err);
      return { success: false, error: err?.message || "Erreur de connexion au serveur." };
    }
  }

  /** Appel sécurisé au serveur (jeton Firebase) : messagerie, réglages du choix payant. */
  static async authedCall(path: string, init?: { method?: string; body?: any }): Promise<any> {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return { success: false, error: 'Authentification requise.' };
    const res = await fetch(path, {
      method: init?.method || 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: init?.body ? JSON.stringify(init.body) : undefined,
    });
    return res.json().catch(() => ({ success: false, error: 'Réponse invalide.' }));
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
    if (!assertEmailVerifiedForAction()) {
      return false;
    }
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
      MATCHED: { title: 'Prestataire Identifié', msg: 'AfriSOS a sélectionné un prestataire disponible.' },
      SENT: { title: 'Demande Transmise', msg: 'Votre demande a été envoyée au prestataire.' },
      ACCEPTED: { title: 'Demande Acceptée', msg: 'Le prestataire a accepté votre demande d\'assistance.' },
      EN_ROUTE: { title: 'Prestataire en Route', msg: 'Votre prestataire fait route vers votre position.' },
      ARRIVED: { title: 'Prestataire Arrivé', msg: 'Le prestataire est arrivé sur les lieux de l\'intervention.' },
      IN_PROGRESS: { title: 'Intervention en Cours', msg: 'Le service d\'assistance est en cours d\'exécution.' },
      COMPLETED: { title: 'Intervention Terminée', msg: 'Le service a été finalisé avec succès. Vous pouvez évaluer la prestation.' },
      CANCELLED: { title: 'Demande Annulée', msg: 'La demande d\'assistance a été annulée.' },
      REJECTED: { title: 'Prestataire Indisponible', msg: 'Recherche d\'un autre prestataire compatible en cours...' },
      EXPIRED: { title: 'Demande Expirée', msg: 'Aucun prestataire disponible n\'a pu prendre en charge la demande.' }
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
   * Action Founder : assigne un prestataire réel et change le statut avec audit
   */
  static async assignPartnerAndStatusByFounder(
    requestId: string,
    partnerId: string,
    newStatus: ServiceRequestStatus,
    founderEmail: string,
    previousStatus?: ServiceRequestStatus
  ): Promise<boolean> {
    if (!db) return false;

    try {
      const docRef = doc(db, REQUESTS_COLLECTION, requestId);
      const updatedAt = new Date().toISOString();

      await updateDoc(docRef, {
        assignedPartnerId: partnerId,
        matchedPartnerId: partnerId,
        status: newStatus,
        updatedAt
      });

      // Update local storage
      const local = this.getLocalRequests();
      const target = local.find(r => r.requestId === requestId);
      if (target) {
        target.assignedPartnerId = partnerId;
        target.status = newStatus;
        target.updatedAt = updatedAt;
        this.saveLocalRequests(local);
      }

      // Record in deploymentAuditLogs
      await AuditLogRepository.logDeploymentAction({
        targetType: 'SERVICE',
        targetId: requestId,
        targetName: `Demande ${requestId}`,
        action: `Assignation prestataire & statut (${newStatus})`,
        previousValue: { status: previousStatus || 'SEARCHING', partnerId: target?.assignedPartnerId || 'aucun' },
        newValue: { status: newStatus, partnerId },
        founderEmail: founderEmail || 'founder',
        details: `Le Fondateur a assigné le prestataire ${partnerId} et passé le statut à ${newStatus}.`
      });

      return true;
    } catch (err) {
      console.error('[ServiceRequestService] Error in assignPartnerAndStatusByFounder:', err);
      return false;
    }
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
   * Subscribes to single request updates (Real-time Firestore + Window Storage event listener fallback)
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

  /**
   * Subscribes to ALL service requests in real-time (Trône Fondateur)
   */
  static subscribeAllRequests(callback: (requests: ServiceRequest[]) => void): () => void {
    if (!db) {
      callback(this.getLocalRequests());
      return () => {};
    }

    try {
      const q = query(collection(db, REQUESTS_COLLECTION), orderBy('createdAt', 'desc'), limit(500));
      const unsubscribe = onSnapshot(q, (snapshot) => {
        const reqs = snapshot.docs.map(d => ({
          ...d.data(),
          requestId: d.id
        } as ServiceRequest));
        callback(reqs);
      }, (err) => {
        console.warn('[ServiceRequestService] Snapshot all requests warning:', err);
        callback(this.getLocalRequests());
      });

      return unsubscribe;
    } catch (e) {
      console.warn('[ServiceRequestService] Subscribe all requests error:', e);
      callback(this.getLocalRequests());
      return () => {};
    }
  }
}
