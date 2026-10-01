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
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DU BUSINESS & MONÉTISATION */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shadow-2xs shrink-0">
              <Crown className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                  PÔLE 4 · ÉCOSYSTÈME & BUSINESS
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  MONÉTISATION ACTIVE
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1">
                Business, Pass Family & Passerelles Pro
              </h1>
              <p className="text-xs text-[#57524D] dark:text-gray-400">
                Suivi des formules Family, abonnements chauffeurs et configuration souveraine des numéros marchands Mobile Money.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
            <span className="px-3 py-1.5 rounded-xl bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400">
              {familyMetrics.totalRevenues.toLocaleString('fr-FR')} FCFA Générés
            </span>
          </div>
        </div>

        {/* Ligne de séparation dorée fine */}
        <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
      </div>

      {/* Top Business Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-emerald-500/30 space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold tracking-wider text-[#57524D] dark:text-gray-400 font-mono">
            Abonnements Chauffeurs Pro
          </span>
          <span className="text-2xl font-black text-[#171513] dark:text-white font-mono block">
            1,420 actifs
          </span>
          <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono font-bold">
            5,000 FCFA / mois / chauffeur
          </span>
        </div>

        <div className="p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold tracking-wider text-[#57524D] dark:text-gray-400 font-mono">
            Partenaires Entreprises
          </span>
          <span className="text-2xl font-black text-[#8A6A12] dark:text-[#D4AF37] font-mono block">
            38 partenaires
          </span>
          <span className="text-[10px] text-[#57524D] dark:text-gray-400 font-mono">
            Assurances & Logistique
          </span>
        </div>

        <div className="p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-emerald-500/30 space-y-1 shadow-sm">
          <span className="text-[10px] uppercase font-bold tracking-wider text-[#57524D] dark:text-gray-400 font-mono">
            Volume Mensuel Chauffeurs
          </span>
          <span className="text-2xl font-black text-emerald-700 dark:text-emerald-400 font-mono block">
            7.1M FCFA
          </span>
          <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-mono">
            Devise officielle XOF
          </span>
        </div>
      </div>

      {/* SOVEREIGN FAMILY PLANS METRICS SECTION */}
      <div className="p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-amber-500/30 space-y-6 shadow-sm">
        <div className="border-b border-[#E5E0D5] dark:border-gray-800 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-[#171513] dark:text-white font-serif flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-500" />
              <span>Suivi Souverain des Abonnements Family</span>
            </h3>
            <p className="text-[11px] text-[#57524D] dark:text-gray-400">
              Statistiques d'utilisation réelles calculées dynamiquement à partir des cercles et transactions Family enregistrées.
            </p>
          </div>
          <span className="text-[10px] font-mono font-bold text-amber-700 dark:text-amber-400 bg-amber-500/15 px-3 py-1 rounded-full border border-amber-500/30">
            Monétisation Active
          </span>
        </div>

        {/* Dynamic Family Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3.5 bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 rounded-2xl space-y-1">
            <span className="text-[9px] font-mono text-[#57524D] dark:text-gray-400 uppercase">Revenus Family</span>
            <span className="text-md sm:text-lg font-black text-emerald-700 dark:text-emerald-400 font-mono block">
              {familyMetrics.totalRevenues.toLocaleString('fr-FR')} F
            </span>
            <span className="text-[8px] text-[#57524D] dark:text-gray-500">FCFA cumulés réels</span>
          </div>

          <div className="p-3.5 bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 rounded-2xl space-y-1">
            <span className="text-[9px] font-mono text-[#57524D] dark:text-gray-400 uppercase">Abonnements Actifs</span>
            <span className="text-md sm:text-lg font-black text-[#171513] dark:text-white font-mono block">
              {familyMetrics.activeSubscriptions}
            </span>
            <span className="text-[8px] text-[#57524D] dark:text-gray-500">Mises à niveau réelles</span>
          </div>

          <div className="p-3.5 bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 rounded-2xl space-y-1">
            <span className="text-[9px] font-mono text-[#57524D] dark:text-gray-400 uppercase">Taux de Conversion</span>
            <span className="text-md sm:text-lg font-black text-amber-700 dark:text-amber-400 font-mono block">
              {familyMetrics.conversionsRate.toFixed(1)}%
            </span>
            <span className="text-[8px] text-[#57524D] dark:text-gray-500">Gratuit vers Payant</span>
          </div>

          <div className="p-3.5 bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 rounded-2xl space-y-1">
            <span className="text-[9px] font-mono text-[#57524D] dark:text-gray-400 uppercase">Abonnements Expirés</span>
            <span className="text-md sm:text-lg font-black text-[#57524D] dark:text-gray-400 font-mono block">
              {familyMetrics.expiredSubscriptions}
            </span>
            <span className="text-[8px] text-[#57524D] dark:text-gray-500">Relances requises</span>
          </div>
        </div>

        {/* Plan Breakdown Progress Bars */}
        <div className="space-y-3.5">
          <h4 className="text-[10px] uppercase font-bold tracking-wider font-mono text-[#171513] dark:text-white">Répartition par Plan</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#57524D] dark:text-gray-400">🆓 Family Free (2 membres max)</span>
                <span className="text-[#171513] dark:text-white font-bold">{familyMetrics.freeCount} cercles</span>
              </div>
              <div className="w-full bg-[#FAF7F0] dark:bg-gray-900 h-2 rounded-full overflow-hidden border border-[#E5E0D5] dark:border-gray-800">
                <div 
                  className="bg-gray-500 h-full transition-all duration-500" 
                  style={{ width: `${familyMetrics.freeCount > 0 ? 100 : 0}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-amber-700 dark:text-amber-400">⭐ Family Plus (5 membres max)</span>
                <span className="text-[#171513] dark:text-white font-bold">{familyMetrics.plusCount} cercles</span>
              </div>
              <div className="w-full bg-[#FAF7F0] dark:bg-gray-900 h-2 rounded-full overflow-hidden border border-[#E5E0D5] dark:border-gray-800">
                <div 
                  className="bg-amber-400 h-full transition-all duration-500" 
                  style={{ width: `${familyMetrics.plusCount > 0 ? 100 : 0}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-purple-700 dark:text-purple-400">👑 Family Pro (10 membres max)</span>
                <span className="text-[#171513] dark:text-white font-bold">{familyMetrics.proCount} cercles</span>
              </div>
              <div className="w-full bg-[#FAF7F0] dark:bg-gray-900 h-2 rounded-full overflow-hidden border border-[#E5E0D5] dark:border-gray-800">
                <div 
                  className="bg-purple-500 h-full transition-all duration-500" 
                  style={{ width: `${familyMetrics.proCount > 0 ? 100 : 0}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-sky-700 dark:text-sky-400">💎 Family Max (15 membres max)</span>
                <span className="text-[#171513] dark:text-white font-bold">{familyMetrics.maxCount} cercles</span>
              </div>
              <div className="w-full bg-[#FAF7F0] dark:bg-gray-900 h-2 rounded-full overflow-hidden border border-[#E5E0D5] dark:border-gray-800">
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
      <div className="p-6 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/40 space-y-4 shadow-sm">
        <div className="border-b border-[#E5E0D5] dark:border-gray-800 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-black text-[#171513] dark:text-white font-serif flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
              <span>Passerelles de Paiement Mobile Money & Partenaires locaux</span>
            </h3>
            <p className="text-[11px] text-[#57524D] dark:text-gray-400">
              Gouvernance souveraine des réceptions : numéros de paiement et statuts applicables aux citoyens.
            </p>
          </div>
          <span className="text-[10px] font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37] bg-[#D4AF37]/15 px-3 py-1 rounded-full border border-[#D4AF37]/30 self-start sm:self-auto">
            Touchez pour configurer
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {methodsList.map((gw) => {
            const badge = getStatusBadge(gw.status);
            return (
              <div 
                key={gw.id} 
                onClick={() => handleOpenEdit(gw)}
                className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/60 transition-all cursor-pointer space-y-2.5 active:scale-[0.99] group shadow-sm flex flex-col justify-between"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-extrabold text-xs text-[#171513] dark:text-white group-hover:text-[#D4AF37] transition-colors">
                      {gw.name}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase shrink-0 ${badge.classes}`}>
                      {badge.label}
                    </span>
                  </div>
                  
                  <div className="space-y-1">
                    <span className="text-[9px] uppercase font-mono font-bold text-[#57524D] dark:text-gray-400 block">
                      Numéro de réception :
                    </span>
                    {gw.phoneNumber ? (
                      <span className="font-mono text-xs font-bold text-[#171513] dark:text-white block truncate">
                        {gw.phoneNumber}
                      </span>
                    ) : (
                      <span className="font-mono text-xs text-amber-700 dark:text-amber-400 italic block font-semibold">
                        Non configuré
                      </span>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between text-[10px] text-[#8A6A12] dark:text-[#D4AF37] font-bold">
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
            className="relative z-10 w-full max-w-lg mx-auto bg-white dark:bg-[#0E131F] border-t-2 border-[#D4AF37] rounded-t-3xl shadow-2xl max-h-[85vh] flex flex-col overflow-hidden animate-in slide-in-from-bottom duration-200 text-[#171513] dark:text-white"
          >
            {/* Touch drag handle bar */}
            <div className="py-2.5 flex justify-center shrink-0">
              <div className="w-12 h-1.5 bg-gray-300 dark:bg-gray-600 rounded-full" />
            </div>

            {/* Sheet Header */}
            <div className="px-5 pb-3 border-b border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37]">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-[#171513] dark:text-white font-serif">
                    {selectedMethod.name}
                  </h3>
                  <p className="text-[11px] text-[#57524D] dark:text-gray-400">
                    Configuration & gouvernance du moyen de paiement
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMethod(null)}
                className="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-[#57524D] dark:text-gray-400 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Independent Scrollable Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Success Notification */}
              {saveSuccessMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{saveSuccessMsg}</span>
                </div>
              )}

              {/* Section 1: Choix de l'état */}
              <div className="space-y-2">
                <label className="block text-[11px] font-mono uppercase font-black text-[#57524D] dark:text-gray-300 tracking-wider">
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
                          ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#171513] dark:text-white shadow-md ring-1 ring-[#D4AF37]'
                          : 'border-[#E5E0D5] dark:border-gray-800 bg-[#FAF7F0] dark:bg-black/40 text-[#57524D] dark:text-gray-300 hover:border-gray-400'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full">
                        <span className="font-mono font-black text-xs">{st.label}</span>
                        {editingStatus === st.status && <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" />}
                      </div>
                      <span className="text-[10px] text-[#57524D] dark:text-gray-400 mt-1">{st.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Section 2: Numéro de paiement officiel */}
              <div className="space-y-2">
                <label className="block text-[11px] font-mono uppercase font-black text-[#57524D] dark:text-gray-300 tracking-wider">
                  2. Numéro de paiement officiel
                </label>
                <input
                  type="text"
                  value={editingPhone}
                  onChange={(e) => setEditingPhone(e.target.value)}
                  placeholder="Ex: +225 07 00 00 00 00"
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-700 text-[#171513] dark:text-white font-mono focus:outline-none focus:border-[#D4AF37] text-sm"
                />
                <div className="text-[11px] text-[#57524D] dark:text-gray-400 leading-relaxed">
                  {editingPhone.trim() ? (
                    <span className="text-emerald-700 dark:text-emerald-400 font-bold block">
                      ✓ Numéro enregistré pour les citoyens : <span className="font-mono">{editingPhone.trim()}</span>
                    </span>
                  ) : (
                    <span className="text-amber-700 dark:text-amber-400 italic font-semibold block">
                      ℹ Aucun numéro configuré. L'application affichera « Non configuré » aux citoyens sans inventer de numéro fictif.
                    </span>
                  )}
                </div>
              </div>

              {/* Section 3: Traçabilité Fondateur */}
              <div className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/30 border border-[#E5E0D5] dark:border-gray-800 text-[10px] text-[#57524D] dark:text-gray-400 font-mono space-y-1">
                <div className="flex justify-between">
                  <span>Dernière modification :</span>
                  <span className="text-[#171513] dark:text-gray-200 font-bold">
                    {new Date(selectedMethod.updatedAt).toLocaleString('fr-FR')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Gouverné par :</span>
                  <span className="text-[#8A6A12] dark:text-[#D4AF37] font-bold">
                    {selectedMethod.updatedBy}
                  </span>
                </div>
              </div>
            </div>

            {/* Sheet Footer Actions */}
            <div className="p-4 border-t border-[#E5E0D5] dark:border-gray-800 bg-[#FAF7F0] dark:bg-[#0A0D14] flex flex-col sm:flex-row gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSave}
                disabled={isSaving}
                className="flex-1 min-h-[48px] rounded-xl bg-[#D4AF37] hover:bg-[#E6C75A] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer disabled:opacity-50"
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
                className="min-h-[44px] px-4 rounded-xl bg-gray-200 dark:bg-gray-800 text-[#171513] dark:text-gray-300 font-bold text-xs flex items-center justify-center cursor-pointer transition-all"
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
