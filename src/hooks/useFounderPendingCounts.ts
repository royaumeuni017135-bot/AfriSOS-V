import { useState, useEffect, useCallback, useMemo } from 'react';
import { db } from '../config/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { isSupremeFounder } from '../services/SentinelService';
import { Incident } from '../types';
import { isIncidentExpired } from '../services/IncidentExpirationService';
import { 
  FounderNotificationStateService, 
  FounderNotificationState 
} from '../services/founderNotificationStateService';

export interface PendingDocInfo {
  id: string;
  status: string;
  createdAt?: string;
  userIdTail?: string;
  reason: string;
  raw?: any;
}

export interface FounderPendingCounts {
  finance: number;         // Demandes de recharge PENDING non vues / non archivées
  financeDocs: PendingDocInfo[];
  sentinels: number;       // Candidatures Sentinelles PENDING non vues / non archivées
  sentinelsDocs: PendingDocInfo[];
  moderation: number;      // Publications signalées FLAGGED non vues / non archivées
  moderationDocs: PendingDocInfo[];
  emergency: number;       // Incidents critiques ou élevés non résolus, non expirés, non vus / non archivés
  emergencyDocs: PendingDocInfo[];
  services: number;        // Demandes de dépannage SEARCHING / SENT + candidatures prestataires PENDING non vues / non archivées
  servicesDocs: PendingDocInfo[];
  feedback: number;        // Feedbacks citoyens NOUVEAU / NOUVELLE / PENDING non vus / non archivés
  feedbackDocs: PendingDocInfo[];
  business: number;        // Abonnements manuels Bêta PENDING non vus / non archivés
  businessDocs: PendingDocInfo[];
  total: number;           // Total consolidé strict égal à la somme des 7 sources
}

export function formatPendingBadge(count: number): string {
  if (count <= 0) return '';
  if (count > 99) return '99+';
  return String(count);
}

const INITIAL_COUNTS: FounderPendingCounts = {
  finance: 0,
  financeDocs: [],
  sentinels: 0,
  sentinelsDocs: [],
  moderation: 0,
  moderationDocs: [],
  emergency: 0,
  emergencyDocs: [],
  services: 0,
  servicesDocs: [],
  feedback: 0,
  feedbackDocs: [],
  business: 0,
  businessDocs: [],
  total: 0
};

/**
 * Hook souverain temps réel pour les compteurs d'urgence du Fondateur.
 * Source unique de vérité connectée aux requêtes Firestore ciblées
 * et à la collection founderNotificationState/{founderUid}.
 */
