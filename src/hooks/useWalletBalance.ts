import { useState, useEffect } from 'react';
import { AfriSOSCreditAccount } from '../types';
import { subscribeToCreditAccount } from '../services/walletService';
import { useAuth } from '../context/AuthContext';

export interface UseWalletBalanceResult {
  balance: number;
  heldCredits: number;
  formattedBalance: string;
  currency: string;
  loading: boolean;
  creditAccount: AfriSOSCreditAccount | null;
}

/**
 * Hook souverain partagé pour accéder au solde officiel du compte de crédit Firestore.
 * Source de vérité unique : collection /creditAccounts/{userId}
 */
export function useWalletBalance(explicitUserId?: string): UseWalletBalanceResult {
  const { firebaseUser, user } = useAuth();
  const targetUserId = explicitUserId || firebaseUser?.uid || user?.id || '';

  const [creditAccount, setCreditAccount] = useState<AfriSOSCreditAccount | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (!targetUserId || targetUserId === 'guest_user_id') {
      setCreditAccount({
        userId: targetUserId || 'guest',
        availableCredits: 0,
        heldCredits: 0,
        currency: 'XOF',
        updatedAt: new Date().toISOString()
      });
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubscribe = subscribeToCreditAccount(targetUserId, (account) => {
      setCreditAccount(account);
      setLoading(false);
    });

    return () => {
      unsubscribe();
    };
  }, [targetUserId]);

  const balance = creditAccount?.availableCredits ?? 0;
  const heldCredits = creditAccount?.heldCredits ?? 0;
  const currency = creditAccount?.currency || 'XOF';
  const formattedBalance = `${balance.toLocaleString('fr-FR')} ${currency}`;

  return {
    balance,
    heldCredits,
    formattedBalance,
    currency,
    loading,
    creditAccount
  };
}
