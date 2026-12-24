import React, { useState, useEffect } from 'react';
import {
  ShieldCheck, Tag, Sparkles, Save, RefreshCw, Plus, Trash2, Lock, CheckCircle2,
  AlertTriangle, Wrench, Eye, EyeOff, MessageSquare, Users, Calendar, ChevronDown, ChevronUp
} from 'lucide-react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../../config/firebase';
import {
  SecurityPackConfig,
  SecuritySettingsConfig,
  DEFAULT_SECURITY_PACKS,
  DEFAULT_SECURITY_SETTINGS
} from '../../config/securityPacks';
import { useSupremeFounderClaim } from '../../config/founder';
import { useModuleRegistry, ModuleStatus } from '../../context/ModuleRegistryContext';

interface SecurityPacksManagerPanelProps {
  currentUserEmail?: string | null;
  onNotify?: (msg: string) => void;
}

export const SecurityPacksManagerPanel: React.FC<SecurityPacksManagerPanelProps> = ({
  onNotify
}) => {
  const isStrictFounder = useSupremeFounderClaim();

  const {
    getModuleStatus,
    setModuleStatus,
    isModuleCitizenVisible,
    setModuleCitizenVisibility
  } = useModuleRegistry();

  const securityPackStatus = getModuleStatus('security_pack') || 'COMING_SOON';
  const securityPackCitizenVisible = isModuleCitizenVisible('security_pack');

  const [packs, setPacks] = useState<SecurityPackConfig[]>(DEFAULT_SECURITY_PACKS);
  const [freeSettings, setFreeSettings] = useState<SecuritySettingsConfig>(DEFAULT_SECURITY_SETTINGS);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savingFreeSettings, setSavingFreeSettings] = useState(false);
  const [trialEnabled, setTrialEnabled] = useState(false);
  const [trialDays, setTrialDays] = useState(7);
  const [trialCampaignId, setTrialCampaignId] = useState('');
  const [savingTrial, setSavingTrial] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [showNewPackForm, setShowNewPackForm] = useState(false);
  const [expandedPackIds, setExpandedPackIds] = useState<Record<string, boolean>>({});

  const togglePackExpanded = (id: string) => {
    setExpandedPackIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const areAllPacksExpanded = packs.length > 0 && packs.every((p) => Boolean(expandedPackIds[p.id]));

  const toggleAllPacksExpanded = () => {
    if (areAllPacksExpanded) {
      setExpandedPackIds({});
    } else {
      const next: Record<string, boolean> = {};
      packs.forEach((p) => {
        next[p.id] = true;
      });
      setExpandedPackIds(next);
    }
  };

  const [newPack, setNewPack] = useState<SecurityPackConfig>({
    id: `sec_pack_${Date.now().toString().slice(-4)}`,
    label: 'Pack Sécurité Spécial',
    description: 'Jusqu\'à 6 SOS par jour avec SMS automatiques à 5 contacts de confiance.',
    priceXof: 1000,
    originalPriceXof: 1500,
    durationDays: 30,
    dailySosSmsLimit: 6,
    maxAutoContacts: 5,
    badge: '-33% Promo',
    popular: true,
    isSpecialOffer: true,
    specialOfferLabel: '🔥 Offre Spéciale',
    offerEndsAt: null,
    active: true,
    sortOrder: DEFAULT_SECURITY_PACKS.length + 1
  });

  useEffect(() => {
    if (!isStrictFounder) return;

    const loadFallbackFromApi = () => {
      fetch('/api/security-packs')
        .then((r) => r.json())
        .then((data) => {
          if (data?.packs?.length > 0) {
            setPacks(data.packs);
          }
          if (data?.settings) {
            setFreeSettings({
              freeDailySosSmsLimit: Number(data.settings.freeDailySosSmsLimit ?? DEFAULT_SECURITY_SETTINGS.freeDailySosSmsLimit),
              freeMaxAutoContacts: Number(data.settings.freeMaxAutoContacts ?? DEFAULT_SECURITY_SETTINGS.freeMaxAutoContacts),
              smsUnitPriceXof: Number(data.settings.smsUnitPriceXof) > 0 ? Number(data.settings.smsUnitPriceXof) : DEFAULT_SECURITY_SETTINGS.smsUnitPriceXof,
              updatedAt: data.settings.updatedAt,
              updatedBy: data.settings.updatedBy
            });
            setTrialEnabled(data.settings.trialEnabled === true);
            setTrialDays(Number(data.settings.trialDays) || 7);
            setTrialCampaignId(String(data.settings.trialCampaignId || ''));
          }
        })
        .catch(() => {});
    };

    if (!db || typeof collection !== 'function') {
      loadFallbackFromApi();
      return;
    }

    let unsubPacks: (() => void) | undefined;
    let unsubSettings: (() => void) | undefined;

    try {
      const packsRef = collection(db, 'securityPacks');
      unsubPacks = onSnapshot(
        packsRef,
        (snap) => {
          if (!snap.empty) {
            const items: SecurityPackConfig[] = [];
            snap.forEach((docSnap) => {
              items.push({ ...(docSnap.data() as SecurityPackConfig), id: docSnap.id });
            });
            items.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
            setPacks(items);
          } else {
            loadFallbackFromApi();
          }
        },
        (err) => {
          console.warn('[SecurityPacksManagerPanel] Snapshot packs warning:', err);
          loadFallbackFromApi();
        }
      );

      if (typeof doc === 'function') {
        const settingsRef = doc(db, 'securitySettings', 'main');
        unsubSettings = onSnapshot(
          settingsRef,
          (snap) => {
            if (snap.exists()) {
              const d = snap.data() as SecuritySettingsConfig;
              setFreeSettings({
                freeDailySosSmsLimit: Number(d.freeDailySosSmsLimit ?? DEFAULT_SECURITY_SETTINGS.freeDailySosSmsLimit),
                freeMaxAutoContacts: Number(d.freeMaxAutoContacts ?? DEFAULT_SECURITY_SETTINGS.freeMaxAutoContacts),
                smsUnitPriceXof: Number(d.smsUnitPriceXof) > 0 ? Number(d.smsUnitPriceXof) : DEFAULT_SECURITY_SETTINGS.smsUnitPriceXof,
                updatedAt: d.updatedAt,
                updatedBy: d.updatedBy
              });
              setTrialEnabled(d.trialEnabled === true);
              setTrialDays(Number(d.trialDays) || 7);
              setTrialCampaignId(String(d.trialCampaignId || ''));
            }
          },
          (err) => {
            console.warn('[SecurityPacksManagerPanel] Snapshot settings warning:', err);
          }
        );
      }
    } catch {
      loadFallbackFromApi();
    }

    return () => {
      if (unsubPacks) unsubPacks();
      if (unsubSettings) unsubSettings();
    };
  }, [isStrictFounder]);

  // Verrouillage strict : affichage uniquement si le custom claim supremeFounder === true (protégé par serveur et règles Firestore)
  if (!isStrictFounder) {
    return (
      <div className="p-5 rounded-3xl bg-amber-50/90 dark:bg-[#12100B] border-2 border-amber-400/60 dark:border-[#D4AF37]/40 text-gray-900 dark:text-white flex items-center gap-3.5 shadow-sm">
        <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-[#D4AF37] shrink-0">
          <Lock className="w-5 h-5" />
        </div>
        <div className="space-y-0.5 text-xs">
          <h4 className="font-serif font-black uppercase text-amber-900 dark:text-[#D4AF37]">
            Zone Souveraine Verrouillée — Claim SupremeFounder Requis
          </h4>
          <p className="text-[11px] text-gray-700 dark:text-gray-300">
            La gestion des Packs Sécurité, des quotas SOS/SMS et de l'offre gratuite est accessible exclusivement au Fondateur Suprême.
          </p>
        </div>
      </div>
    );
  }

  const updateLocalPack = (id: string, changes: Partial<SecurityPackConfig>) => {
    setPacks((prev) =>
      prev.map((p) => (p.id === id ? { ...p, ...changes } : p))
    );
  };

  const handleSavePack = async (pack: SecurityPackConfig) => {
    try {
      setSavingId(pack.id);
      setFeedback(null);
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/security-packs/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify(pack)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec de la mise à jour du pack.');
      }
      setFeedback({ type: 'success', message: data.message || `Pack Sécurité '${pack.label}' mis à jour !` });
      if (onNotify) onNotify(`Pack Sécurité '${pack.label}' enregistré.`);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur lors de la sauvegarde.' });
    } finally {
      setSavingId(null);
    }
  };

  const handleCreatePack = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingId('new');
      setFeedback(null);
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/security-packs/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify(newPack)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec de la création du pack.');
      }
      setFeedback({ type: 'success', message: data.message || 'Nouveau Pack Sécurité créé avec succès !' });
      setShowNewPackForm(false);
      setNewPack({
        id: `sec_pack_${Date.now().toString().slice(-4)}`,
        label: 'Pack Sécurité Spécial',
        description: 'Jusqu\'à 6 SOS par jour avec SMS automatiques à 5 contacts de confiance.',
        priceXof: 1000,
        originalPriceXof: 1500,
        durationDays: 30,
        dailySosSmsLimit: 6,
        maxAutoContacts: 5,
        badge: '-33% Promo',
        popular: true,
        isSpecialOffer: true,
        specialOfferLabel: '🔥 Offre Spéciale',
        offerEndsAt: null,
        active: true,
        sortOrder: packs.length + 1
      });
      if (onNotify) onNotify('Nouveau Pack Sécurité créé !');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur lors de la création.' });
    } finally {
      setSavingId(null);
    }
  };

  const handleDeletePack = async (packId: string, label: string) => {
    try {
      setSavingId(packId);
      setFeedback(null);
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/security-packs/delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify({ id: packId })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec de la suppression.');
      }
      setConfirmDeleteId(null);
      setFeedback({ type: 'success', message: `Pack '${label}' supprimé.` });
      if (onNotify) onNotify(`Pack Sécurité '${label}' supprimé.`);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur de suppression.' });
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveFreeSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingFreeSettings(true);
      setFeedback(null);
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/security-packs/settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify({
          freeDailySosSmsLimit: Number(freeSettings.freeDailySosSmsLimit),
          freeMaxAutoContacts: Number(freeSettings.freeMaxAutoContacts),
          smsUnitPriceXof: Number(freeSettings.smsUnitPriceXof || 15)
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Échec de la mise à jour de l\'offre gratuite.');
      }
      if (data.settings) {
        setFreeSettings(data.settings);
      }
      setFeedback({ type: 'success', message: data.message || 'Paramètres de l\'offre gratuite mis à jour !' });
      if (onNotify) onNotify('Paramètres de l\'offre gratuite Pack Sécurité mis à jour.');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Erreur lors de la sauvegarde.' });
    } finally {
      setSavingFreeSettings(false);
    }
  };

  const handleSaveTrial = async (newCampaign: boolean) => {
    if (newCampaign && !window.confirm("Lancer une nouvelle campagne ? Tous les utilisateurs, même ceux qui ont déjà fait l'essai, pourront le refaire une fois.")) {
      return;
    }
    try {
      setSavingTrial(true);
      setFeedback(null);
      const idToken = await auth?.currentUser?.getIdToken();
      const res = await fetch('/api/admin/security-packs/trial-settings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${idToken}`
        },
        body: JSON.stringify({ trialEnabled, trialDays: Number(trialDays), newCampaign })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Échec de l'enregistrement de l'essai gratuit.");
      }
      if (data.settings?.trialCampaignId) setTrialCampaignId(data.settings.trialCampaignId);
      setFeedback({ type: 'success', message: newCampaign ? 'Nouvelle campagne lancée : chacun peut refaire un essai.' : (data.message || 'Essai gratuit enregistré.') });
      if (onNotify) onNotify('Réglages de l\'essai gratuit mis à jour.');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || "Erreur lors de l'enregistrement de l'essai." });
    } finally {
      setSavingTrial(false);
    }
  };

  const freeMaxDailySms = (Number(freeSettings.freeDailySosSmsLimit) || 0) * (Number(freeSettings.freeMaxAutoContacts) || 0);
  const newPackMaxDailySms = (Number(newPack.dailySosSmsLimit) || 0) * (Number(newPack.maxAutoContacts) || 0);

  return (
    <div className="p-5 rounded-3xl bg-white dark:bg-[#0D1017] border-2 border-amber-400/70 dark:border-[#D4AF37]/50 space-y-5 shadow-md text-gray-900 dark:text-white">
      {/* EN-TÊTE SOUVERAIN */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-gray-200 dark:border-gray-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-black uppercase bg-amber-500/20 text-amber-800 dark:text-[#D4AF37] border border-amber-500/40 flex items-center gap-1">
              <Lock className="w-3 h-3" /> Exclusif Fondateur Suprême
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              Synchronisation Firestore Temps Réel
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-serif font-black uppercase tracking-wide text-gray-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-[#D4AF37]" />
            Gestion des Packs Sécurité & Quotas SOS / SMS Automatiques
          </h3>
          <p className="text-xs text-gray-600 dark:text-gray-400">
            Configurez l'offre gratuite par défaut, les tarifs en XOF (avec prix barrés), la durée et les limites quotidiennes de SMS SOS automatiques.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => setShowNewPackForm((v) => !v)}
            className="px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:brightness-105 text-black font-black text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{showNewPackForm ? 'Fermer Formulaire' : 'Nouveau Pack Sécurité'}</span>
          </button>
        </div>
      </div>

      {/* CONTRÔLE DU MODULE SECURITY_PACK ET CARTE OFFRE GRATUITE */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Interrupteur du statut du module security_pack */}
        <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-[#141822] border border-amber-300/60 dark:border-gray-800 space-y-3 text-xs flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-mono font-extrabold text-[11px] text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-amber-600 dark:text-[#D4AF37]" />
                Statut Module Pack Sécurité (`security_pack`) :
              </span>
              <button
                type="button"
                onClick={async () => {
                  await setModuleCitizenVisibility('security_pack', !securityPackCitizenVisible);
                }}
                className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-bold flex items-center gap-1 border cursor-pointer ${
                  securityPackCitizenVisible
                    ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30'
                    : 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border-rose-500/30'
                }`}
              >
                {securityPackCitizenVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                {securityPackCitizenVisible ? 'Visible Citoyens' : 'Masqué Citoyens'}
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { status: 'ACTIVE' as ModuleStatus, label: '🟢 Disponible' },
                { status: 'MAINTENANCE' as ModuleStatus, label: '🔧 Maintenance' },
                { status: 'COMING_SOON' as ModuleStatus, label: '🚀 Bientôt' },
                { status: 'HIDDEN' as ModuleStatus, label: '👁️ Masqué' }
              ].map((st) => (
                <button
                  key={st.status}
                  type="button"
                  onClick={async () => {
                    await setModuleStatus('security_pack', st.status);
                    setFeedback({ type: 'success', message: `Statut du module Pack Sécurité mis à jour : ${st.label}` });
                  }}
                  className={`px-2.5 py-1 rounded-xl text-[10.5px] font-extrabold transition-all cursor-pointer ${
                    securityPackStatus === st.status
                      ? 'bg-amber-500 dark:bg-[#D4AF37] text-black font-black shadow-xs'
                      : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 hover:bg-amber-100/60 dark:hover:bg-gray-800 border border-gray-300 dark:border-gray-700'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-[10.5px] text-gray-600 dark:text-gray-400">
            En statut <strong>🚀 Bientôt</strong> (`COMING_SOON`), la carte est visible en aperçu mais l'achat est bloqué pour les citoyens (déverrouillé pour le Fondateur Suprême).
          </p>
        </div>

        {/* Carte Offre Gratuite (securitySettings/main) */}
        <form
          onSubmit={handleSaveFreeSettings}
          className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-[#141822] border border-amber-300/60 dark:border-gray-800 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-serif font-black uppercase text-xs text-gray-900 dark:text-white flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Offre Gratuite Citoyenne (`securitySettings/main`)
            </span>
            <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-800 dark:text-[#D4AF37] border border-amber-500/30 font-mono font-bold text-[10px]">
              SMS max/jour/utilisateur = {freeMaxDailySms} ({freeSettings.freeDailySosSmsLimit} × {freeSettings.freeMaxAutoContacts})
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
            <div>
              <label className="block text-[9.5px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                SOS av. SMS / jour (0-50)
              </label>
              <input
                type="number"
                min={0}
                max={50}
                required
                value={freeSettings.freeDailySosSmsLimit}
                onChange={(e) =>
                  setFreeSettings({
                    ...freeSettings,
                    freeDailySosSmsLimit: Number(e.target.value)
                  })
                }
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono font-black text-xs"
              />
            </div>

            <div>
              <label className="block text-[9.5px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Contacts auto max (0-5)
              </label>
              <input
                type="number"
                min={0}
                max={5}
                required
                value={freeSettings.freeMaxAutoContacts}
                onChange={(e) =>
                  setFreeSettings({
                    ...freeSettings,
                    freeMaxAutoContacts: Number(e.target.value)
                  })
                }
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono font-black text-xs"
              />
            </div>

            <div>
              <label className="block text-[9.5px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Prix de vente d'un SMS (F)
              </label>
              <input
                type="number"
                min={5}
                max={200}
                required
                value={freeSettings.smsUnitPriceXof ?? 15}
                onChange={(e) =>
                  setFreeSettings({
                    ...freeSettings,
                    smsUnitPriceXof: Number(e.target.value)
                  })
                }
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono font-black text-xs"
              />
              <span className="block text-[9px] text-gray-500 dark:text-gray-400 mt-0.5">Si tu le changes, les totaux de SMS des packs sont recalculés.</span>
            </div>

            <button
              type="submit"
              disabled={savingFreeSettings}
              className="py-2 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:brightness-105 text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            >
              {savingFreeSettings ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Enregistrer</span>
            </button>
          </div>
        </form>

        {/* Carte Essai gratuit (securitySettings/main : trialEnabled, trialDays, trialCampaignId) */}
        <div className="p-4 rounded-2xl bg-emerald-500/5 border border-emerald-500/30 space-y-3 text-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-serif font-black uppercase text-xs text-gray-900 dark:text-white">
              🎁 Essai gratuit du Pack Sécurité
            </span>
            <span className={`px-2 py-0.5 rounded-lg border font-mono font-bold text-[10px] ${trialEnabled ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' : 'bg-gray-500/10 text-gray-600 dark:text-gray-400 border-gray-500/30'}`}>
              {trialEnabled ? 'ACTIF' : 'DÉSACTIVÉ'}
            </span>
          </div>
          <p className="text-[10.5px] text-gray-600 dark:text-gray-400">
            Chaque utilisateur ne peut le faire qu'une seule fois. Il s'arrête tout seul à la fin du délai (6 SOS/jour, 5 contacts, comme un pack). Seul « Nouvelle campagne » permet à tout le monde de le refaire.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
            <label className="flex items-center gap-2 min-h-[40px] font-bold text-gray-800 dark:text-gray-200 cursor-pointer">
              <input type="checkbox" checked={trialEnabled} onChange={(e) => setTrialEnabled(e.target.checked)} className="w-4 h-4" />
              Essai ouvert aux utilisateurs
            </label>
            <div>
              <label className="block text-[9.5px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">Durée en jours (1-30)</label>
              <input
                type="number"
                min={1}
                max={30}
                value={trialDays}
                onChange={(e) => setTrialDays(Number(e.target.value))}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono font-black text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => handleSaveTrial(false)}
              disabled={savingTrial}
              className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {savingTrial ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>Enregistrer l'essai</span>
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-emerald-500/20">
            <span className="text-[10px] font-mono text-gray-500 dark:text-gray-400">Campagne : {trialCampaignId || 'aucune pour l\'instant'}</span>
            <button
              type="button"
              onClick={() => handleSaveTrial(true)}
              disabled={savingTrial}
              className="text-[11px] font-bold text-amber-700 dark:text-[#D4AF37] underline cursor-pointer min-h-[32px] disabled:opacity-50"
            >
              Nouvelle campagne (réactiver l'essai pour tous)
            </button>
          </div>
        </div>
      </div>

      {/* BANNIÈRE FEEDBACK */}
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-bold flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30'
              : 'bg-rose-500/15 text-rose-800 dark:text-rose-300 border border-rose-500/30'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline opacity-75 hover:opacity-100 cursor-pointer"
          >
            Fermer
          </button>
        </div>
      )}

      {/* FORMULAIRE CRÉATION NOUVEAU PACK SÉCURITÉ */}
      {showNewPackForm && (
        <form
          onSubmit={handleCreatePack}
          className="p-4 rounded-2xl bg-amber-50/80 dark:bg-[#16130C] border-2 border-amber-400 dark:border-[#D4AF37]/60 space-y-3 text-xs"
        >
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h4 className="font-serif font-black uppercase text-amber-900 dark:text-[#D4AF37] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4" /> Créer un Nouveau Pack Sécurité
            </h4>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-900 dark:text-[#D4AF37] font-mono font-bold text-[10px]">
                SMS maximum par jour et par utilisateur = {newPackMaxDailySms} ({newPack.dailySosSmsLimit} × {newPack.maxAutoContacts})
              </span>
              <span className="text-[10px] font-mono text-gray-600 dark:text-gray-400">ID: {newPack.id}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Identifiant du Pack (id) *
              </label>
              <input
                type="text"
                required
                value={newPack.id}
                onChange={(e) => setNewPack({ ...newPack, id: e.target.value.trim() })}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono font-bold text-xs"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Nom du Pack (label) *
              </label>
              <input
                type="text"
                required
                value={newPack.label}
                onChange={(e) => setNewPack({ ...newPack, label: e.target.value })}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-bold text-xs"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold text-rose-700 dark:text-rose-400 mb-1">
                Ancien Prix Barré (XOF)
              </label>
              <input
                type="number"
                min={0}
                placeholder="Ex: 3000 (vide = pas barré)"
                value={newPack.originalPriceXof ?? ''}
                onChange={(e) =>
                  setNewPack({
                    ...newPack,
                    originalPriceXof: e.target.value === '' ? null : Number(e.target.value)
                  })
                }
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-rose-300 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 font-mono font-bold text-xs line-through"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold text-emerald-700 dark:text-emerald-400 mb-1">
                Prix à Payer (XOF) *
              </label>
              <input
                type="number"
                required
                min={1}
                value={newPack.priceXof}
                onChange={(e) => setNewPack({ ...newPack, priceXof: Number(e.target.value) })}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-emerald-400 dark:border-emerald-500/50 text-emerald-700 dark:text-emerald-300 font-mono font-black text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Durée en jours (1-3650) *
              </label>
              <input
                type="number"
                required
                min={1}
                max={3650}
                value={newPack.durationDays}
                onChange={(e) => setNewPack({ ...newPack, durationDays: Number(e.target.value) })}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-amber-700 dark:text-[#D4AF37] font-mono font-black text-xs"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Limite SOS SMS / jour (1-50) *
              </label>
              <input
                type="number"
                required
                min={1}
                max={50}
                value={newPack.dailySosSmsLimit}
                onChange={(e) => setNewPack({ ...newPack, dailySosSmsLimit: Number(e.target.value) })}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-amber-700 dark:text-[#D4AF37] font-mono font-black text-xs"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Contacts auto max (1-5) *
              </label>
              <input
                type="number"
                required
                min={1}
                max={5}
                value={newPack.maxAutoContacts}
                onChange={(e) => setNewPack({ ...newPack, maxAutoContacts: Number(e.target.value) })}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-amber-700 dark:text-[#D4AF37] font-mono font-black text-xs"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Total de SMS inclus (0 = sans plafond)
              </label>
              <input
                type="number"
                min={0}
                max={100000}
                value={newPack.totalSmsCap ?? 0}
                onChange={(e) => setNewPack({ ...newPack, totalSmsCap: Number(e.target.value) })}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-amber-700 dark:text-[#D4AF37] font-mono font-black text-xs"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Ordre d'affichage (sortOrder)
              </label>
              <input
                type="number"
                value={newPack.sortOrder}
                onChange={(e) => setNewPack({ ...newPack, sortOrder: Number(e.target.value) })}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-mono text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
              Description citoyenne
            </label>
            <input
              type="text"
              value={newPack.description || ''}
              onChange={(e) => setNewPack({ ...newPack, description: e.target.value })}
              className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Titre Offre Spéciale (Ruban Rouge)
              </label>
              <input
                type="text"
                placeholder="Ex: 🔥 Offre Spéciale"
                value={newPack.specialOfferLabel || ''}
                onChange={(e) => setNewPack({ ...newPack, specialOfferLabel: e.target.value || null })}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Fin de l'offre (offerEndsAt)
              </label>
              <input
                type="datetime-local"
                value={newPack.offerEndsAt ? newPack.offerEndsAt.slice(0, 16) : ''}
                onChange={(e) =>
                  setNewPack({
                    ...newPack,
                    offerEndsAt: e.target.value ? new Date(e.target.value).toISOString() : null
                  })
                }
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-[10px] font-mono font-bold text-gray-700 dark:text-gray-300 mb-1">
                Badge Secondaire
              </label>
              <input
                type="text"
                placeholder="Ex: -17%"
                value={newPack.badge || ''}
                onChange={(e) => setNewPack({ ...newPack, badge: e.target.value || null })}
                className="w-full p-2 rounded-xl bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs"
              />
            </div>

            <div className="flex items-end gap-2">
              <button
                type="submit"
                disabled={savingId === 'new'}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-black font-black text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>Créer et Publier le Pack</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* BARRE PLIER / DÉPLIER LES PACKS SÉCURITÉ */}
      <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
        <span className="text-[11px] font-mono font-bold text-gray-600 dark:text-gray-400">
          {packs.length} packs configurés • Cliquez sur « Déplier » sur un pack pour modifier tous ses paramètres
        </span>
        <button
          type="button"
          onClick={toggleAllPacksExpanded}
          className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-[#D4AF37] border border-amber-500/30 font-mono font-black text-[11px] flex items-center gap-1.5 transition-all cursor-pointer"
        >
          {areAllPacksExpanded ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Tout plier</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Tout déplier</span>
            </>
          )}
        </button>
      </div>

      {/* LISTE DES PACKS SÉCURITÉ */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {packs.map((pack) => {
          const isNotExpired = !pack.offerEndsAt || new Date(pack.offerEndsAt).getTime() > Date.now();
          const hasCrossedPrice = Boolean(isNotExpired && pack.originalPriceXof && pack.originalPriceXof > pack.priceXof);
          const discountPct =
            hasCrossedPrice && pack.originalPriceXof
              ? Math.round((1 - pack.priceXof / pack.originalPriceXof) * 100)
              : null;
          const maxDailySms = (Number(pack.dailySosSmsLimit) || 0) * (Number(pack.maxAutoContacts) || 0);
          const maxTotalSms = maxDailySms * (Number(pack.durationDays) || 0);
          const theoreticalPricePerSms =
            maxTotalSms > 0
              ? Number(((Number(pack.priceXof) || 0) / maxTotalSms).toFixed(2))
              : 0;
          const isExpanded = Boolean(expandedPackIds[pack.id]);

          return (
            <div
              key={pack.id}
              className={`p-4 rounded-2xl border-2 transition-all space-y-3 ${
                pack.active === false
                  ? 'bg-gray-100/70 dark:bg-gray-900/40 border-gray-300 dark:border-gray-800 opacity-75'
                  : pack.isSpecialOffer || hasCrossedPrice
                    ? 'bg-[#FAF7F0] dark:bg-[#14120B] border-amber-400 dark:border-[#D4AF37]/60 shadow-sm'
                    : 'bg-gray-50 dark:bg-[#121620] border-gray-200 dark:border-gray-800'
              }`}
            >
              {/* APERÇU ESSENTIEL DU PACK + BOUTON PLIER / DÉPLIER */}
              <div className="p-3 rounded-xl bg-white dark:bg-[#181818] border border-amber-300/70 dark:border-[#D4AF37]/30 flex items-center justify-between gap-2 shadow-2xs">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-[#D4AF37] font-bold">
                      Aperçu Citoyen
                    </span>
                    <span className={`text-[8.5px] font-mono font-black uppercase px-1.5 py-0.5 rounded ${
                      pack.active === false
                        ? 'bg-gray-500/20 text-gray-500 dark:text-gray-400'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                    }`}>
                      {pack.active === false ? 'Masqué' : 'Actif'}
                    </span>
                    {(pack.isSpecialOffer || hasCrossedPrice) && (
                      <span className="px-2 py-0.5 rounded-full text-[8.5px] font-mono font-black uppercase bg-rose-600 text-white flex items-center gap-0.5">
                        <Tag className="w-2.5 h-2.5" />
                        {pack.specialOfferLabel || (discountPct ? `-${discountPct}%` : 'Offre Spéciale')}
                      </span>
                    )}
                    {pack.badge && (
                      <span className="px-2 py-0.5 rounded-full text-[8.5px] font-mono font-black uppercase bg-amber-500 text-black">
                        {pack.badge}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-[#D4AF37] self-center" />
                    <span className="text-sm font-serif font-black text-gray-900 dark:text-white">
                      {pack.label}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-gray-500 dark:text-gray-400">
                      • {pack.durationDays} jours
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap text-[10px] font-mono text-gray-600 dark:text-gray-300">
                    <span className="flex items-center gap-1">
                      <MessageSquare className="w-3 h-3 text-amber-600 dark:text-[#D4AF37]" />
                      {pack.dailySosSmsLimit} SOS/j
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="w-3 h-3 text-amber-600 dark:text-[#D4AF37]" />
                      {pack.maxAutoContacts} contacts
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-[#D4AF37] font-bold">
                      SMS maximum par jour et par utilisateur = {maxDailySms} ({pack.dailySosSmsLimit} × {pack.maxAutoContacts})
                    </span>
                  </div>
                  <div className="pt-1 space-y-0.5 text-[10px] font-mono text-gray-700 dark:text-gray-300">
                    <div>
                      Maximum théorique sur la durée : {maxTotalSms} SMS
                    </div>
                    <div>
                      Prix par SMS théorique : {theoreticalPricePerSms} FCFA
                    </div>
                    <div className="text-[9.5px] font-sans italic text-gray-500 dark:text-gray-400">
                      Si tous les SMS étaient envoyés. Compare avec le coût réel d'un SMS chez ton fournisseur.
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 flex flex-col items-end gap-1.5">
                  <div>
                    {hasCrossedPrice && pack.originalPriceXof && (
                      <div className="flex items-center justify-end gap-1">
                        <span className="text-[11px] font-mono font-bold line-through text-rose-500 dark:text-rose-400">
                          {pack.originalPriceXof.toLocaleString('fr-FR')} XOF
                        </span>
                        {discountPct && discountPct > 0 && (
                          <span className="text-[9px] font-mono font-black px-1 rounded bg-rose-500/15 text-rose-700 dark:text-rose-300">
                            -{discountPct}%
                          </span>
                        )}
                      </div>
                    )}
                    <span className="text-sm font-mono font-black text-amber-600 dark:text-[#D4AF37] block">
                      {pack.priceXof.toLocaleString('fr-FR')} XOF
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => togglePackExpanded(pack.id)}
                    className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-[#D4AF37] border border-amber-500/30 text-[10px] font-mono font-black flex items-center gap-1 transition-all cursor-pointer"
                  >
                    {isExpanded ? (
                      <>
                        <ChevronUp className="w-3 h-3" />
                        <span>Plier</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3 h-3" />
                        <span>Déplier</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* CHAMPS D'ÉDITION DU PACK (VISIBLES QUAND DÉPLIÉ) */}
              {isExpanded && (
              <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="col-span-2">
                  <label className="block text-[9px] font-mono font-bold text-gray-600 dark:text-gray-400 mb-0.5">
                    Nom du Pack (label)
                  </label>
                  <input
                    type="text"
                    value={pack.label}
                    onChange={(e) => updateLocalPack(pack.id, { label: e.target.value })}
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white font-bold text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-mono font-bold text-gray-600 dark:text-gray-400 mb-0.5">
                    Durée (jours)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    value={pack.durationDays}
                    onChange={(e) => updateLocalPack(pack.id, { durationDays: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-amber-700 dark:text-[#D4AF37] font-mono font-black text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-mono font-bold text-gray-600 dark:text-gray-400 mb-0.5">
                    Ordre (sortOrder)
                  </label>
                  <input
                    type="number"
                    value={pack.sortOrder ?? 0}
                    onChange={(e) => updateLocalPack(pack.id, { sortOrder: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300 font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div>
                  <label className="block text-[9px] font-mono font-bold text-amber-700 dark:text-[#D4AF37] mb-0.5">
                    SOS SMS / jour (1-50)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={pack.dailySosSmsLimit}
                    onChange={(e) => updateLocalPack(pack.id, { dailySosSmsLimit: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-amber-700 dark:text-[#D4AF37] font-mono font-black text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-mono font-bold text-amber-700 dark:text-[#D4AF37] mb-0.5">
                    Contacts max (1-5)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={pack.maxAutoContacts}
                    onChange={(e) => updateLocalPack(pack.id, { maxAutoContacts: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-amber-700 dark:text-[#D4AF37] font-mono font-black text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-mono font-bold text-amber-700 dark:text-[#D4AF37] mb-0.5">
                    Total SMS inclus (0 = sans plafond)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={pack.totalSmsCap ?? 0}
                    onChange={(e) => updateLocalPack(pack.id, { totalSmsCap: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-amber-700 dark:text-[#D4AF37] font-mono font-black text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-mono font-bold text-rose-600 dark:text-rose-400 mb-0.5">
                    Montant Barré (XOF)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="Aucun"
                    value={pack.originalPriceXof ?? ''}
                    onChange={(e) => {
                      const val = e.target.value === '' ? null : Number(e.target.value);
                      updateLocalPack(pack.id, {
                        originalPriceXof: val,
                        isSpecialOffer: Boolean(val && val > pack.priceXof) || pack.isSpecialOffer
                      });
                    }}
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-rose-300 dark:border-rose-500/40 text-rose-600 dark:text-rose-400 font-mono font-bold text-xs line-through"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-mono font-bold text-emerald-700 dark:text-emerald-400 mb-0.5">
                    Nouveau Prix (XOF)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={pack.priceXof}
                    onChange={(e) => updateLocalPack(pack.id, { priceXof: Number(e.target.value) })}
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-emerald-400 dark:border-emerald-500/50 text-emerald-700 dark:text-emerald-300 font-mono font-black text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[9px] font-mono font-bold text-gray-600 dark:text-gray-400 mb-0.5">
                  Description
                </label>
                <input
                  type="text"
                  value={pack.description ?? ''}
                  onChange={(e) => updateLocalPack(pack.id, { description: e.target.value })}
                  className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div>
                  <label className="block text-[9px] font-mono font-bold text-gray-600 dark:text-gray-400 mb-0.5">
                    Badge (ex: -17%)
                  </label>
                  <input
                    type="text"
                    placeholder="Aucun"
                    value={pack.badge ?? ''}
                    onChange={(e) => updateLocalPack(pack.id, { badge: e.target.value || null })}
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-mono font-bold text-gray-600 dark:text-gray-400 mb-0.5">
                    Ruban Offre Spéciale
                  </label>
                  <input
                    type="text"
                    placeholder="🔥 Offre Spéciale"
                    value={pack.specialOfferLabel ?? ''}
                    onChange={(e) =>
                      updateLocalPack(pack.id, { specialOfferLabel: e.target.value || null })
                    }
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-mono font-bold text-gray-600 dark:text-gray-400 mb-0.5">
                    Fin Offre (offerEndsAt)
                  </label>
                  <input
                    type="datetime-local"
                    value={pack.offerEndsAt ? pack.offerEndsAt.slice(0, 16) : ''}
                    onChange={(e) =>
                      updateLocalPack(pack.id, {
                        offerEndsAt: e.target.value ? new Date(e.target.value).toISOString() : null
                      })
                    }
                    className="w-full p-2 rounded-lg bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 text-gray-900 dark:text-white text-xs font-mono"
                  />
                </div>
              </div>

              {/* OPTIONS & BOUTONS D'ACTION */}
              <div className="pt-2 border-t border-gray-200 dark:border-gray-800 flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-3 flex-wrap text-[11px] font-bold">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(pack.isSpecialOffer)}
                      onChange={(e) => updateLocalPack(pack.id, { isSpecialOffer: e.target.checked })}
                      className="rounded accent-rose-600"
                    />
                    <span className="text-rose-600 dark:text-rose-400">🔥 Offre Spéciale</span>
                  </label>

                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(pack.popular)}
                      onChange={(e) => updateLocalPack(pack.id, { popular: e.target.checked })}
                      className="rounded accent-amber-500"
                    />
                    <span className="text-amber-700 dark:text-[#D4AF37]">⭐ Populaire</span>
                  </label>

                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pack.active !== false}
                      onChange={(e) => updateLocalPack(pack.id, { active: e.target.checked })}
                      className="rounded accent-emerald-600"
                    />
                    <span className="text-emerald-700 dark:text-emerald-400">Actif</span>
                  </label>
                </div>

                <div className="flex items-center gap-1.5">
                  {confirmDeleteId === pack.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeletePack(pack.id, pack.label)}
                        disabled={savingId === pack.id}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-[10px] cursor-pointer"
                      >
                        Confirmer
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 rounded-xl bg-gray-200 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-bold text-[10px] cursor-pointer"
                      >
                        Annuler
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(pack.id)}
                      disabled={savingId === pack.id}
                      className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/30 transition-colors cursor-pointer"
                      title="Supprimer ce pack"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleSavePack(pack)}
                    disabled={savingId === pack.id}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-[#D4AF37] hover:brightness-105 text-black font-black text-xs flex items-center gap-1.5 shadow-xs active:scale-95 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {savingId === pack.id ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>Enregistrer</span>
                  </button>
                </div>
              </div>
              </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
