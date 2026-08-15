import { FamilyCircle, FamilyPermissions, FamilyRole } from '../types';
import { FamilyRepository } from '../repositories/FamilyRepository';
import { FAMILY_PLANS } from '../config/familyPlans';
import { getOrCreateWallet, updateWalletBalance } from './walletService';

export class FamilyService {
  static async getUserCircle(userId: string): Promise<FamilyCircle | null> {
    if (!userId) return null;
    return await FamilyRepository.getCircleByUser(userId);
  }

  static async createCircle(userId: string, name: string, description: string = '', user: { name: string; email: string; phone?: string }): Promise<FamilyCircle> {
    if (!userId) throw new Error('Utilisateur non authentifié');
    if (!name || name.trim().length < 2) throw new Error('Le nom de famille doit contenir au moins 2 caractères.');
    return await FamilyRepository.createCircle(userId, name, description, user.name, user.email, user.phone);
  }

  static async inviteMember(circleId: string, email: string, currentUserId: string): Promise<FamilyCircle> {
    if (!email || !email.includes('@')) throw new Error('Adresse email invalide');
    return await FamilyRepository.inviteMember(circleId, email, currentUserId);
  }

  static async acceptInvitation(circleId: string, invitationId: string, user: { uid: string; name: string; email: string; phone?: string }): Promise<FamilyCircle> {
    return await FamilyRepository.acceptInvitation(circleId, invitationId, user);
  }

  static async refuseInvitation(circleId: string, invitationId: string): Promise<FamilyCircle> {
    return await FamilyRepository.refuseInvitation(circleId, invitationId);
  }

  static async removeMember(circleId: string, memberUserId: string): Promise<FamilyCircle> {
    return await FamilyRepository.removeMember(circleId, memberUserId);
  }

  static async updatePermissions(circleId: string, memberUserId: string, permissions: FamilyPermissions): Promise<FamilyCircle> {
    return await FamilyRepository.updateMemberPermissions(circleId, memberUserId, permissions);
  }

  static async updateRole(circleId: string, memberUserId: string, role: FamilyRole): Promise<FamilyCircle> {
    return await FamilyRepository.updateMemberRole(circleId, memberUserId, role);
  }

