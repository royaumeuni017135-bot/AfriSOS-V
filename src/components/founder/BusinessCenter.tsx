import React, { useState, useEffect } from 'react';
import { 
  Smartphone, 
  CheckCircle2, 
  Crown, 
  X, 
  Edit3, 
  ShieldCheck, 
  AlertTriangle, 
  Clock, 
  ArrowRight 
} from 'lucide-react';
import { FamilyService } from '../../services/FamilyService';
import { 
  getPaymentMethodsConfig, 
  savePaymentMethodConfig, 
  subscribePaymentMethods, 
  PaymentMethodConfig, 
  PaymentMethodStatus, 
  PaymentMethodId 
} from '../../services/businessService';

interface BusinessCenterProps {
  triggerQuickAction: (msg: string) => void;
}

export const BusinessCenter: React.FC<BusinessCenterProps> = ({ triggerQuickAction }) => {
  // Real family plans metrics calculated dynamically from user actions
  const familyMetrics = FamilyService.getFamilyMetrics();

  // Dynamic Payment Methods State loaded from single source of truth
  const [paymentMethods, setPaymentMethods] = useState<Record<PaymentMethodId, PaymentMethodConfig>>(getPaymentMethodsConfig());
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodConfig | null>(null);
  const [editingPhone, setEditingPhone] = useState<string>('');
  const [editingStatus, setEditingStatus] = useState<PaymentMethodStatus>('ACTIVE');
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribePaymentMethods((configs) => {
      setPaymentMethods(configs);
    });
    return () => unsub();
  }, []);

  const handleOpenEdit = (method: PaymentMethodConfig) => {
    setSelectedMethod(method);
    setEditingPhone(method.phoneNumber || '');
    setEditingStatus(method.status);
    setSaveSuccessMsg(null);
  };

  const handleSave = async () => {
    if (!selectedMethod) return;
    setIsSaving(true);
    try {
      await savePaymentMethodConfig(selectedMethod.id, {
        phoneNumber: editingPhone.trim(),
        status: editingStatus
      });
      triggerQuickAction(`Moyen ${selectedMethod.name} mis à jour : ${editingStatus}`);
      setSaveSuccessMsg('Modifications enregistrées avec succès');
      setTimeout(() => {
        setSelectedMethod(null);
        setSaveSuccessMsg(null);
      }, 500);
    } catch (err) {
      console.error('Error saving payment method configuration', err);
    } finally {
      setIsSaving(false);
    }
  };

  const methodsList: PaymentMethodConfig[] = [
    paymentMethods.wave,
    paymentMethods.orange_money,
    paymentMethods.mtn_momo,
    paymentMethods.moov_money
  ].filter(Boolean);

  const getStatusBadge = (status: PaymentMethodStatus) => {
    switch (status) {
      case 'ACTIVE':
        return {
          label: '● Actif',
          classes: 'bg-emerald-500/20 text-emerald-400 light:bg-emerald-100 light:text-emerald-800 border border-emerald-500/30'
        };
      case 'INACTIVE':
        return {
          label: '○ Inactif',
          classes: 'bg-red-500/20 text-red-400 light:bg-red-100 light:text-red-800 border border-red-500/30'
        };
      case 'MAINTENANCE':
        return {
          label: '⚠ Maintenance',
          classes: 'bg-amber-500/20 text-amber-400 light:bg-amber-100 light:text-amber-800 border border-amber-500/30'
        };
      case 'COMING_SOON':
        return {
          label: '⏳ Bientôt',
          classes: 'bg-sky-500/20 text-sky-400 light:bg-sky-100 light:text-sky-800 border border-sky-500/30'
        };
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Top Business Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-1 shadow">
          <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 light:text-[#57524D] font-mono">
            Abonnements Chauffeurs Pro
          </span>
          <span className="text-2xl font-black text-white light:text-[#171513] font-mono block">
            1,420 actifs
          </span>
          <span className="text-[10px] text-emerald-400 light:text-emerald-700 font-mono">
            5,000 FCFA / mois / chauffeur
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-1 shadow">
          <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 light:text-[#57524D] font-mono">
            Partenaires Entreprises
          </span>
          <span className="text-2xl font-black text-[#D4AF37] light:text-[#A98720] font-mono block">
            38 partenaires
          </span>
          <span className="text-[10px] text-gray-400 light:text-[#57524D] font-mono">
            Assurances & Logistique
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] space-y-1 shadow">
          <span className="text-[10px] uppercase font-bold tracking-wider text-gray-400 light:text-[#57524D] font-mono">
            Volume Mensuel Chauffeurs
          </span>
          <span className="text-2xl font-black text-emerald-400 light:text-emerald-700 font-mono block">
            7.1M FCFA
          </span>
          <span className="text-[10px] text-emerald-400 light:text-emerald-700 font-mono">
            Devise officielle XOF
          </span>
        </div>
      </div>

      {/* SOVEREIGN FAMILY PLANS METRICS SECTION */}
      <div className="p-5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-amber-500/20 light:border-amber-500/30 space-y-6 shadow-xl">
        <div className="border-b border-gray-800 light:border-[#E5E0D5] pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-white light:text-[#171513] font-serif flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-400 light:text-amber-600" />
              <span>Suivi Souverain des Abonnements Family</span>
            </h3>
            <p className="text-[11px] text-gray-400 light:text-[#57524D]">
              Statistiques d'utilisation réelles calculées dynamiquement à partir des cercles et transactions Family enregistrées.
            </p>
          </div>
          <span className="text-[10px] font-mono font-bold text-amber-400 light:text-amber-800 bg-amber-500/10 light:bg-amber-100 px-3 py-1 rounded-full border border-amber-500/30">
            Monétisation Active
          </span>
        </div>

        {/* Dynamic Family Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 bg-black/40 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] rounded-xl space-y-1">
            <span className="text-[9px] font-mono text-gray-400 light:text-[#57524D] uppercase">Revenus Family</span>
            <span className="text-md sm:text-lg font-black text-emerald-400 light:text-emerald-700 font-mono block">
              {familyMetrics.totalRevenues.toLocaleString('fr-FR')} F
            </span>
            <span className="text-[8px] text-gray-500 light:text-[#7A7269]">FCFA cumulés réels</span>
          </div>

          <div className="p-3 bg-black/40 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] rounded-xl space-y-1">
            <span className="text-[9px] font-mono text-gray-400 light:text-[#57524D] uppercase">Abonnements Actifs</span>
            <span className="text-md sm:text-lg font-black text-white light:text-[#171513] font-mono block">
              {familyMetrics.activeSubscriptions}
            </span>
            <span className="text-[8px] text-gray-500 light:text-[#7A7269]">Mises à niveau réelles</span>
          </div>

          <div className="p-3 bg-black/40 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] rounded-xl space-y-1">
            <span className="text-[9px] font-mono text-gray-400 light:text-[#57524D] uppercase">Taux de Conversion</span>
            <span className="text-md sm:text-lg font-black text-amber-400 light:text-amber-700 font-mono block">
              {familyMetrics.conversionsRate.toFixed(1)}%
            </span>
            <span className="text-[8px] text-gray-500 light:text-[#7A7269]">Gratuit vers Payant</span>
          </div>

          <div className="p-3 bg-black/40 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] rounded-xl space-y-1">
            <span className="text-[9px] font-mono text-gray-400 light:text-[#57524D] uppercase">Abonnements Expirés</span>
            <span className="text-md sm:text-lg font-black text-gray-400 light:text-[#57524D] font-mono block">
              {familyMetrics.expiredSubscriptions}
            </span>
            <span className="text-[8px] text-gray-500 light:text-[#7A7269]">Relances requises</span>
          </div>
        </div>

        {/* Plan Breakdown Progress Bars */}
        <div className="space-y-3.5">
          <h4 className="text-[10px] uppercase font-bold tracking-wider font-mono text-white light:text-[#171513]">Répartition par Plan</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-gray-400 light:text-[#57524D]">🆓 Family Free (2 membres max)</span>
                <span className="text-white light:text-[#171513] font-bold">{familyMetrics.freeCount} cercles</span>
              </div>
              <div className="w-full bg-gray-900 light:bg-gray-200 h-2 rounded-full overflow-hidden">
                <div 
                  className="bg-gray-500 h-full transition-all duration-500" 
                  style={{ width: `${familyMetrics.freeCount > 0 ? 100 : 0}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-amber-400 light:text-amber-700">⭐ Family Plus (5 membres max)</span>
                <span className="text-white light:text-[#171513] font-bold">{familyMetrics.plusCount} cercles</span>
              </div>
              <div className="w-full bg-gray-900 light:bg-gray-200 h-2 rounded-full overflow-hidden">
                <div 
                  className="bg-amber-400 h-full transition-all duration-500" 
                  style={{ width: `${familyMetrics.plusCount > 0 ? 100 : 0}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-purple-400 light:text-purple-700">👑 Family Pro (10 membres max)</span>
                <span className="text-white light:text-[#171513] font-bold">{familyMetrics.proCount} cercles</span>
              </div>
              <div className="w-full bg-gray-900 light:bg-gray-200 h-2 rounded-full overflow-hidden">
                <div 
                  className="bg-purple-500 h-full transition-all duration-500" 
                  style={{ width: `${familyMetrics.proCount > 0 ? 100 : 0}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-sky-400 light:text-sky-700">💎 Family Max (15 membres max)</span>
                <span className="text-white light:text-[#171513] font-bold">{familyMetrics.maxCount} cercles</span>
              </div>
              <div className="w-full bg-gray-900 light:bg-gray-200 h-2 rounded-full overflow-hidden">
                <div 
                  className="bg-sky-400 h-full transition-all duration-500" 
                  style={{ width: `${familyMetrics.maxCount > 0 ? 100 : 0}%` }}
                />
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* Local Mobile Money Gateway Readiness & Founder Configuration */}
      <div className="p-5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#D4AF37]/30 light:border-[#D4AF37]/40 space-y-4 shadow-xl">
        <div className="border-b border-gray-800 light:border-[#E5E0D5] pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-white light:text-[#171513] font-serif flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
              <span>Passerelles de Paiement Mobile Money & Partenaires locaux</span>
            </h3>
            <p className="text-[11px] text-gray-400 light:text-[#57524D]">
              Gouvernance souveraine des réceptions : numéros de paiement et statuts applicables aux citoyens.
            </p>
          </div>
          <span className="text-[10px] font-mono font-bold text-[#D4AF37] light:text-[#A98720] bg-[#D4AF37]/10 light:bg-amber-100 px-3 py-1 rounded-full border border-[#D4AF37]/30 self-start sm:self-auto">
            Touchez pour configurer
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {methodsList.map((gw) => {
            const badge = getStatusBadge(gw.status);
            return (
              <div 
                key={gw.id} 
                onClick={() => handleOpenEdit(gw)}
                className="p-4 rounded-2xl bg-black/40 light:bg-[#F7F4EC] border border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37]/60 light:hover:border-[#D4AF37] transition-all cursor-pointer space-y-2.5 active:scale-[0.99] group shadow-sm flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold text-xs text-white light:text-[#171513] group-hover:text-[#D4AF37] transition-colors">
                      {gw.name}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase shrink-0 ${badge.classes}`}>
                      {badge.label}
                    </span>
                  </div>
                  
                  <div className="space-y-1">
                    <span className="text-[9px] uppercase font-mono font-bold text-gray-400 light:text-[#7A7269] block">
                      Numéro de réception :
                    </span>
                    {gw.phoneNumber ? (
                      <span className="font-mono text-xs font-bold text-white light:text-[#171513] block truncate">
                        {gw.phoneNumber}
                      </span>
                    ) : (
                      <span className="font-mono text-xs text-amber-400 light:text-amber-700 italic block font-semibold">
                        Non configuré
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-gray-800/60 light:border-gray-300/60 flex items-center justify-between text-[10px] text-[#D4AF37] light:text-[#A98720] font-semibold">
                  <span>Modifier</span>
                  <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ANDROID-FIRST BOTTOM SHEET CONFIGURATION MODAL */}
      {selectedMethod && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end">
          {/* Backdrop */}
          <div 
            className="fixed inset-0 bg-black/70 light:bg-black/50 backdrop-blur-sm transition-opacity"
            onClick={() => {
              if (!isSaving) setSelectedMethod(null);
            }}
          />

          {/* Android Sheet Modal */}
          <div 
            className="relative z-10 w-full max-w-lg mx-auto bg-[#0E131F] light:bg-[#FFFFFF] border-t-2 border-[#D4AF37] rounded-t-3xl shadow-2xl max-h-[85vh] flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-200"
          >
            {/* Touch drag handle bar */}
            <div className="py-2.5 flex justify-center shrink-0">
              <div className="w-12 h-1.5 bg-gray-600 light:bg-gray-300 rounded-full" />
            </div>

            {/* Sheet Header */}
            <div className="px-5 pb-3 border-b border-gray-800 light:border-[#E5E0D5] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720]">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-white light:text-[#171513] font-serif">
                    {selectedMethod.name}
                  </h3>
                  <p className="text-[11px] text-gray-400 light:text-[#57524D]">
                    Configuration & gouvernance du moyen de paiement
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMethod(null)}
                className="p-2 rounded-full hover:bg-gray-800 light:hover:bg-gray-100 text-gray-400 light:text-gray-600 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Independent Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Success Notification */}
              {saveSuccessMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/20 light:bg-emerald-100 border border-emerald-500/40 text-emerald-300 light:text-emerald-800 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{saveSuccessMsg}</span>
                </div>
              )}

              {/* Section 1: Choix de l'état */}
              <div className="space-y-2">
                <label className="block text-[11px] font-mono uppercase font-black text-gray-300 light:text-[#57524D] tracking-wider">
                  1. État du moyen de paiement
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { status: 'ACTIVE', label: 'ACTIF', desc: 'Accessible et utilisable par les citoyens', color: 'emerald' },
                    { status: 'INACTIVE', label: 'INACTIF', desc: 'Désactivé pour tous les citoyens', color: 'red' },
                    { status: 'MAINTENANCE', label: 'MAINTENANCE', desc: 'Affiché en maintenance pour les citoyens', color: 'amber' },
                    { status: 'COMING_SOON', label: 'BIENTÔT DISPONIBLE', desc: 'Affiché comme bientôt disponible', color: 'sky' }
                  ].map((st) => (
                    <button
                      key={st.status}
                      type="button"
                      onClick={() => setEditingStatus(st.status as PaymentMethodStatus)}
                      className={`p-3 rounded-xl border text-left transition-all min-h-[44px] flex flex-col justify-between cursor-pointer ${
                        editingStatus === st.status
                          ? 'border-[#D4AF37] bg-[#D4AF37]/15 light:bg-[#D4AF37]/15 text-white light:text-[#171513] shadow-md ring-1 ring-[#D4AF37]'
                          : 'border-gray-800 light:border-gray-200 bg-black/40 light:bg-gray-50 text-gray-300 light:text-gray-700 hover:border-gray-700'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="font-mono font-black text-xs">{st.label}</span>
                        {editingStatus === st.status && <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />}
                      </div>
                      <span className="text-[10px] text-gray-400 light:text-gray-500 mt-1">{st.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Section 2: Numéro de paiement officiel */}
              <div className="space-y-2">
                <label className="block text-[11px] font-mono uppercase font-black text-gray-300 light:text-[#57524D] tracking-wider">
                  2. Numéro de paiement officiel
                </label>
                <input
                  type="text"
                  value={editingPhone}
                  onChange={(e) => setEditingPhone(e.target.value)}
                  placeholder="Ex: +225 07 00 00 00 00"
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-black/60 light:bg-gray-100 border border-gray-700 light:border-gray-300 text-white light:text-[#171513] font-mono focus:outline-none focus:border-[#D4AF37] text-sm"
                />
                <div className="text-[11px] text-gray-400 light:text-[#57524D] leading-relaxed">
                  {editingPhone.trim() ? (
                    <span className="text-emerald-400 light:text-emerald-700 font-bold block">
                      ✓ Numéro enregistré pour les citoyens : <span className="font-mono">{editingPhone.trim()}</span>
                    </span>
                  ) : (
                    <span className="text-amber-400 light:text-amber-700 italic font-semibold block">
                      ℹ Aucun numéro configuré. L'application affichera « Non configuré » aux citoyens sans inventer de numéro fictif.
                    </span>
                  )}
                </div>
              </div>

              {/* Section 3: Traçabilité Fondateur */}
              <div className="p-3 rounded-xl bg-black/30 light:bg-gray-50 border border-gray-800 light:border-gray-200 text-[10px] text-gray-400 light:text-gray-600 font-mono space-y-1">
                <div className="flex justify-between">
                  <span>Dernière modification :</span>
                  <span className="text-gray-300 light:text-gray-800 font-bold">
                    {new Date(selectedMethod.updatedAt).toLocaleString('fr-FR')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Gouverné par :</span>
                  <span className="text-[#D4AF37] light:text-[#A98720] font-bold">
                    {selectedMethod.updatedBy}
                  </span>
                </div>
              </div>
            </div>

            {/* Sheet Footer Actions */}
            <div className="p-4 border-t border-gray-800 light:border-[#E5E0D5] bg-[#0A0D14] light:bg-gray-50 flex flex-col sm:flex-row gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="flex-1 min-h-[48px] rounded-xl bg-[#D4AF37] hover:bg-[#E6C75A] text-black font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                    <span>Enregistrement en cours...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Enregistrer</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setSelectedMethod(null)}
                disabled={isSaving}
                className="min-h-[44px] px-4 rounded-xl bg-gray-800/60 light:bg-gray-200 hover:bg-gray-700 light:hover:bg-gray-300 text-gray-300 light:text-gray-800 font-bold text-xs flex items-center justify-center cursor-pointer transition-all"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
