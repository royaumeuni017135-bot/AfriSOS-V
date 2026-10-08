import { useState, useEffect } from 'react';
import { db } from '../config/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { FOUNDER_EMAIL } from '../services/SentinelService';
import { Incident } from '../types';
import { isIncidentExpired } from '../services/IncidentExpirationService';

export interface FounderPendingCounts {
  finance: number;         // Demandes de recharge PENDING
  sentinels: number;       // Candidatures Sentinelles PENDING
  moderation: number;      // Publications signalées FLAGGED
  emergency: number;       // Incidents critiques ou élevés non résolus et non expirés
  services: number;        // Demandes de dépannage / services non assignées
  feedback: number;        // Feedbacks / bugs citoyens PENDING, NOUVEAU, NOUVELLE
  business: number;        // Abonnements manuels Bêta PENDING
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

    // Helper strict : garantit que le total consolidé est TOUJOURS rigoureusement la somme des 7 sources
    const updateCategory = (key: keyof Omit<FounderPendingCounts, 'total'>, val: number) => {
      setCounts(prev => {
        const next = { ...prev, [key]: val };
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

    // 1. Recharges en attente (Finance)
    try {
      const qFinance = query(collection(db, 'creditTopups'), where('status', '==', 'PENDING'));
      unsubs.push(onSnapshot(qFinance, (snap) => {
        updateCategory('finance', snap.size);
      }, (err) => console.warn('[PendingCounts] Finance listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Finance query error:', e);
    }

    // 2. Candidatures Sentinelles (KYC)
    try {
      const qSentinels = query(collection(db, 'sentinelApplications'), where('status', '==', 'PENDING'));
      unsubs.push(onSnapshot(qSentinels, (snap) => {
        updateCategory('sentinels', snap.size);
      }, (err) => console.warn('[PendingCounts] Sentinels listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Sentinels query error:', e);
    }

    // 3. Modération des publications (Signalements)
    try {
      const qMod = query(collection(db, 'publications'), where('status', '==', 'FLAGGED'));
      unsubs.push(onSnapshot(qMod, (snap) => {
        updateCategory('moderation', snap.size);
      }, (err) => console.warn('[PendingCounts] Moderation listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Moderation query error:', e);
    }

    // 4. Incidents d'urgence critique ou élevée non résolus ET non expirés
    try {
      const qEmerg = query(collection(db, 'incidents'), where('severity', 'in', ['critique', 'eleve']));
      unsubs.push(onSnapshot(qEmerg, (snap) => {
        const unresolvedAndActive = snap.docs.filter(d => {
          const inc = { id: d.id, ...d.data() } as Incident;
          if (inc.status === 'RESOLVED') return false;
          return !isIncidentExpired(inc);
        }).length;
        updateCategory('emergency', unresolvedAndActive);
      }, (err) => console.warn('[PendingCounts] Incidents listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Incidents query error:', e);
    }

    // 5. Demandes de services en attente (Services)
    try {
      const qServices = query(collection(db, 'serviceRequests'), where('status', 'in', ['SEARCHING', 'SENT']));
      unsubs.push(onSnapshot(qServices, (snap) => {
        updateCategory('services', snap.size);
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
        updateCategory('feedback', snap.size);
      }, (err) => console.warn('[PendingCounts] Feedback listener notice:', err.message)));
    } catch (e) {
      console.warn('[PendingCounts] Feedback query error:', e);
    }

    // 7. Abonnements Bêta en attente (Business)
    try {
      const qSub = query(collection(db, 'subscriptionRequests'), where('status', '==', 'PENDING'));
      unsubs.push(onSnapshot(qSub, (snap) => {
        updateCategory('business', snap.size);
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