export function useFounderPendingCounts(): {
  counts: FounderPendingCounts;
  totalPendingCount: number;
  formatBadge: (count: number) => string;
  notificationState: FounderNotificationState;
  rawDocsByCategory: Record<string, PendingDocInfo[]>;
  activeDocsByCategory: Record<string, PendingDocInfo[]>;
  archivedDocsByCategory: Record<string, PendingDocInfo[]>;
  markSeen: (category: string, docIds: string[]) => Promise<void>;
  archiveDoc: (docId: string) => Promise<void>;
  unarchiveDoc: (docId: string) => Promise<void>;
  founderUid: string;
} {
  const { firebaseUser, user } = useAuth();
  
  const isFounderUser = Boolean(
    isSupremeFounder(firebaseUser) ||
    isSupremeFounder(user)
  );

  const founderUid = (firebaseUser?.uid || user?.id || 'founder').trim();

  // État temps réel de founderNotificationState (vus / archivés)
  const [notificationState, setNotificationState] = useState<FounderNotificationState>({
    seen: {},
    archived: {}
  });

  // Documents bruts captés par Firestore
  const [rawDocs, setRawDocs] = useState<{
    finance: PendingDocInfo[];
    sentinels: PendingDocInfo[];
    moderation: PendingDocInfo[];
    emergency: PendingDocInfo[];
    services: PendingDocInfo[];
    feedback: PendingDocInfo[];
    business: PendingDocInfo[];
  }>({
    finance: [],
    sentinels: [],
    moderation: [],
    emergency: [],
    services: [],
    feedback: [],
    business: []
  });

  // 1. Écoute temps réel de l'état "vu / archivé" par le fondateur
  useEffect(() => {
    if (!isFounderUser || !founderUid) return;
    const unsub = FounderNotificationStateService.subscribe(founderUid, (state) => {
      setNotificationState(state);
    });
    return () => unsub();
  }, [isFounderUser, founderUid]);

  // 2. Écoute temps réel des 7 collections Firestore
  useEffect(() => {
    if (!isFounderUser || !db) {
      setRawDocs({
        finance: [],
        sentinels: [],
        moderation: [],
        emergency: [],
        services: [],
        feedback: [],
        business: []
      });
      return;
    }

    const unsubs: Array<() => void> = [];

    const mapDocs = (snap: any, reason: string): PendingDocInfo[] => {
      return snap.docs.map((d: any) => {
        const data = d.data();
        const uid = data.userId || data.uid || data.user_id || '';
        const userIdTail = uid.length >= 3 ? uid.slice(-3) : (uid || 'N/A');
        const createdAt = data.createdAt || data.created_at || data.timestamp || 'N/A';
        const status = data.status || 'PENDING';
        return {
          id: d.id,
          status,
          createdAt: typeof createdAt === 'string' ? createdAt : JSON.stringify(createdAt),
          userIdTail,
          reason,
          raw: data
        };
      });
    };

    // 1. Recharges en attente (Finance)
    try {
      const qFinance = query(collection(db, 'creditTopups'), where('status', '==', 'PENDING'));
      unsubs.push(onSnapshot(qFinance, (snap) => {
        const docs = mapDocs(snap, 'creditTopups where status == PENDING');
        setRawDocs(prev => ({ ...prev, finance: docs }));
      }, (err) => console.warn('[PendingCounts] Finance listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Finance query error:', e);
    }

    // 2. Candidatures Sentinelles (KYC)
    try {
      const qSentinels = query(collection(db, 'sentinelApplications'), where('status', '==', 'PENDING'));
      unsubs.push(onSnapshot(qSentinels, (snap) => {
        const docs = mapDocs(snap, 'sentinelApplications where status == PENDING');
        setRawDocs(prev => ({ ...prev, sentinels: docs }));
      }, (err) => console.warn('[PendingCounts] Sentinels listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Sentinels query error:', e);
    }

    // 3. Modération des publications (Signalements FLAGGED)
    try {
      // Une publication signalée au moins une fois (le serveur ne pose jamais le statut FLAGGED)
      const qMod = query(collection(db, 'publications'), where('reportCount', '>', 0));
      unsubs.push(onSnapshot(qMod, (snap) => {
        const kept = { docs: snap.docs.filter((d: any) => !['HIDDEN', 'DELETED', 'REMOVED'].includes(String(d.data()?.status || ''))) };
        const docs = mapDocs(kept, 'publications signalées (reportCount > 0)');
        setRawDocs(prev => ({ ...prev, moderation: docs }));
      }, (err) => console.warn('[PendingCounts] Moderation listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Moderation query error:', e);
    }

    // 4. Incidents d'urgence critique ou élevée non résolus ET non expirés
    try {
      const qEmerg = query(collection(db, 'incidents'), where('severity', 'in', ['critique', 'eleve']));
      unsubs.push(onSnapshot(qEmerg, (snap) => {
        const unresolvedDocs = snap.docs.filter(d => {
          const inc = { id: d.id, ...d.data() } as Incident;
          if (inc.status === 'RESOLVED') return false;
          return !isIncidentExpired(inc);
        });
        const docs: PendingDocInfo[] = unresolvedDocs.map(d => {
          const data = d.data();
          const uid = data.userId || data.uid || data.user_id || '';
          const userIdTail = uid.length >= 3 ? uid.slice(-3) : (uid || 'N/A');
          const createdAt = data.createdAt || data.created_at || data.timestamp || 'N/A';
          return {
            id: d.id,
            status: data.status || 'PENDING',
            createdAt: typeof createdAt === 'string' ? createdAt : JSON.stringify(createdAt),
            userIdTail,
            reason: 'incidents where severity in [critique, eleve], status != RESOLVED, not expired',
            raw: data
          };
        });
        setRawDocs(prev => ({ ...prev, emergency: docs }));
      }, (err) => console.warn('[PendingCounts] Incidents listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Incidents query error:', e);
    }

    // 5. Demandes de services en attente + candidatures prestataires à examiner (catégorie Services)
    let serviceRequestDocsList: PendingDocInfo[] = [];
    let partnerApplicationDocsList: PendingDocInfo[] = [];
    const syncServicesRawDocs = () => {
      setRawDocs(prev => ({ ...prev, services: [...serviceRequestDocsList, ...partnerApplicationDocsList] }));
    };

    try {
      const qServices = query(collection(db, 'serviceRequests'), where('status', 'in', ['SEARCHING', 'SENT']));
      unsubs.push(onSnapshot(qServices, (snap) => {
        serviceRequestDocsList = mapDocs(snap, 'serviceRequests where status in [SEARCHING, SENT]');
        syncServicesRawDocs();
      }, (err) => console.warn('[PendingCounts] Services listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Services query error:', e);
    }

    try {
      const qPartnerApps = query(collection(db, 'partnerApplications'), where('status', '==', 'PENDING'));
      unsubs.push(onSnapshot(qPartnerApps, (snap) => {
        // L'identifiant inclut la date d'envoi : une nouvelle candidature après un refus réapparaît dans le badge.
        partnerApplicationDocsList = mapDocs(snap, 'partnerApplications where status == PENDING').map(d => ({
          ...d,
          id: `partnerApp_${d.id}_${String(d.raw?.submittedAt || '')}`
        }));
        syncServicesRawDocs();
      }, (err) => console.warn('[PendingCounts] Partner applications listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Partner applications query error:', e);
    }

    // 6. Feedbacks citoyens et messages support en attente (Catégorie feedback unifiée)
    let feedbackDocsList: PendingDocInfo[] = [];
    let supportDocsList: PendingDocInfo[] = [];

    const syncFeedbackRawDocs = () => {
      setRawDocs(prev => ({
        ...prev,
        feedback: [...feedbackDocsList, ...supportDocsList]
      }));
    };

    try {
      const qFeedback = query(
        collection(db, 'afrisos_feedbacks'), 
        where('status', 'in', ['NOUVEAU', 'NOUVELLE', 'PENDING'])
      );
      unsubs.push(onSnapshot(qFeedback, (snap) => {
        feedbackDocsList = mapDocs(snap, 'afrisos_feedbacks where status in [NOUVEAU, NOUVELLE, PENDING]');
        syncFeedbackRawDocs();
      }, (err) => console.warn('[PendingCounts] Feedback listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Feedback query error:', e);
    }

    try {
      const qSupport = query(
        collection(db, 'supportConversations'),
        where('status', '==', 'AWAITING_FOUNDER')
      );
      unsubs.push(onSnapshot(qSupport, (snap) => {
        supportDocsList = mapDocs(snap, 'supportConversations AWAITING_FOUNDER');
        syncFeedbackRawDocs();
      }, (err) => console.warn('[PendingCounts] SupportConversations listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] SupportConversations query error:', e);
    }

    // 7. Abonnements Bêta en attente (Business)
    try {
      const qSub = query(collection(db, 'subscriptionRequests'), where('status', '==', 'PENDING'));
      unsubs.push(onSnapshot(qSub, (snap) => {
        const docs = mapDocs(snap, 'subscriptionRequests where status == PENDING');
        setRawDocs(prev => ({ ...prev, business: docs }));
      }, (err) => console.warn('[PendingCounts] Business listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Business query error:', e);
    }

    return () => {
      unsubs.forEach(u => u());
    };
  }, [isFounderUser]);

  // 3. Calcul unifié : documents correspondant MOINS vus MOINS archivés
  const counts = useMemo<FounderPendingCounts>(() => {
    const isArchived = (docId: string) => Boolean(notificationState.archived?.[docId]);
    const isSeen = (cat: string, docId: string) => Boolean(notificationState.seen?.[cat]?.[docId]);

    const filterBadgeDocs = (cat: string, list: PendingDocInfo[]): PendingDocInfo[] => {
      return list.filter(d => !isArchived(d.id) && !isSeen(cat, d.id));
    };

    const financeDocs = filterBadgeDocs('finance', rawDocs.finance);
    const sentinelsDocs = filterBadgeDocs('sentinels', rawDocs.sentinels);
    const moderationDocs = filterBadgeDocs('moderation', rawDocs.moderation);
    const emergencyDocs = filterBadgeDocs('emergency', rawDocs.emergency);
    const servicesDocs = filterBadgeDocs('services', rawDocs.services);
    const feedbackDocs = filterBadgeDocs('feedback', rawDocs.feedback);
    const businessDocs = filterBadgeDocs('business', rawDocs.business);

    const total = (
      financeDocs.length +
      sentinelsDocs.length +
      moderationDocs.length +
      emergencyDocs.length +
      servicesDocs.length +
      feedbackDocs.length +
      businessDocs.length
    );

    return {
      finance: financeDocs.length,
      financeDocs,
      sentinels: sentinelsDocs.length,
      sentinelsDocs,
      moderation: moderationDocs.length,
      moderationDocs,
      emergency: emergencyDocs.length,
      emergencyDocs,
      services: servicesDocs.length,
      servicesDocs,
      feedback: feedbackDocs.length,
      feedbackDocs,
      business: businessDocs.length,
      businessDocs,
      total
    };
  }, [rawDocs, notificationState]);

  // Documents actifs (non archivés) par catégorie
  const activeDocsByCategory = useMemo(() => {
    const isArchived = (docId: string) => Boolean(notificationState.archived?.[docId]);
    return {
      finance: rawDocs.finance.filter(d => !isArchived(d.id)),
      sentinels: rawDocs.sentinels.filter(d => !isArchived(d.id)),
      moderation: rawDocs.moderation.filter(d => !isArchived(d.id)),
      emergency: rawDocs.emergency.filter(d => !isArchived(d.id)),
      services: rawDocs.services.filter(d => !isArchived(d.id)),
      feedback: rawDocs.feedback.filter(d => !isArchived(d.id)),
      business: rawDocs.business.filter(d => !isArchived(d.id))
    };
  }, [rawDocs, notificationState.archived]);

  // Documents archivés par catégorie
  const archivedDocsByCategory = useMemo(() => {
    const isArchived = (docId: string) => Boolean(notificationState.archived?.[docId]);
    return {
      finance: rawDocs.finance.filter(d => isArchived(d.id)),
      sentinels: rawDocs.sentinels.filter(d => isArchived(d.id)),
      moderation: rawDocs.moderation.filter(d => isArchived(d.id)),
      emergency: rawDocs.emergency.filter(d => isArchived(d.id)),
      services: rawDocs.services.filter(d => isArchived(d.id)),
      feedback: rawDocs.feedback.filter(d => isArchived(d.id)),
      business: rawDocs.business.filter(d => isArchived(d.id))
    };
  }, [rawDocs, notificationState.archived]);

  // Actions de modification d'état (marquer vu, archiver, désarchiver)
  const markSeen = useCallback(async (category: string, docIds: string[]) => {
    if (!founderUid) return;
    await FounderNotificationStateService.markSeen(founderUid, category, docIds);
  }, [founderUid]);

  const archiveDoc = useCallback(async (docId: string) => {
    if (!founderUid) return;
    await FounderNotificationStateService.archiveDoc(founderUid, docId);
  }, [founderUid]);

  const unarchiveDoc = useCallback(async (docId: string) => {
    if (!founderUid) return;
    await FounderNotificationStateService.unarchiveDoc(founderUid, docId);
  }, [founderUid]);

  return {
    counts,
    totalPendingCount: counts.total,
    formatBadge: formatPendingBadge,
    notificationState,
    rawDocsByCategory: rawDocs,
    activeDocsByCategory,
    archivedDocsByCategory,
    markSeen,
    archiveDoc,
    unarchiveDoc,
    founderUid
  };
}
