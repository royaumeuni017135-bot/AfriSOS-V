import { useState, useEffect } from 'react';
import { db } from '../config/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { FOUNDER_EMAIL } from '../services/SentinelService';
import { Incident } from '../types';
import { isIncidentExpired } from '../services/IncidentExpirationService';

export interface PendingDocInfo {
  id: string;
  status: string;
  createdAt?: string;
  userIdTail?: string;
  reason: string;
}

export interface FounderPendingCounts {
  finance: number;         // Demandes de recharge PENDING
  financeDocs: PendingDocInfo[];
  sentinels: number;       // Candidatures Sentinelles PENDING
  sentinelsDocs: PendingDocInfo[];
  moderation: number;      // Publications signalées FLAGGED
  moderationDocs: PendingDocInfo[];
  emergency: number;       // Incidents critiques ou élevés non résolus et non expirés
  emergencyDocs: PendingDocInfo[];
  services: number;        // Demandes de dépannage / services non assignées
  servicesDocs: PendingDocInfo[];
  feedback: number;        // Feedbacks / bugs citoyens PENDING, NOUVEAU, NOUVELLE
  feedbackDocs: PendingDocInfo[];
  business: number;        // Abonnements manuels Bêta PENDING
  businessDocs: PendingDocInfo[];
  total: number;           // Total consolidé strict égal à la somme des 7 sources
}

export function formatPendingBadge(count: number): string {
  if (count <= 0) return '';
  if (count > 99) return '99+';
  return String(count);
}

/**
 * Hook souverain temps réel pour les compteurs d'urgence du Fondateur.
 * Source unique de vérité connectée aux requêtes Firestore ciblées.
 */
export function useFounderPendingCounts(): {
  counts: FounderPendingCounts;
  totalPendingCount: number;
  formatBadge: (count: number) => string;
} {
  const { firebaseUser, user } = useAuth();
  
  const isFounderUser = Boolean(
    (firebaseUser?.email && firebaseUser.email.toLowerCase().trim() === FOUNDER_EMAIL.toLowerCase().trim()) ||
    (user?.role as string) === 'SUPER_FOUNDER' ||
    user?.role === 'FOUNDER'
  );

  const [counts, setCounts] = useState<FounderPendingCounts>({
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
  });

  useEffect(() => {
    if (!isFounderUser || !db) {
      setCounts({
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
      });
      return;
    }

    const unsubs: Array<() => void> = [];

    const updateCategory = (
      keyCount: keyof Omit<FounderPendingCounts, 'total'>,
      keyDocs: keyof FounderPendingCounts,
      count: number,
      docs: PendingDocInfo[]
    ) => {
      setCounts(prev => {
        const next = { ...prev, [keyCount]: count, [keyDocs]: docs };
        const total = (
          next.finance +
          next.sentinels +
          next.moderation +
          next.emergency +
          next.services +
          next.feedback +
          next.business
        );
        return { ...next, total };
      });
    };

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
          reason
        };
      });
    };

    // 1. Recharges en attente (Finance)
    try {
      const qFinance = query(collection(db, 'creditTopups'), where('status', '==', 'PENDING'));
      unsubs.push(onSnapshot(qFinance, (snap) => {
        const docs = mapDocs(snap, 'creditTopups where status == PENDING');
        updateCategory('finance', 'financeDocs', snap.size, docs);
      }, (err) => console.warn('[PendingCounts] Finance listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Finance query error:', e);
    }

    // 2. Candidatures Sentinelles (KYC)
    try {
      const qSentinels = query(collection(db, 'sentinelApplications'), where('status', '==', 'PENDING'));
      unsubs.push(onSnapshot(qSentinels, (snap) => {
        const docs = mapDocs(snap, 'sentinelApplications where status == PENDING');
        updateCategory('sentinels', 'sentinelsDocs', snap.size, docs);
      }, (err) => console.warn('[PendingCounts] Sentinels listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Sentinels query error:', e);
    }

    // 3. Modération des publications (Signalements)
    try {
      const qMod = query(collection(db, 'publications'), where('status', '==', 'FLAGGED'));
      unsubs.push(onSnapshot(qMod, (snap) => {
        const docs = mapDocs(snap, 'publications where status == FLAGGED');
        updateCategory('moderation', 'moderationDocs', snap.size, docs);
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
            reason: 'incidents where severity in [critique, eleve], status != RESOLVED, not expired'
          };
        });
        updateCategory('emergency', 'emergencyDocs', docs.length, docs);
      }, (err) => console.warn('[PendingCounts] Incidents listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Incidents query error:', e);
    }

    // 5. Demandes de services en attente (Services)
    try {
      const qServices = query(collection(db, 'serviceRequests'), where('status', 'in', ['SEARCHING', 'SENT']));
      unsubs.push(onSnapshot(qServices, (snap) => {
        const docs = mapDocs(snap, 'serviceRequests where status in [SEARCHING, SENT]');
        updateCategory('services', 'servicesDocs', snap.size, docs);
      }, (err) => console.warn('[PendingCounts] Services listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Services query error:', e);
    }

    // 6. Feedbacks citoyens en attente (Statuts : NOUVEAU, NOUVELLE, PENDING)
    try {
      const qFeedback = query(
        collection(db, 'afrisos_feedbacks'), 
        where('status', 'in', ['NOUVEAU', 'NOUVELLE', 'PENDING'])
      );
      unsubs.push(onSnapshot(qFeedback, (snap) => {
        const docs = mapDocs(snap, 'afrisos_feedbacks where status in [NOUVEAU, NOUVELLE, PENDING]');
        updateCategory('feedback', 'feedbackDocs', snap.size, docs);
      }, (err) => console.warn('[PendingCounts] Feedback listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Feedback query error:', e);
    }

    // 7. Abonnements Bêta en attente (Business)
    try {
      const qSub = query(collection(db, 'subscriptionRequests'), where('status', '==', 'PENDING'));
      unsubs.push(onSnapshot(qSub, (snap) => {
        const docs = mapDocs(snap, 'subscriptionRequests where status == PENDING');
        updateCategory('business', 'businessDocs', snap.size, docs);
      }, (err) => console.warn('[PendingCounts] Business listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Business query error:', e);
    }

    return () => {
      unsubs.forEach(u => u());
    };
  }, [isFounderUser]);

  return {
    counts,
    totalPendingCount: counts.total,
    formatBadge: formatPendingBadge
  };
}