  static async purchasePlanWithWallet(
    userId: string,
    circleId: string,
    plan: 'FREE' | 'PLUS' | 'PRO' | 'MAX',
    period: 'monthly' | 'yearly',
    idempotencyKey: string
  ): Promise<{ success: boolean; error?: string; updatedCircle?: FamilyCircle }> {
    if (!userId) {
      return { success: false, error: 'Utilisateur non authentifié' };
    }

    if (plan === 'FREE') {
      return { success: false, error: 'Le plan gratuit ne nécessite pas de paiement par Wallet.' };
    }

    if (!['PLUS', 'PRO', 'MAX'].includes(plan)) {
      return { success: false, error: "Ce plan d'abonnement est invalide ou non disponible." };
    }

    const IDEMPOTENCY_KEYS_KEY = 'afrisos_idempotency_keys_v1';
    try {
      const keysRaw = localStorage.getItem(IDEMPOTENCY_KEYS_KEY);
      const keys: string[] = keysRaw ? JSON.parse(keysRaw) : [];
      if (keys.includes(idempotencyKey)) {
        const circle = await FamilyRepository.getCircle(circleId);
        return { success: true, updatedCircle: circle || undefined };
      }
    } catch (e) {
      console.error('Idempotency check failed', e);
    }

    const planInfo = FAMILY_PLANS[plan];
    if (!planInfo) {
      return { success: false, error: 'Plan d’abonnement inconnu.' };
    }

    const price = period === 'monthly' ? planInfo.priceMonthlyXof : planInfo.priceYearlyXof;
    const wallet = getOrCreateWallet(userId);

    if (wallet.balance < price) {
      return { success: false, error: 'Solde Wallet insuffisant.' };
    }

    const newBalance = wallet.balance - price;
    const txId = `tx_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const referenceId = `REF-FAM-${Math.floor(100000 + Math.random() * 900000)}`;

    try {
      // Débiter le portefeuille
      updateWalletBalance(userId, newBalance);

      // Enregistrer la transaction ledger du Wallet
      const TRANSACTIONS_KEY = 'afrisos_transactions_v1';
      const txRaw = localStorage.getItem(TRANSACTIONS_KEY);
      const txs: any[] = txRaw ? JSON.parse(txRaw) : [];
      txs.push({
        id: txId,
        walletId: wallet.id,
        userId,
        type: 'FAMILY_SUBSCRIPTION',
        amount: price,
        currency: 'XOF',
        status: 'COMPLETED',
        method: 'CARD', // Achat interne avec solde Wallet
        reference: referenceId,
        description: `Abonnement Family : ${planInfo.name} (${period === 'monthly' ? 'Mensuel' : 'Annuel'})`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        processedAt: new Date().toISOString(),
        processedBy: 'Ledger AfriSOS'
      });
      localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(txs));

      // Enregistrer la clé d'idempotence
      const keysRaw = localStorage.getItem(IDEMPOTENCY_KEYS_KEY);
      const keys: string[] = keysRaw ? JSON.parse(keysRaw) : [];
      keys.push(idempotencyKey);
      localStorage.setItem(IDEMPOTENCY_KEYS_KEY, JSON.stringify(keys));

      // Enregistrer le paiement dans la table de comptabilité d'AfriSOS pour la console fondateur
      const payment = {
        id: `pay_family_${Date.now()}`,
        userId,
        planId: plan,
        amountXof: price,
        currency: 'FCFA',
        status: 'completed',
        paymentMethod: 'WALLET',
        createdAt: new Date().toISOString(),
        referenceId: referenceId,
        walletTransactionId: txId
      };
      const existingRaw = localStorage.getItem('afrisos_payments_v1');
      const payments = existingRaw ? JSON.parse(existingRaw) : [];
      localStorage.setItem('afrisos_payments_v1', JSON.stringify([payment, ...payments]));

      // Activer l'abonnement Family
      const startDate = new Date().toISOString();
      const days = period === 'monthly' ? 30 : 365;
      const expiryDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

      const updatedCircle = await FamilyRepository.updateCirclePlan(circleId, plan, {
        active: true,
        startDate,
        expiryDate,
        billingPeriod: period,
        transactionId: txId
      });

      return { success: true, updatedCircle };
    } catch (error: any) {
      console.error('Paiement par Wallet échoué, rollback...', error);
      // Rollback du solde
      updateWalletBalance(userId, wallet.balance);
      return { success: false, error: `Une erreur interne est survenue : ${error.message || error}` };
    }
  }

  static async updatePlan(circleId: string, plan: 'FREE' | 'PLUS' | 'PRO' | 'MAX', period: 'monthly' | 'yearly' = 'monthly'): Promise<FamilyCircle> {
    const updated = await FamilyRepository.updateCirclePlan(circleId, plan);
    
    // Log payment if upgrading to paid plan
    if (plan !== 'FREE') {
      try {
        const planInfo = FAMILY_PLANS[plan];
        const price = period === 'monthly' ? planInfo.priceMonthlyXof : planInfo.priceYearlyXof;
        
        const payment = {
          id: `pay_family_${Date.now()}`,
          userId: 'current_user',
          planId: plan,
          amountXof: price,
          currency: 'FCFA',
          status: 'completed',
          paymentMethod: 'WAVE',
          createdAt: new Date().toISOString(),
          referenceId: `REF-FAM-${Math.floor(100000 + Math.random() * 900000)}`,
        };

        const existingRaw = localStorage.getItem('afrisos_payments_v1');
        const payments = existingRaw ? JSON.parse(existingRaw) : [];
        localStorage.setItem('afrisos_payments_v1', JSON.stringify([payment, ...payments]));
      } catch (e) {
        console.error('[FamilyService] Failed to record payment:', e);
      }
    }
    
    return updated;
  }

  static async leaveCircle(circleId: string, userId: string): Promise<void> {
    await FamilyRepository.leaveCircle(circleId, userId);
  }

  static getFamilyMetrics() {
    let freeCount = 0;
    let plusCount = 0;
    let proCount = 0;
    let maxCount = 0;

    // Load active circle (if any) from cache
    try {
      const rawCircle = localStorage.getItem('afrisos_family_circle_v1');
      if (rawCircle) {
        const circle = JSON.parse(rawCircle);
        if (circle.plan === 'FREE') freeCount++;
        else if (circle.plan === 'PLUS') plusCount++;
        else if (circle.plan === 'PRO') proCount++;
        else if (circle.plan === 'MAX') maxCount++;
      }
    } catch (e) {
      console.error('[FamilyService] Failed to parse local circle for metrics:', e);
    }

    // Load payments to calculate family revenues
    let totalRevenues = 0;
    let activeSubscriptions = 0;
    try {
      const rawPayments = localStorage.getItem('afrisos_payments_v1');
      if (rawPayments) {
        const payments = JSON.parse(rawPayments);
        payments.forEach((p: any) => {
          if (['PLUS', 'PRO', 'MAX'].includes(p.planId) || p.id?.includes('family')) {
            totalRevenues += p.amountXof || 0;
            activeSubscriptions++;
          }
        });
      }
    } catch (e) {
      console.error('[FamilyService] Failed to parse payments for metrics:', e);
    }

    const totalCircles = freeCount + plusCount + proCount + maxCount;
    const conversionsRate = totalCircles > 0 ? ((plusCount + proCount + maxCount) / totalCircles) * 100 : 0;

    return {
      freeCount,
      plusCount,
      proCount,
      maxCount,
      totalRevenues,
      activeSubscriptions,
      expiredSubscriptions: 0,
      conversionsRate,
      planDistribution: {
        FREE: freeCount,
        PLUS: plusCount,
        PRO: proCount,
        MAX: maxCount
      }
    };
  }
}
