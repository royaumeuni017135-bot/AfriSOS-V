import { useState, useEffect } from 'react';
import { SubscriptionService } from '../services/SubscriptionService';
import { useAuth } from '../context/AuthContext';

export interface SentinelPassStatus {
  active: boolean;
  startedAt?: string;
  expiresAt?: string;
  loading: boolean;
}

export function useSentinelPass(): SentinelPassStatus {
  const { firebaseUser, isGuest, loading: authLoading } = useAuth();
  const [passData, setPassData] = useState<any | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (authLoading) return;

    if (!firebaseUser?.uid || isGuest) {
      setPassData(null);
      setLoading(false);
      return;
    }

    const unsub = SubscriptionService.subscribeSentinelPass(firebaseUser.uid, (data) => {
      setPassData(data);
      setLoading(false);
    });

    return () => unsub();
  }, [firebaseUser?.uid, isGuest, authLoading]);

  const isActive = !!passData && !!passData.active && new Date(passData.expiresAt).getTime() > Date.now();

  return {
    active: isActive,
    startedAt: passData?.startedAt,
    expiresAt: passData?.expiresAt,
    loading: authLoading || loading
  };
}
