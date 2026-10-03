import { useState, useEffect } from 'react';
import { db } from '../config/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { FOUNDER_EMAIL } from '../services/SentinelService';

export interface FounderPendingCounts {
  finance: number;         // Demandes de recharge PENDING
  sentinels: number;       // Candidatures Sentinelles PENDING
  moderation: number;      // Publications signalées FLAGGED
  emergency: number;       // Incidents critiques ou élevés non résolus
  services: number;        // Demandes de dépannage / services non assignées
  feedback: number;        // Feedbacks / bugs citoyens PENDING
  business: number;        // Abonnements manuels Bêta PENDING
  total: number;           // Total consolidé de toutes les urgences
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
    sentinels: 0,
    moderation: 0,
    emergency: 0,
    services: 0,
    feedback: 0,
    business: 0,
    total: 0
  });

  useEffect(() => {
    if (!isFounderUser || !db) {
      setCounts({
        finance: 0,
        sentinels: 0,
        moderation: 0,
        emergency: 0,
        services: 0,
        feedback: 0,
        business: 0,
        total: 0
      });
      return;
    }

    const unsubs: Array<() => void> = [];

    // 1. Recharges en attente (Finance)
    try {
      const qFinance = query(collection(db, 'creditTopups'), where('status', '==', 'PENDING'));
      unsubs.push(onSnapshot(qFinance, (snap) => {
        setCounts(prev => {
          const finance = snap.size;
          const total = finance + prev.sentinels + prev.moderation + prev.emergency + prev.services + prev.feedback + prev.business;
          return { ...prev, finance, total };
        });
      }, (err) => console.warn('[PendingCounts] Finance listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Finance query error:', e);
    }

    // 2. Candidatures Sentinelles (KYC)
    try {
      const qSentinels = query(collection(db, 'sentinelApplications'), where('status', '==', 'PENDING'));
      unsubs.push(onSnapshot(qSentinels, (snap) => {
        setCounts(prev => {
          const sentinels = snap.size;
          const total = prev.finance + sentinels + prev.moderation + prev.emergency + prev.services + prev.feedback + prev.business;
          return { ...prev, sentinels, total };
        });
      }, (err) => console.warn('[PendingCounts] Sentinels listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Sentinels query error:', e);
    }

    // 3. Modération des publications (Signalements)
    try {
      const qMod = query(collection(db, 'publications'), where('status', '==', 'FLAGGED'));
      unsubs.push(onSnapshot(qMod, (snap) => {
        setCounts(prev => {
          const moderation = snap.size;
          const total = prev.finance + prev.sentinels + moderation + prev.emergency + prev.services + prev.feedback + prev.business;
          return { ...prev, moderation, total };
        });
      }, (err) => console.warn('[PendingCounts] Moderation listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Moderation query error:', e);
    }

    // 4. Incidents d'urgence critique ou élevée
    try {
      const qEmerg = query(collection(db, 'incidents'), where('severity', 'in', ['critique', 'eleve']));
      unsubs.push(onSnapshot(qEmerg, (snap) => {
        const unresolved = snap.docs.filter(d => d.data().status !== 'RESOLVED').length;
        setCounts(prev => {
          const emergency = unresolved;
          const total = prev.finance + prev.sentinels + prev.moderation + emergency + prev.services + prev.feedback + prev.business;
          return { ...prev, emergency, total };
        });
      }, (err) => console.warn('[PendingCounts] Incidents listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Incidents query error:', e);
    }

    // 5. Demandes de services en attente (Services)
    try {
      const qServices = query(collection(db, 'serviceRequests'), where('status', 'in', ['SEARCHING', 'SENT']));
      unsubs.push(onSnapshot(qServices, (snap) => {
        setCounts(prev => {
          const services = snap.size;
          const total = prev.finance + prev.sentinels + prev.moderation + prev.emergency + services + prev.feedback + prev.business;
          return { ...prev, services, total };
        });
      }, (err) => console.warn('[PendingCounts] Services listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Services query error:', e);
    }

    // 6. Feedbacks citoyens en attente
    try {
      const qFeedback = query(collection(db, 'afrisos_feedbacks'), where('status', '==', 'PENDING'));
      unsubs.push(onSnapshot(qFeedback, (snap) => {
        setCounts(prev => {
          const feedback = snap.size;
          const total = prev.finance + prev.sentinels + prev.moderation + prev.emergency + prev.services + feedback + prev.business;
          return { ...prev, feedback, total };
        });
      }, (err) => console.warn('[PendingCounts] Feedback listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Feedback query error:', e);
    }

    // 7. Abonnements Bêta en attente (Business)
    try {
      const qSub = query(collection(db, 'subscriptionRequests'), where('status', '==', 'PENDING'));
      unsubs.push(onSnapshot(qSub, (snap) => {
        setCounts(prev => {
          const business = snap.size;
          const total = prev.finance + prev.sentinels + prev.moderation + prev.emergency + prev.services + prev.feedback + business;
          return { ...prev, business, total };
        });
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
