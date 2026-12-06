import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { isEntitlementActive } from '../utils/entitlementStatus';

/**
 * Droit daté acheté (users/{uid}/entitlements/{docId}) : Pass Trajet, Pack Aînés, etc.
 * Lecture seule : le serveur seul écrit ce droit après un paiement confirmé.
 */
export interface EntitlementStatus {
  active: boolean;
  startsAt?: string;
  expiresAt?: string;
  loading: boolean;
}

export function useEntitlement(docId: string): EntitlementStatus {
  const { firebaseUser, isGuest, loading: authLoading } = useAuth();
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!firebaseUser?.uid || isGuest || !db) { setData(null); setLoading(false); return; }
    const unsub = onSnapshot(
      doc(db, 'users', firebaseUser.uid, 'entitlements', docId),
      (snap) => { setData(snap.exists() ? snap.data() : null); setLoading(false); },
      () => { setData(null); setLoading(false); }
    );
    return () => unsub();
  }, [firebaseUser?.uid, isGuest, authLoading, docId]);

  return {
    active: isEntitlementActive(data),
    startsAt: data?.startsAt,
    expiresAt: data?.expiresAt,
    loading: authLoading || loading
  };
}
