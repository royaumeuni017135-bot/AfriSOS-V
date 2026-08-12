import React, { useState, useEffect } from 'react';
import { Users, Shield, UserPlus, Settings, Bell, Lock, Heart, CheckCircle2, AlertCircle, ArrowUpRight, Sparkles, Check, Crown, Zap, Gift, Wallet } from 'lucide-react';
import { useFamilyCircle } from '../../hooks/useFamilyCircle';
import { FamilySettingsModal } from '../Family/FamilySettingsModal';
import { FAMILY_PLANS } from '../../config/familyPlans';
import { getOrCreateWallet } from '../../services/walletService';

interface FamilyDashboardViewProps {
  currentUser: { uid?: string; id?: string; name: string; email: string; phone?: string };
}

export const FamilyDashboardView: React.FC<FamilyDashboardViewProps> = ({ currentUser }) => {
  const {
    circle,
    loading,
    error,
    createCircle,
    inviteMember,
    removeMember,
    updatePermissions,
    updatePlan,
    purchasePlanWithWallet,
    leaveCircle
  } = useFamilyCircle(currentUser);

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [newCircleName, setNewCircleName] = useState('');
  const [creating, setCreating] = useState(false);
  
  // Billing cycle toggle: 'monthly' | 'yearly'
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [updatingPlan, setUpdatingPlan] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [walletBalance, setWalletBalance] = useState<number>(0);

  const userId = currentUser.uid || currentUser.id || '';

  // Load wallet balance
  useEffect(() => {
    if (userId) {
      const wallet = getOrCreateWallet(userId);
      setWalletBalance(wallet.balance);
    }
  }, [userId, circle]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCircleName.trim()) return;
    setCreating(true);
    try {
      await createCircle(newCircleName.trim());
      setNewCircleName('');
    } catch (err: any) {
      alert('Erreur: ' + err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleUpgrade = async (planId: 'FREE' | 'PLUS' | 'PRO' | 'MAX') => {
    if (!circle) return;
    setUpdatingPlan(planId);
    setSuccessMessage(null);
    try {
      // Rule: Check if current members count exceeds new target plan limit
      const targetPlanInfo = FAMILY_PLANS[planId];
      if (circle.members.length > targetPlanInfo.maxMembers) {
        throw new Error(
          `Impossible de passer à l'abonnement ${targetPlanInfo.name} car vous avez actuellement ${circle.members.length} membres actifs. La limite pour ce plan est de ${targetPlanInfo.maxMembers} membres.`
        );
      }

      if (planId === 'FREE') {
        await updatePlan(planId);
        setSuccessMessage(`Votre abonnement a bien été mis à niveau vers : ${targetPlanInfo.name} !`);
      } else {
        const price = billingCycle === 'monthly' ? targetPlanInfo.priceMonthlyXof : targetPlanInfo.priceYearlyXof;
        const wallet = getOrCreateWallet(userId);
        if (wallet.balance < price) {
          throw new Error(`Solde Wallet insuffisant pour ce plan. Vous avez ${wallet.balance.toLocaleString()} FCFA mais ${price.toLocaleString()} FCFA sont requis.`);
        }

        const idempotencyKey = `idem_fam_${circle.id}_${planId}_${billingCycle}_${Date.now()}`;
        await purchasePlanWithWallet(planId, billingCycle, idempotencyKey);
        
        // Refresh wallet state
        const updatedWallet = getOrCreateWallet(userId);
        setWalletBalance(updatedWallet.balance);

        setSuccessMessage(`Votre abonnement a bien été mis à niveau et payé via votre Wallet : ${targetPlanInfo.name} (${billingCycle === 'monthly' ? 'Mensuel' : 'Annuel'}) !`);
      }
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err: any) {
      alert(err.message || 'Erreur lors de la mise à niveau');
    } finally {
      setUpdatingPlan(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] text-gray-400">
        <p>Chargement d'AfriSOS Family...</p>
      </div>
    );
  }

  const isOwner = circle?.ownerId === userId;
  const currentPlanInfo = circle ? FAMILY_PLANS[circle.plan] : null;

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6 pb-24">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-[#121215] border border-amber-500/20 rounded-2xl p-6 shadow-xl">
        <div className="flex items-center space-x-4">
          <div className="p-3 rounded-2xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
            <Users className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-2xl font-bold font-serif text-white flex items-center gap-2">
              AfriSOS Family
              {circle && (
                <span className="text-[11px] px-2.5 py-0.5 rounded-full font-sans bg-amber-500/10 text-amber-400 border border-amber-500/20 font-semibold">
                  {currentPlanInfo?.name}
                </span>
              )}
            </h1>
            <p className="text-sm text-gray-400">Cercle de confiance et de sécurité rapprochée</p>
          </div>
        </div>
        {circle && (
          <button
            onClick={() => setIsSettingsOpen(true)}
            className="flex items-center justify-center space-x-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-sm transition-colors shadow-lg"
          >
            <Settings className="w-4 h-4" />
            <span>Gérer le cercle</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
          {error}
        </div>
      )}

      {successMessage && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
          <span>{successMessage}</span>
        </div>
      )}

      {!circle ? (
        <div className="bg-[#121215] border border-white/10 rounded-2xl p-8 text-center space-y-6 max-w-md mx-auto shadow-2xl">
          <div className="w-16 h-16 bg-amber-500/10 text-amber-400 rounded-full flex items-center justify-center mx-auto border border-amber-500/20">
            <Shield className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-white font-serif">Créez votre Cercle Familial</h2>
            <p className="text-sm text-gray-400">
              Protégez vos proches en temps réel. Partagez vos alertes SOS et vos trajets sécurisés en toute confiance.
            </p>
          </div>
          <form onSubmit={handleCreate} className="space-y-4">
            <input
              type="text"
              value={newCircleName}
              onChange={(e) => setNewCircleName(e.target.value)}
              placeholder="Nom du cercle (ex: Famille Kouassi)"
              required
              className="w-full px-4 py-3 rounded-xl bg-[#18181C] border border-white/10 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-amber-500"
            />
            <button
              type="submit"
              disabled={creating}
              className="w-full py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-semibold text-sm transition-colors disabled:opacity-50 shadow-lg"
            >
              {creating ? 'Création en cours...' : 'Créer mon cercle familial'}
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Circle Overview Card */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-5 rounded-2xl bg-[#121215] border border-white/10 shadow-lg space-y-2">
              <span className="text-xs text-gray-400 font-medium">Statut du Cercle</span>
              <div className="flex items-center space-x-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <span className="text-lg font-bold text-white">Actif & Sécurisé</span>
              </div>
              <p className="text-xs text-gray-500">Plan : <strong className="text-amber-400">{currentPlanInfo?.name}</strong></p>
            </div>

            <div className="p-5 rounded-2xl bg-[#121215] border border-white/10 shadow-lg space-y-2">
              <span className="text-xs text-gray-400 font-medium">Membres Protégés</span>
              <div className="flex items-center space-x-2">
                <Users className="w-5 h-5 text-amber-400" />
                <span className="text-lg font-bold text-white">
                  {circle.members.length} / {currentPlanInfo?.maxMembers}
                </span>
              </div>
              <p className="text-xs text-gray-500">Capacité maximale de l'abonnement</p>
            </div>

            <div className="p-5 rounded-2xl bg-[#121215] border border-white/10 shadow-lg space-y-2">
              <span className="text-xs text-gray-400 font-medium">Confidentialité</span>
              <div className="flex items-center space-x-2">
                <Lock className="w-5 h-5 text-sky-400" />
                <span className="text-lg font-bold text-white">Chiffré & Contrôlé</span>
              </div>
              <p className="text-xs text-gray-500">Partage sur consentement</p>
            </div>
          </div>

          {/* Members Grid */}
          <div className="bg-[#121215] border border-white/10 rounded-2xl p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white font-serif">Membres du Cercle</h2>
              <button
                onClick={() => setIsSettingsOpen(true)}
                className="text-xs text-amber-400 hover:text-amber-300 font-medium transition-colors"
              >
                Gérer les permissions →
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {circle.members.map((member) => (
                <div key={member.id} className="p-4 rounded-xl bg-[#18181C] border border-white/5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{member.name}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                      member.role === 'OWNER' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : 'bg-white/10 text-gray-300'
                    }`}>
                      {member.role}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400">{member.email}</p>
                  <div className="pt-2 border-t border-white/5 flex flex-wrap gap-1.5 text-[10px] text-gray-400">
                    <span className={`px-2 py-0.5 rounded ${member.permissions.locationOnSos ? 'bg-emerald-500/10 text-emerald-400' : 'bg-white/5 text-gray-500'}`}>
                      SOS
                    </span>
                    <span className={`px-2 py-0.5 rounded ${member.permissions.locationOnActiveRoute ? 'bg-emerald-500/10 text-emerald-400' : 'bg-white/5 text-gray-500'}`}>
                      Trajet
                    </span>
                    <span className={`px-2 py-0.5 rounded ${member.permissions.emergencyAlerts ? 'bg-emerald-500/10 text-emerald-400' : 'bg-white/5 text-gray-500'}`}>
                      Urgences
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Business & Commercial Plans Grids (Premium Dashboard Component) */}
          <div className="bg-[#121215] border border-amber-500/10 rounded-2xl p-6 shadow-xl space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/5 pb-4">
              <div>
                <h2 className="text-lg font-bold text-white font-serif flex items-center gap-2">
                  <Crown className="w-5 h-5 text-amber-400" />
                  Tarifs & Abonnements Family
                </h2>
                <p className="text-xs text-gray-400">Optez pour la tranquillité d'esprit ultime avec nos plans premium configurables</p>
              </div>
              
              {/* Billing Toggle Button */}
              <div className="flex p-0.5 bg-black/40 rounded-lg border border-white/10 max-w-fit">
                <button
                  onClick={() => setBillingCycle('monthly')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    billingCycle === 'monthly' ? 'bg-amber-500 text-stone-950 shadow-md' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Mensuel
                </button>
                <button
                  onClick={() => setBillingCycle('yearly')}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors flex items-center gap-1 ${
                    billingCycle === 'yearly' ? 'bg-amber-500 text-stone-950 shadow-md' : 'text-gray-400 hover:text-white'
                  }`}
                >
                  Annuel <span className="text-[9px] px-1 py-0.2 bg-emerald-500 text-white rounded">Remise</span>
                </button>
              </div>
            </div>

            {/* Wallet Balance Header widget */}
            <div className="p-4 rounded-2xl bg-black/40 border border-[#D4AF37]/30 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-amber-500/10 text-[#D4AF37] border border-amber-500/20">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] uppercase tracking-wider font-extrabold text-gray-400 block">Portefeuille AfriSOS</span>
                  <span className="text-xs text-stone-300">Achetez vos abonnements en un clic avec votre solde sécurisé</span>
                </div>
              </div>
              <div className="text-right flex flex-col sm:items-end">
                <span className="text-[10px] text-gray-400 block">Votre Solde Actuel</span>
                <span className="text-md font-mono font-black text-[#D4AF37]">{walletBalance.toLocaleString('fr-FR')} FCFA</span>
              </div>
            </div>

            {/* Note if not owner */}
            {!isOwner && (
              <div className="p-3.5 bg-blue-500/10 border border-blue-500/20 text-blue-400 rounded-xl text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Seul le propriétaire ou le fondateur ({circle.members.find(m => m.role === 'OWNER')?.name}) peut modifier l'abonnement du cercle familial.</span>
              </div>
            )}

            {/* Pricing Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {(Object.keys(FAMILY_PLANS) as Array<'FREE' | 'PLUS' | 'PRO' | 'MAX'>).map((planKey) => {
                const planInfo = FAMILY_PLANS[planKey];
                const isCurrent = circle.plan === planKey;
                const price = billingCycle === 'monthly' ? planInfo.priceMonthlyXof : planInfo.priceYearlyXof;
                const monthlyTotal = planInfo.priceMonthlyXof * 12;
                const yearlyTotal = planInfo.priceYearlyXof;
                const saving = monthlyTotal - yearlyTotal;
                const isSufficient = planKey === 'FREE' || walletBalance >= price;

                return (
                  <div
                    key={planKey}
                    id={`plan-card-${planKey.toLowerCase()}`}
                    className={`relative rounded-2xl p-5 border transition-all flex flex-col justify-between ${
                      isCurrent
                        ? 'bg-[#D4AF37]/5 border-[#D4AF37] shadow-[#D4AF37]/5 shadow-xl'
                        : planInfo.isRecommended
                        ? 'bg-[#18181C] border-[#D4AF37]/30 hover:border-[#D4AF37] hover:shadow-2xl'
                        : 'bg-[#18181C] border-white/10 hover:border-white/20'
                    }`}
                  >
                    {planInfo.isRecommended && (
                      <span className="absolute -top-3 right-4 px-3 py-0.5 rounded-full text-[10px] uppercase tracking-wider font-extrabold bg-[#D4AF37] text-stone-950 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> Recommandé
                      </span>
                    )}

                    <div className="space-y-4">
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="text-md font-bold text-white">{planInfo.name}</h3>
                          <p className="text-xs text-gray-400 italic mt-0.5">{planInfo.tagline}</p>
                        </div>
                        <span className={`text-[10px] px-2 py-0.5 rounded font-semibold ${planInfo.badgeColor || 'bg-white/10 text-gray-300'}`}>
                          {planInfo.badge?.replace('🆓 ', '').replace('⭐ ', '').replace('👑 ', '').replace('💎 ', '')}
                        </span>
                      </div>

                      {/* Pricing block */}
                      <div className="py-2 border-y border-white/5">
                        <div className="flex items-baseline space-x-1">
                          <span className="text-2xl font-black text-white">
                            {price.toLocaleString('fr-FR')} FCFA
                          </span>
                          <span className="text-xs text-gray-400">
                            / {billingCycle === 'monthly' ? 'mois' : 'an'}
                          </span>
                        </div>
                        {billingCycle === 'yearly' && saving > 0 && (
                          <div className="text-[11px] text-emerald-400 font-medium mt-1 flex items-center gap-1">
                            <Gift className="w-3.5 h-3.5" />
                            Économie annuelle de {saving.toLocaleString('fr-FR')} FCFA
                          </div>
                        )}
                      </div>

                      {/* Max members and key highlights */}
                      <div className="space-y-1">
                        <div className="flex items-center gap-1 text-xs text-white font-medium">
                          <Users className="w-3.5 h-3.5 text-amber-400" />
                          <span>Limite : {planInfo.maxMembers} membres maximum</span>
                        </div>
                      </div>

                      {/* Features list */}
                      <ul className="space-y-2 text-xs text-gray-300">
                        {planInfo.features.map((feature, idx) => (
                          <li key={idx} className="flex items-start gap-2">
                            <Check className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Insufficient balance warning */}
                    {!isCurrent && !isSufficient && isOwner && (
                      <div className="mt-3 p-2 bg-red-500/10 border border-red-500/20 text-red-400 rounded-xl text-[11px] flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>Solde insuffisant (Manque {(price - walletBalance).toLocaleString()} FCFA)</span>
                      </div>
                    )}

                    {/* Action buttons */}
                    <div className="mt-4 pt-4 border-t border-white/5">
                      {isCurrent ? (
                        <button
                          disabled
                          className="w-full py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold"
                        >
                          Abonnement Actuel
                        </button>
                      ) : (
                        <button
                          onClick={() => handleUpgrade(planKey)}
                          disabled={!isOwner || updatingPlan !== null || !isSufficient}
                          className={`w-full py-2.5 rounded-xl text-xs font-bold transition-all shadow-md ${
                            !isOwner
                              ? 'bg-white/5 text-gray-500 border border-white/10 cursor-not-allowed'
                              : !isSufficient
                              ? 'bg-red-500/10 text-red-400 border border-red-500/20 cursor-not-allowed'
                              : planInfo.isRecommended
                              ? 'bg-amber-500 hover:bg-amber-400 text-stone-950 font-extrabold'
                              : 'bg-white/10 hover:bg-white/20 text-white'
                          }`}
                        >
                          {updatingPlan === planKey
                            ? 'Mise à niveau...'
                            : !isSufficient
                            ? 'Solde insuffisant'
                            : planKey === 'FREE'
                            ? 'Revenir au plan gratuit'
                            : `Payer ${price.toLocaleString()} FCFA avec Wallet`}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <FamilySettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        circle={circle}
        currentUserId={userId}
        onInvite={inviteMember}
        onRemoveMember={removeMember}
        onUpdatePermissions={updatePermissions}
        onLeaveCircle={leaveCircle}
      />
    </div>
  );
};
