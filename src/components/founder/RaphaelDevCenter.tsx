import { RaphaelProposalsPanel } from './RaphaelProposalsPanel';
import React, { useState, useEffect, useMemo } from 'react';
import { 
  Sparkles, 
  Plus, 
  Search, 
  ShieldAlert, 
  CheckCircle2, 
  AlertTriangle, 
  Clock, 
  Sliders, 
  Edit3, 
  Trash2, 
  RefreshCw, 
  Lock, 
  Zap, 
  Info, 
  Layers, 
  X, 
  Check, 
  Eye, 
  EyeOff, 
  Compass, 
  Radio, 
  Users, 
  Brain, 
  Mic, 
  ArrowRight,
  Shield,
  HelpCircle,
  FileText,
  BookOpen,
  ShoppingBag,
  DollarSign,
  Handshake
} from 'lucide-react';
import { RaphaelSkillNode, RaphaelEvolutionStage, PHYSICAL_SAFETY_SKILL_IDS } from '../../types/raphaelProgress';
import { RaphaelProgressService } from '../../services/RaphaelProgressService';
import { auth } from '../../config/firebase';
import { ReferenceDataManager } from './ReferenceDataManager';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';

const BRANCHES = [
  { id: 'mobility', label: 'Mobilité & Itinéraires', color: 'text-amber-600 dark:text-amber-400', bg: 'bg-amber-500/10 border-amber-500/30' },
  { id: 'safety', label: 'Protection & Secours', color: 'text-rose-600 dark:text-rose-400', bg: 'bg-rose-500/10 border-rose-500/30' },
  { id: 'community', label: 'Communauté & Sentinelles', color: 'text-emerald-600 dark:text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30' },
  { id: 'voice', label: 'Voix & Dialogue', color: 'text-purple-600 dark:text-purple-400', bg: 'bg-purple-500/10 border-purple-500/30' },
  { id: 'cognition', label: 'Cognition & Cérébral', color: 'text-sky-600 dark:text-sky-400', bg: 'bg-sky-500/10 border-sky-500/30' }
];

const GEMINI_TOOLS = [
  { id: 'triggerNearestSentinelAlert', label: '🚨 Dispatch Urgence Sentinelles (Alerte d\'urgence)' },
  { id: 'getIncidentsNearby', label: '📍 Consultation Incidents Réels (GPS Proximité)' },
  { id: 'getRiskIndex', label: '🛡️ Calcul d\'Indice de Risque (Sécurité territoriale)' },
  { id: 'getActiveRoute', label: '🛣️ Vérification Trajet Protégé (Corridor sécurisé)' },
  { id: 'getNeighborhoodStatus', label: '🏘️ Statut Sécurité Quartier (Analyse de zone)' },
  { id: 'getZoneHeat', label: '🔥 Carte de chaleur des zones (signalements 30 jours)' }
];

export const RaphaelDevCenter: React.FC = () => {
  const currentUserEmail = auth.currentUser?.email || '';

  // Interrupteur fondateur souverain pour l'onglet citoyen et boutique (systemModules/raphael_skills)
  const { getModule, updateModule } = useModuleRegistry();
  const raphaelSkillsModule = getModule('raphael_skills');
  const currentSkillsMode: 'ACTIVE' | 'COMING_SOON' | 'MAINTENANCE' | 'HIDDEN' =
    (raphaelSkillsModule?.mode as any) || (raphaelSkillsModule?.status as any) || 'COMING_SOON';
  const [isUpdatingSkillsMode, setIsUpdatingSkillsMode] = useState<boolean>(false);

  const handleUpdateSkillsMode = async (targetMode: 'ACTIVE' | 'COMING_SOON' | 'MAINTENANCE' | 'HIDDEN') => {
    try {
      setIsUpdatingSkillsMode(true);
      const ok = await updateModule('raphael_skills', {
        mode: targetMode,
        status: targetMode,
        isCitizenVisible: targetMode !== 'HIDDEN',
        updatedAt: new Date().toISOString(),
        updatedBy: currentUserEmail || 'FOUNDER'
      });
      if (ok) {
        showToast('success', `Interrupteur citoyen mis à jour en temps réel : ${targetMode}`);
      }
    } catch (err: any) {
      showToast('error', `Erreur de mise à jour : ${err?.message || err}`);
    } finally {
      setIsUpdatingSkillsMode(false);
    }
  };

  // Interrupteur SÉPARÉ de la boutique (systemModules/raphael_shop) : éteint par défaut
  const raphaelShopModule = getModule('raphael_shop');
  const shopIsActive = ((raphaelShopModule?.mode as any) || (raphaelShopModule?.status as any)) === 'ACTIVE' && raphaelShopModule?.isCitizenVisible !== false;
  const [isUpdatingShop, setIsUpdatingShop] = useState<boolean>(false);
  const handleToggleShop = async (turnOn: boolean) => {
    try {
      setIsUpdatingShop(true);
      const ok = await updateModule('raphael_shop', {
        mode: turnOn ? 'ACTIVE' : 'HIDDEN',
        status: turnOn ? 'ACTIVE' : 'HIDDEN',
        isCitizenVisible: turnOn,
        updatedAt: new Date().toISOString(),
        updatedBy: currentUserEmail || 'FOUNDER'
      });
      if (ok) showToast('success', turnOn ? 'Boutique de Raphaël ACTIVÉE pour les citoyens.' : 'Boutique de Raphaël désactivée.');
      else showToast('error', "Impossible de changer la boutique. Utilise « Synchroniser les modules manquants » dans les modules, puis réessaie.");
    } catch (err: any) {
      showToast('error', `Erreur de mise à jour : ${err?.message || err}`);
    } finally {
      setIsUpdatingShop(false);
    }
  };

  const [skills, setSkills] = useState<RaphaelSkillNode[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<'all' | 'enabled' | 'disabled' | 'safety'>('all');

  const [notification, setNotification] = useState<{ type: 'success' | 'error' | 'warning'; message: string } | null>(null);

  // Modal d'ajout / édition
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);

  // Champs du formulaire
  const [formId, setFormId] = useState<string>('');
  const [formName, setFormName] = useState<string>('');
  const [formDescription, setFormDescription] = useState<string>('');
  const [formBranch, setFormBranch] = useState<string>('mobility');
  const [formRank, setFormRank] = useState<number>(1);
  const [formRequiredLevel, setFormRequiredLevel] = useState<number>(1);
  const [formRequiredXp, setFormRequiredXp] = useState<number>(100);
  const [formPrerequisites, setFormPrerequisites] = useState<string[]>([]);
  const [formEnabled, setFormEnabled] = useState<boolean>(false); // Décoché par défaut selon consigne
  const [formImpactType, setFormImpactType] = useState<'gemini_tool' | 'prompt_directive' | 'knowledge_entry' | 'physical_safety_feature' | 'none'>('none');
  const [formImpactDetail, setFormImpactDetail] = useState<string>('');
  const [formIsPhysicalSafety, setFormIsPhysicalSafety] = useState<boolean>(false);
  const [formPurchasable, setFormPurchasable] = useState<boolean>(false);
  const [formPrice, setFormPrice] = useState<number>(500);
  const [formPartnershipRequired, setFormPartnershipRequired] = useState<boolean>(false);
  const [formPartnerName, setFormPartnerName] = useState<string>('');

  // Garde-fou sécurité : modale de confirmation solennelle
  const [safetyWarningModalOpen, setSafetyWarningModalOpen] = useState<boolean>(false);
  const [safetyConfirmationChecked, setSafetyConfirmationChecked] = useState<boolean>(false);
  const [pendingSavePayload, setPendingSavePayload] = useState<RaphaelSkillNode | null>(null);

  // Confirmation pour modification d'une compétence existante
  const [confirmEditExistingModalOpen, setConfirmEditExistingModalOpen] = useState<boolean>(false);

  const showToast = (type: 'success' | 'error' | 'warning', message: string) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification(prev => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const loadSkills = async () => {
    setLoading(true);
    try {
      const tree = await RaphaelProgressService.getSkillTree();
      setSkills(tree);
    } catch (err: any) {
      showToast('error', `Erreur de chargement de l'arbre : ${err?.message || err}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSkills();
  }, []);

  // Calcul du prochain rang libre suggéré pour une branche donnée pour éviter toute superposition spatiale
  const calculateNextFreeRankForBranch = (branch: string, currentId?: string): number => {
    const branchNodes = skills.filter(s => s.branch === branch && s.id !== currentId);
    if (branchNodes.length === 0) return 1;
    const maxRank = Math.max(...branchNodes.map(s => s.rank || 1));
    return maxRank + 1;
  };

  // Mise à jour de la suggestion automatique de rang dès que la branche change
  const handleBranchChange = (newBranch: string) => {
    setFormBranch(newBranch);
    if (!editingNodeId) {
      const suggestedRank = calculateNextFreeRankForBranch(newBranch);
      setFormRank(suggestedRank);
    }
  };

  // Vérifier si un nœud touche à la sécurité physique
  const isSafetySkill = (node: RaphaelSkillNode): boolean => {
    return (
      PHYSICAL_SAFETY_SKILL_IDS.has(node.id) || 
      node.branch === 'safety' || 
      node.isPhysicalSafety === true || 
      node.impactType === 'physical_safety_feature' ||
      (node.impactType === 'gemini_tool' && node.impactDetail === 'triggerNearestSentinelAlert')
    );
  };

  // Filtrage
  const filteredSkills = useMemo(() => {
    return skills.filter(node => {
      // Recherche
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesName = node.name.toLowerCase().includes(q);
        const matchesId = node.id.toLowerCase().includes(q);
        const matchesDesc = node.description.toLowerCase().includes(q);
        if (!matchesName && !matchesId && !matchesDesc) return false;
      }

      // Branche
      if (selectedBranchFilter !== 'all' && node.branch !== selectedBranchFilter) {
        return false;
      }

      // Statut
      if (selectedStatusFilter === 'enabled' && !node.enabled) return false;
      if (selectedStatusFilter === 'disabled' && node.enabled) return false;
      if (selectedStatusFilter === 'safety' && !isSafetySkill(node)) return false;

      return true;
    });
  }, [skills, searchQuery, selectedBranchFilter, selectedStatusFilter]);

  // Ouverture du formulaire de création
  const handleOpenCreateModal = () => {
    setEditingNodeId(null);
    setFormId('');
    setFormName('');
    setFormDescription('');
    setFormBranch('mobility');
    const freeRank = calculateNextFreeRankForBranch('mobility');
    setFormRank(freeRank);
    setFormRequiredLevel(1);
    setFormRequiredXp(100);
    setFormPrerequisites(['raphael_nexus']);
    setFormEnabled(false); // DÉCOCHÉ par défaut
    setFormImpactType('none');
    setFormImpactDetail('');
    setFormIsPhysicalSafety(false);
    setFormPurchasable(false);
    setFormPrice(500);
    setFormPartnershipRequired(false);
    setFormPartnerName('');
    setIsModalOpen(true);
  };

  // Ouverture du formulaire d'édition
  const handleOpenEditModal = (node: RaphaelSkillNode) => {
    setEditingNodeId(node.id);
    setFormId(node.id);
    setFormName(node.name);
    setFormDescription(node.description);
    setFormBranch(node.branch);
    setFormRank(node.rank || 1);
    setFormRequiredLevel(node.requiredLevel || 1);
    setFormRequiredXp(node.requiredXp || 0);
    setFormPrerequisites(node.prerequisiteSkillIds || []);
    setFormEnabled(node.enabled ?? false);
    setFormImpactType(node.impactType || 'none');
    setFormImpactDetail(node.impactDetail || '');
    setFormIsPhysicalSafety(Boolean(node.isPhysicalSafety || PHYSICAL_SAFETY_SKILL_IDS.has(node.id)));
    setFormPurchasable(!isSafetySkill(node) && Boolean(node.purchasable));
    setFormPrice(node.price || 500);
    setFormPartnershipRequired(Boolean(node.partnershipRequired));
    setFormPartnerName(node.partnerName || '');
    setIsModalOpen(true);
  };

  // Toggle rapide Actif / Bientôt disponible
  const handleQuickToggleEnabled = async (node: RaphaelSkillNode) => {
    const newEnabled = !node.enabled;
    const isPhysical = isSafetySkill(node);

    if (isPhysical && !newEnabled) {
      if (!window.confirm(`⚠️ AVERTISSEMENT SÉCURITÉ : La compétence "${node.name}" est liée à la sécurité physique. La désactiver va basculer son statut en "Bientôt disponible" pour tous les citoyens. Confirmez-vous cette action ?`)) {
        return;
      }
    }

    const updatedNode: RaphaelSkillNode = {
      ...node,
      enabled: newEnabled,
      updatedAt: new Date().toISOString()
    };

    // Mise à jour immédiate à l'écran, puis enregistrement ; retour en arrière si l'enregistrement échoue
    setSkills(prev => prev.map(s => s.id === node.id ? { ...s, enabled: newEnabled } : s));
    const res = await RaphaelProgressService.saveSkillNode(updatedNode);
    if (res.success) {
      showToast('success', `"${node.name}" : ${newEnabled ? 'ACTIVE' : 'Bientôt disponible'} (enregistré)`);
    } else {
      setSkills(prev => prev.map(s => s.id === node.id ? { ...s, enabled: node.enabled } : s));
      showToast('error', `Non enregistré pour "${node.name}" : ${res.error || 'erreur inconnue'}`);
    }
  };

  // Toggle rapide Verrou Partenariat Requis (levée ou activation immédiate sans redéployer)
  const handleQuickTogglePartnershipRequired = async (node: RaphaelSkillNode) => {
    const newPartnershipRequired = !node.partnershipRequired;
    const updatedNode: RaphaelSkillNode = {
      ...node,
      partnershipRequired: newPartnershipRequired,
      updatedAt: new Date().toISOString()
    };

    const res = await RaphaelProgressService.saveSkillNode(updatedNode);
    if (res.success) {
      showToast('success', `Verrou Partenariat ${newPartnershipRequired ? 'activé' : 'levé'} pour "${node.name}" avec succès !`);
      loadSkills();
    } else {
      showToast('error', res.error || 'Erreur lors de la mise à jour du verrou');
    }
  };

  // Toggle rapide Vendable en boutique (Garde-fou : interdit si sécurité physique)
  const handleQuickTogglePurchasable = async (node: RaphaelSkillNode) => {
    if (isSafetySkill(node)) {
      showToast('error', 'Interdit : cette compétence touche à la sécurité physique et ne peut en aucun cas être vendue en boutique.');
      return;
    }

    const newPurchasable = !node.purchasable;
    const priceToSet = node.price && node.price > 0 ? node.price : 500;
    const updatedNode: RaphaelSkillNode = {
      ...node,
      purchasable: newPurchasable,
      price: priceToSet,
      updatedAt: new Date().toISOString()
    };

    const res = await RaphaelProgressService.saveSkillNode(updatedNode);
    if (res.success) {
      showToast('success', `Compétence "${node.name}" ${newPurchasable ? `mise en vente en boutique (${priceToSet} jetons)` : 'retirée de la boutique'} !`);
      loadSkills();
    } else {
      showToast('error', res.error || 'Erreur lors de la mise à jour');
    }
  };

  // Soumission du formulaire
  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();

    if (!formName.trim() || !formDescription.trim()) {
      showToast('error', 'Le nom et la description sont obligatoires.');
      return;
    }

    const idToUse = formId.trim() 
      ? formId.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_')
      : formName.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');

    // 1. VÉRIFICATION DE L'IMPACT RÉEL OBLIGATOIRE (Point 3.c)
    if (formImpactType === 'none' || !formImpactDetail.trim()) {
      showToast('warning', '⚠️ Champ "Impact réel" obligatoire : la compétence doit être reliée à un effet concret (outil Gemini, directive prompt ou entrée de connaissance).');
      return;
    }

    const payload: RaphaelSkillNode = {
      id: idToUse,
      name: formName.trim(),
      description: formDescription.trim(),
      branch: formBranch,
      rank: Number(formRank) || 1,
      requiredLevel: Number(formRequiredLevel) || 1,
      requiredXp: Number(formRequiredXp) || 0,
      prerequisiteSkillIds: formPrerequisites,
      requiredMissions: [],
      order: (Number(formRank) || 1) * 10 + (skills.length + 1),
      enabled: Boolean(formEnabled),
      impactType: formImpactType,
      impactDetail: formImpactDetail.trim(),
      isPhysicalSafety: Boolean(formIsPhysicalSafety || formImpactType === 'physical_safety_feature' || formBranch === 'safety'),
      purchasable: !Boolean(formIsPhysicalSafety || formImpactType === 'physical_safety_feature' || formBranch === 'safety') && Boolean(formPurchasable),
      price: !Boolean(formIsPhysicalSafety || formImpactType === 'physical_safety_feature' || formBranch === 'safety') && formPurchasable ? Number(formPrice) : undefined,
      partnershipRequired: Boolean(formPartnershipRequired),
      partnerName: formPartnershipRequired && formPartnerName.trim() ? formPartnerName.trim() : undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    // 2. GARDE-FOU RENFORCÉ POUR LES FONCTIONS PHYSIQUES (Point 3.d)
    const isPhysical = isSafetySkill(payload);
    if (isPhysical) {
      setPendingSavePayload(payload);
      setSafetyConfirmationChecked(false);
      setSafetyWarningModalOpen(true);
      return;
    }

    // 3. CONFIRMATION SI ÉDITION D'UNE COMPÉTENCE EXISTANTE (Point 3.e)
    if (editingNodeId) {
      setPendingSavePayload(payload);
      setConfirmEditExistingModalOpen(true);
      return;
    }

    executeSavePayload(payload);
  };

  const executeSavePayload = async (payload: RaphaelSkillNode) => {
    setLoading(true);
    const res = await RaphaelProgressService.saveSkillNode(payload);
    setLoading(false);

    if (res.success) {
      showToast('success', `Compétence "${payload.name}" enregistrée dans /raphaelSkillTree avec succès !`);
      setIsModalOpen(false);
      setSafetyWarningModalOpen(false);
      setConfirmEditExistingModalOpen(false);
      setPendingSavePayload(null);
      loadSkills();
    } else {
      showToast('error', res.error || 'Erreur lors de l\'enregistrement dans Firestore');
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300 font-sans pb-12">
      <ReferenceDataManager />
      
      {/* NOTIFICATION BANNER */}
      {notification && (
        <div role="status" className={`fixed top-3 left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[28rem] z-[200] p-4 rounded-2xl text-xs font-mono font-bold flex items-center justify-between gap-3 shadow-xl border ${
          notification.type === 'success' 
            ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-500/50 text-emerald-800 dark:text-emerald-300' 
            : notification.type === 'warning'
            ? 'bg-amber-50 dark:bg-amber-950 border-amber-500/50 text-amber-900 dark:text-amber-300'
            : 'bg-rose-50 dark:bg-rose-950 border-rose-500/50 text-rose-800 dark:text-rose-300'
        }`}>
          <div className="flex items-center gap-2.5">
            {notification.type === 'success' ? <CheckCircle2 className="w-5 h-5 shrink-0" /> : <AlertTriangle className="w-5 h-5 shrink-0" />}
            <span>{notification.message}</span>
          </div>
          <button 
            type="button" 
            onClick={() => setNotification(null)}
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* PROPOSITIONS DE RAPHAËL (il propose, le Fondateur décide) */}
      <RaphaelProposalsPanel />

      {/* 0b. INTERRUPTEUR SÉPARÉ : BOUTIQUE DE RAPHAËL (compétences en vente + requêtes en plus, payées en jetons) */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#0B0F19] border-2 border-[#D4AF37] shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-mono font-black uppercase text-[#8A6A12] dark:text-[#D4AF37] tracking-wider px-2.5 py-0.5 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/30">
            Interrupteur Fondateur · Boutique de Raphaël
          </span>
          <h2 className="text-base font-black text-[#171513] dark:text-white mt-1">Boutique de Raphaël (jetons)</h2>
          <p className="text-xs text-[#3B3731] dark:text-gray-300 mt-1 max-w-xl">
            Compétences en vente et requêtes en plus, payées avec les jetons de la sacoche. Indépendant de l'onglet Compétences. Éteint par défaut. Pour que les citoyens achètent, l'onglet « Compétences & Évolution » doit aussi être ACTIF.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button type="button" disabled={isUpdatingShop} onClick={() => handleToggleShop(true)}
            className={`min-h-[42px] px-4 rounded-2xl text-xs font-mono font-extrabold border cursor-pointer disabled:opacity-50 ${shopIsActive ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-500/60 ring-2 ring-emerald-500/50' : 'bg-black/5 dark:bg-white/5 text-gray-600 dark:text-gray-400 border-black/10 dark:border-white/10'}`}>
            🟢 ACTIVÉE
          </button>
          <button type="button" disabled={isUpdatingShop} onClick={() => handleToggleShop(false)}
            className={`min-h-[42px] px-4 rounded-2xl text-xs font-mono font-extrabold border cursor-pointer disabled:opacity-50 ${!shopIsActive ? 'bg-rose-500/20 text-rose-800 dark:text-rose-300 border-rose-500/60 ring-2 ring-rose-500/50' : 'bg-black/5 dark:bg-white/5 text-gray-600 dark:text-gray-400 border-black/10 dark:border-white/10'}`}>
            🙈 DÉSACTIVÉE
          </button>
        </div>
      </div>

      {/* 0. BANDEAU INTERRUPTEUR CITOYEN RAPHAËL (4 ÉTATS SOUVERAINS) */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white dark:bg-[#0B0F19] border-2 border-[#D4AF37] shadow-xl space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="p-3 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#8A6A12] dark:text-[#D4AF37] shrink-0">
              <Sparkles className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-mono font-black uppercase text-[#8A6A12] dark:text-[#D4AF37] tracking-wider px-2.5 py-0.5 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/30">
                  Interrupteur Fondateur · Onglet Citoyen & Boutique
                </span>
                <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-black/5 dark:bg-white/10 text-gray-500 dark:text-gray-400">
                  systemModules / raphael_skills
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-black text-[#171513] dark:text-white mt-0.5">
                Statut de déploiement « Compétences & Évolution »
              </h2>
            </div>
          </div>

          {/* SÉLECTEUR À 4 ÉTATS */}
          <div className="flex items-center gap-2 flex-wrap">
            {(['ACTIVE', 'COMING_SOON', 'MAINTENANCE', 'HIDDEN'] as const).map((modeKey) => {
              const isSelected = currentSkillsMode === modeKey;
              return (
                <button
                  key={modeKey}
                  type="button"
                  disabled={isUpdatingSkillsMode}
                  onClick={() => handleUpdateSkillsMode(modeKey)}
                  className={`min-h-[42px] px-3.5 sm:px-4 py-2 rounded-2xl text-xs font-mono font-extrabold border transition-all flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50 ${
                    isSelected
                      ? modeKey === 'ACTIVE'
                        ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-500/60 ring-2 ring-emerald-500/50 shadow-md'
                        : modeKey === 'COMING_SOON'
                        ? 'bg-sky-500/20 text-sky-800 dark:text-sky-300 border-sky-500/60 ring-2 ring-sky-500/50 shadow-md'
                        : modeKey === 'MAINTENANCE'
                        ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/60 ring-2 ring-amber-500/50 shadow-md'
                        : 'bg-rose-500/20 text-rose-800 dark:text-rose-300 border-rose-500/60 ring-2 ring-rose-500/50 shadow-md'
                      : 'bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-gray-600 dark:text-gray-400 hover:text-black dark:hover:text-white border-black/10 dark:border-white/10'
                  }`}
                >
                  {modeKey === 'ACTIVE' && <span>🟢 ACTIF</span>}
                  {modeKey === 'COMING_SOON' && <span>🔵 BIENTÔT DISPONIBLE</span>}
                  {modeKey === 'MAINTENANCE' && <span>🟡 EN MAINTENANCE</span>}
                  {modeKey === 'HIDDEN' && <span>🙈 MASQUÉ</span>}
                </button>
              );
            })}
          </div>
        </div>

        {/* TEXTE INDIQUANT L'ÉTAT ACTUEL CÔTÉ CITOYENS */}
        <div className="p-3.5 rounded-2xl bg-black/5 dark:bg-black/40 border border-[#D4AF37]/30 flex items-start gap-3 text-xs">
          <Info className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <span className="font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37] text-[11px] block uppercase">
              État actuel côté citoyens (synchrone avec le Centre de déploiement) :
            </span>
            <p className="text-[#3B3731] dark:text-gray-200 text-xs leading-relaxed">
              {currentSkillsMode === 'ACTIVE' && (
                <span>🟢 <strong>ACTIF :</strong> L'onglet citoyen « Compétences & Évolution » et la Boutique de déblocage sont pleinement opérationnels et accessibles pour tous les citoyens.</span>
              )}
              {currentSkillsMode === 'COMING_SOON' && (
                <span>🔵 <strong>BIENTÔT DISPONIBLE :</strong> L'onglet reste visible dans le menu de Raphaël, mais affiche pour les citoyens un écran « Bientôt disponible » sans l'arbre stellaire ni la boutique. Les déblocages serveur sont suspendus.</span>
              )}
              {currentSkillsMode === 'MAINTENANCE' && (
                <span>🟡 <strong>EN MAINTENANCE :</strong> L'onglet présente aux citoyens un écran « En maintenance, revenez bientôt ». L'arbre et la boutique sont inaccessibles, les déblocages suspendus.</span>
              )}
              {currentSkillsMode === 'HIDDEN' && (
                <span>🙈 <strong>MASQUÉ :</strong> L'onglet « Compétences & Évolution » n'apparaît plus du tout dans l'interface des citoyens. Seul le Fondateur y a accès avec une pastille « aperçu fondateur ».</span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* 1. EN-TÊTE SOUVERAIN DE DÉVELOPPEMENT */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shadow-2xs shrink-0">
              <Sparkles className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                  PÔLE 2 · SOUVERAINETÉ & EXTENSIONS
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  ARBRE COGNITIF DYNAMIQUE
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1 flex items-center gap-2">
                <span>Atelier de Développement de l'Arbre Raphaël</span>
              </h1>
              <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-2xl leading-relaxed">
                Supervisez, éditez et étendez l'arbre de compétences stellaire. Les nouveaux nœuds ajoutés dans Firestore <code className="text-[#8A6A12] dark:text-[#D4AF37]">/raphaelSkillTree</code> s'intègrent automatiquement à la vue constellation citoyenne.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 self-start md:self-auto">
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="min-h-[44px] sm:min-h-[48px] px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-amber-500 hover:from-amber-400 hover:to-yellow-500 text-black font-mono font-black text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              <span>Ajouter une Compétence</span>
            </button>
            <button
              type="button"
              onClick={loadSkills}
              disabled={loading}
              className="min-h-[44px] sm:min-h-[48px] p-3 rounded-2xl bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white hover:border-[#D4AF37] transition-all flex items-center justify-center cursor-pointer active:scale-95 disabled:opacity-50"
              title="Rafraîchir l'arbre complet"
            >
              <RefreshCw className={`w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37] ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Ligne de séparation dorée fine */}
        <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
      </div>

      {/* 2. STATISTIQUES & CHIFFRES CLÉS */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 shadow-2xs space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#6B6661] dark:text-gray-400 block">Total Compétences</span>
          <span className="text-xl sm:text-2xl font-black font-mono text-[#171513] dark:text-white">{skills.length}</span>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 shadow-2xs space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-600 dark:text-emerald-400 block">Techniques Actives</span>
          <span className="text-xl sm:text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400">
            {skills.filter(s => s.enabled).length}
          </span>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 shadow-2xs space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400 block">Bientôt Disponibles</span>
          <span className="text-xl sm:text-2xl font-black font-mono text-amber-600 dark:text-amber-400">
            {skills.filter(s => !s.enabled).length}
          </span>
        </div>
        <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 shadow-2xs space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-wider text-rose-600 dark:text-rose-400 block">Fonctions Sécurité</span>
          <span className="text-xl sm:text-2xl font-black font-mono text-rose-600 dark:text-rose-400">
            {skills.filter(s => isSafetySkill(s)).length}
          </span>
        </div>
      </div>

      {/* 3. BARRE DE FILTRES ET RECHERCHE (Android first min-h-44) */}
      <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 space-y-3 shadow-2xs">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une compétence par nom, ID ou mot-clé..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37]"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={selectedBranchFilter}
              onChange={(e) => setSelectedBranchFilter(e.target.value)}
              className="min-h-[44px] px-3 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37] cursor-pointer"
            >
              <option value="all">Toutes les branches (5)</option>
              {BRANCHES.map(b => (
                <option key={b.id} value={b.id}>{b.label}</option>
              ))}
            </select>

            <select
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value as any)}
              className="min-h-[44px] px-3 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-xs font-mono text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37] cursor-pointer"
            >
              <option value="all">Tous les statuts</option>
              <option value="enabled">Actifs uniquement</option>
              <option value="disabled">Bientôt disponible uniquement</option>
              <option value="safety">🛡️ Sécurité physique uniquement</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4. LISTE DES COMPÉTENCES DE L'ARBRE */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#6B6661] dark:text-gray-400">
            Compétences répertoriées ({filteredSkills.length} sur {skills.length})
          </span>
          <span className="text-[11px] font-mono text-gray-500">
            Source : INITIAL_SKILL_TREE & Firestore /raphaelSkillTree
          </span>
        </div>

        {filteredSkills.length === 0 ? (
          <div className="p-12 text-center rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 space-y-2">
            <AlertTriangle className="w-8 h-8 text-amber-500 mx-auto" />
            <p className="text-xs font-mono font-bold text-gray-400">Aucune compétence ne correspond à vos filtres.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredSkills.map(node => {
              const branchInfo = BRANCHES.find(b => b.id === node.branch);
              const isPhysical = isSafetySkill(node);
              const isCore = node.id === 'raphael_nexus' || node.branch === 'core';

              return (
                <div 
                  key={node.id}
                  className={`p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0A0D14] border transition-all space-y-3 relative group ${
                    isPhysical 
                      ? 'border-rose-500/40 hover:border-rose-500 shadow-xs' 
                      : node.enabled 
                      ? 'border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]' 
                      : 'border-dashed border-gray-300 dark:border-gray-800/80 opacity-80'
                  }`}
                >
                  {/* Header de la carte */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {/* Badge de branche */}
                        <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${
                          branchInfo ? branchInfo.bg : 'bg-gray-500/10 border-gray-500/20 text-gray-400'
                        } ${branchInfo ? branchInfo.color : ''}`}>
                          {branchInfo?.label || 'Noyau'} • Rang {node.rank || 0}
                        </span>

                        {/* BADGE ROUGE SÉCURITÉ PHYSIQUE (Point 3.a) */}
                        {isPhysical && (
                          <span className="px-2 py-0.5 rounded-md text-[9px] font-mono font-black uppercase bg-rose-600 text-white shadow-xs flex items-center gap-1">
                            <ShieldAlert className="w-3 h-3" />
                            SÉCURITÉ
                          </span>
                        )}

                        {/* Badge Partenariat Requis */}
                        {node.partnershipRequired && (
                          <span className="px-2 py-0.5 rounded-md text-[9px] font-mono font-bold bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40 flex items-center gap-1">
                            <Handshake className="w-3 h-3" />
                            PARTENARIAT REQUIS {node.partnerName ? `(${node.partnerName})` : ''}
                          </span>
                        )}

                        {/* Badge Vendable en boutique (uniquement non-sécurité) */}
                        {!isPhysical && node.purchasable && (
                          <span className="px-2 py-0.5 rounded-md text-[9px] font-mono font-bold bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30 flex items-center gap-1">
                            <ShoppingBag className="w-3 h-3" />
                            {node.price?.toLocaleString('fr-FR')} jetons
                          </span>
                        )}

                        {/* Statut d'activation */}
                        {node.enabled ? (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30">
                            ✓ ACTIF
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
                            <Clock className="w-3 h-3" /> BIENTÔT DISPONIBLE
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm sm:text-base font-bold font-serif text-[#171513] dark:text-white mt-1">
                        {node.name}
                      </h3>
                      <span className="text-[11px] font-mono text-gray-400 block">ID: {node.id}</span>
                    </div>

                    {/* Actions d'édition et bascule */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Vente boutique rapide (gard-fou : désactivé/verrouillé si sécurité physique) */}
                      {!isPhysical ? (
                        <button
                          type="button"
                          onClick={() => handleQuickTogglePurchasable(node)}
                          className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                            node.purchasable 
                              ? 'bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] hover:bg-[#D4AF37]/30 border border-[#D4AF37]/40 shadow-2xs' 
                              : 'bg-gray-500/10 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 border border-gray-300 dark:border-gray-800'
                          }`}
                          title={node.purchasable ? `Boutique : Actif (${node.price || 500} jetons) — Cliquer pour retirer` : "Mettre en vente dans la boutique citoyenne"}
                        >
                          <ShoppingBag className="w-4 h-4" />
                        </button>
                      ) : (
                        <div 
                          className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center bg-gray-500/5 text-gray-400 dark:text-gray-600 border border-gray-200 dark:border-gray-800/60 cursor-not-allowed"
                          title="Vente interdite : compétence de sécurité physique citoyenne"
                        >
                          <Lock className="w-3.5 h-3.5" />
                        </div>
                      )}

                      {/* Toggle rapide Verrou Partenariat Requis */}
                      <button
                        type="button"
                        onClick={() => handleQuickTogglePartnershipRequired(node)}
                        className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                          node.partnershipRequired 
                            ? 'bg-amber-500/25 text-amber-800 dark:text-amber-300 hover:bg-amber-500/35 border border-amber-500/40 shadow-2xs' 
                            : 'bg-gray-500/10 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 border border-gray-300 dark:border-gray-800'
                        }`}
                        title={node.partnershipRequired ? `Verrou Partenariat actif ${node.partnerName ? `(${node.partnerName})` : ''} — Cliquer pour lever le verrou sans redéployer` : "Activer le verrou Partenariat requis (bloque achat et éveil)"}
                      >
                        <Handshake className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleQuickToggleEnabled(node)}
                        className={`min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                          node.enabled 
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25' 
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25'
                        }`}
                        title={node.enabled ? "Bascule vers Bientôt disponible" : "Activer la compétence"}
                      >
                        {node.enabled ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(node)}
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-[#FAF7F0] dark:bg-white/5 hover:bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-center transition-all cursor-pointer"
                        title="Modifier cette compétence"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Description */}
                  <p className="text-xs text-[#57524D] dark:text-gray-300 leading-relaxed">
                    {node.description}
                  </p>

                  {/* Paramètres de coût et prérequis */}
                  <div className="pt-2 border-t border-[#E5E0D5] dark:border-gray-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-gray-500">
                    <div className="flex items-center gap-3">
                      <span>Niveau min : <strong className="text-[#171513] dark:text-white">{node.requiredLevel || 1}</strong></span>
                      <span>Coût : <strong className="text-[#8A6A12] dark:text-[#D4AF37]">{node.requiredXp || 0} XP</strong></span>
                    </div>

                    {node.prerequisiteSkillIds && node.prerequisiteSkillIds.length > 0 && (
                      <span className="truncate max-w-[200px]" title={node.prerequisiteSkillIds.join(', ')}>
                        Prérequis : <span className="text-[#171513] dark:text-gray-300">{node.prerequisiteSkillIds.join(', ')}</span>
                      </span>
                    )}
                  </div>

                  {/* Impact concret affiché */}
                  {node.impactType && node.impactType !== 'none' && (
                    <div className="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-[11px] font-mono text-purple-900 dark:text-purple-300 flex items-start gap-2">
                      <Zap className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
                      <div>
                        <strong>Impact concret : </strong>
                        <span>
                          {node.impactType === 'gemini_tool' && `Outil Gemini : ${node.impactDetail}`}
                          {node.impactType === 'prompt_directive' && `Directive Prompt : "${node.impactDetail}"`}
                          {node.impactType === 'knowledge_entry' && `Fiche Connaissance : ${node.impactDetail}`}
                          {node.impactType === 'physical_safety_feature' && `Protocole de Secours : ${node.impactDetail}`}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ========================================================= */}
      {/* MODAL : AJOUT / ÉDITION DE COMPÉTENCE (Points 3.b & 3.c) */}
      {/* ========================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border-2 border-[#D4AF37]/50 rounded-3xl p-5 sm:p-7 w-full max-w-2xl shadow-2xl space-y-5 my-auto">
            
            {/* Header du modal */}
            <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#D4AF37] to-amber-500 flex items-center justify-center text-black font-black shadow-sm shrink-0">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold font-serif text-[#171513] dark:text-white">
                    {editingNodeId ? `Modifier : ${formName || editingNodeId}` : "Ajouter une Nouvelle Compétence"}
                  </h3>
                  <p className="text-[11px] font-mono text-[#57524D] dark:text-gray-400">
                    Configuration enregistrée directement dans Firestore <code className="text-[#D4AF37]">/raphaelSkillTree</code>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-gray-400 hover:text-black dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Formulaire */}
            <form onSubmit={handleSubmitForm} className="space-y-4 text-xs font-mono">
              
              {/* Ligne Nom & ID */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="font-bold text-[#171513] dark:text-white block">
                    Nom de la Compétence *
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => {
                      setFormName(e.target.value);
                      if (!editingNodeId && !formId) {
                        setFormId(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'));
                      }
                    }}
                    placeholder="Ex: Alerte Voisinage Sombre"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-[#171513] dark:text-white block">
                    Identifiant Technique Unique (id) *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingNodeId)}
                    value={formId}
                    onChange={(e) => setFormId(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))}
                    placeholder="Ex: dark_neighborhood_alert"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37] disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="font-bold text-[#171513] dark:text-white block">
                  Description de la technique *
                </label>
                <textarea
                  required
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Expliquez ce que permet cette compétence et la protection offerte..."
                  className="w-full p-3.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37] resize-y"
                />
              </div>

              {/* Branche & Rang radial libre */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="font-bold text-[#171513] dark:text-white block">
                    Branche Stellaire *
                  </label>
                  <select
                    value={formBranch}
                    onChange={(e) => handleBranchChange(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37] cursor-pointer"
                  >
                    {BRANCHES.map(b => (
                      <option key={b.id} value={b.id}>{b.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="font-bold text-[#171513] dark:text-white block">
                      Rang Radial (Rayon spatial) *
                    </label>
                    <span className="text-[10px] text-[#D4AF37]">
                      Suggéré libre : Rang {calculateNextFreeRankForBranch(formBranch, editingNodeId || undefined)}
                    </span>
                  </div>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={formRank}
                    onChange={(e) => setFormRank(parseInt(e.target.value) || 1)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37]"
                  />
                  <span className="text-[10px] text-gray-500 block">
                    💡 Un rang libre évite la superposition exacte de médaillons sur la constellation.
                  </span>
                </div>
              </div>

              {/* Niveau & XP */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="font-bold text-[#171513] dark:text-white block">
                    Niveau Citoyen Requis
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={formRequiredLevel}
                    onChange={(e) => setFormRequiredLevel(parseInt(e.target.value) || 1)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="font-bold text-[#171513] dark:text-white block">
                    Coût d'Éveil en XP
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={25}
                    value={formRequiredXp}
                    onChange={(e) => setFormRequiredXp(parseInt(e.target.value) || 0)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              {/* Prérequis */}
              <div className="space-y-1.5">
                <label className="font-bold text-[#171513] dark:text-white block">
                  Compétence Prérequise Directe
                </label>
                <select
                  value={formPrerequisites[0] || ''}
                  onChange={(e) => setFormPrerequisites(e.target.value ? [e.target.value] : [])}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white focus:outline-none focus:border-[#D4AF37] cursor-pointer"
                >
                  <option value="">Aucun prérequis direct (Accessible au démarrage)</option>
                  {skills.filter(s => s.id !== formId).map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.branch} • Rang {s.rank})
                    </option>
                  ))}
                </select>
              </div>

              {/* ========================================================= */}
              {/* CHAMP "IMPACT RÉEL" OBLIGATOIRE (Point 3.c) */}
              {/* ========================================================= */}
              <div className="p-4 rounded-2xl bg-amber-500/10 border-2 border-amber-500/30 space-y-3">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300 font-bold">
                  <Zap className="w-4 h-4 text-amber-500" />
                  <span>Champ Obligatoire : Impact Réel Concret</span>
                </div>
                <p className="text-[11px] text-[#57524D] dark:text-gray-300 leading-relaxed">
                  Une compétence ne peut pas être une simple coquille vide. Reliez-la à un outillage Gemini, une consigne de prompt exclusive ou une entrée mémorielle.
                </p>

                <div className="space-y-2">
                  <label className="font-bold text-[#171513] dark:text-white block">
                    Type d'Impact Système :
                  </label>
                  <select
                    value={formImpactType}
                    onChange={(e) => setFormImpactType(e.target.value as any)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-black border border-amber-500/40 text-[#171513] dark:text-white focus:outline-none focus:border-amber-500 cursor-pointer"
                  >
                    <option value="none">-- Choisir un impact concret obligatoire --</option>
                    <option value="gemini_tool">🛠️ Déblocage d'un Outil Autonome Gemini (Tool Use)</option>
                    <option value="prompt_directive">📝 Directive Spécifique injectée au Prompt</option>
                    <option value="knowledge_entry">📚 Fiche Mémorielle / Connaissance Réservée</option>
                    <option value="physical_safety_feature">🚨 Protocole de Secours ou Sécurité Physique Direct</option>
                  </select>
                </div>

                {formImpactType === 'gemini_tool' && (
                  <div className="space-y-1.5 pt-1">
                    <label className="font-bold text-[#171513] dark:text-white block">
                      Outil Gemini associé :
                    </label>
                    <select
                      value={formImpactDetail}
                      onChange={(e) => setFormImpactDetail(e.target.value)}
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-black border border-amber-500/40 text-[#171513] dark:text-white focus:outline-none focus:border-amber-500"
                    >
                      <option value="">-- Sélectionner un outil --</option>
                      {GEMINI_TOOLS.map(t => (
                        <option key={t.id} value={t.id}>{t.label}</option>
                      ))}
                    </select>
                  </div>
                )}

                {(formImpactType === 'prompt_directive' || formImpactType === 'knowledge_entry' || formImpactType === 'physical_safety_feature') && (
                  <div className="space-y-1.5 pt-1">
                    <label className="font-bold text-[#171513] dark:text-white block">
                      Détail de la consigne ou entrée mémorielle :
                    </label>
                    <input
                      type="text"
                      value={formImpactDetail}
                      onChange={(e) => setFormImpactDetail(e.target.value)}
                      placeholder={
                        formImpactType === 'prompt_directive' 
                          ? "Ex: 'Priorise les itinéraires éclairés et évite les corridors à risque'" 
                          : formImpactType === 'knowledge_entry'
                          ? "Ex: 'Protocole officiel des postes de secours communaux'"
                          : "Ex: 'Liaison directe radio de crise et géolocalisation d'urgence'"
                      }
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-black border border-amber-500/40 text-[#171513] dark:text-white focus:outline-none focus:border-amber-500"
                    />
                  </div>
                )}
              </div>

              {/* Interrupteur Décoché par défaut : Actif vs Bientôt disponible */}
              <div className="p-3.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="font-bold text-[#171513] dark:text-white block">
                    Statut Actif sur le Réseau
                  </span>
                  <span className="text-[10px] text-gray-500 block">
                    Décoché par défaut. Si non coché, la technique apparaît en "Bientôt disponible" sans risque.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={formEnabled}
                  onChange={(e) => setFormEnabled(e.target.checked)}
                  className="w-5 h-5 accent-[#D4AF37] cursor-pointer"
                />
              </div>

              {/* Sécurité Physique Flag */}
              <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <span className="font-bold text-rose-800 dark:text-rose-300 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-rose-500" />
                    Touche à la Sécurité Physique (SOS / Urgences / Danger)
                  </span>
                  <span className="text-[10px] text-[#57524D] dark:text-gray-400 block">
                    Cocher si cette compétence influe sur un signalement, une escorte ou un déclenchement vital.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={formIsPhysicalSafety}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setFormIsPhysicalSafety(checked);
                    if (checked) {
                      setFormPurchasable(false); // Interdiction immédiate si marqué sécurité
                    }
                  }}
                  className="w-5 h-5 accent-rose-600 cursor-pointer"
                />
              </div>

              {/* SECTION BOUTIQUE DE COMPÉTENCES (Point 4) */}
              {(formIsPhysicalSafety || formBranch === 'safety' || (editingNodeId && PHYSICAL_SAFETY_SKILL_IDS.has(editingNodeId))) ? (
                <div className="p-3.5 rounded-xl bg-gray-500/10 border border-gray-500/30 flex items-center gap-2.5 text-gray-500 text-xs">
                  <Lock className="w-4 h-4 shrink-0 text-gray-400" />
                  <span>
                    🚫 <strong>Vente en boutique strictement interdite :</strong> Cette compétence touche à la sécurité physique citoyenne et ne peut en aucun cas être monétisée.
                  </span>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/40 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <span className="font-bold text-[#8A6A12] dark:text-[#D4AF37] flex items-center gap-1.5">
                        <ShoppingBag className="w-4 h-4" />
                        Vendable en Boutique Citoyenne
                      </span>
                      <span className="text-[10px] text-gray-500 block">
                        Permet aux citoyens de débloquer immédiatement cette technique avec leur solde Wallet.
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      checked={formPurchasable}
                      onChange={(e) => setFormPurchasable(e.target.checked)}
                      className="w-5 h-5 accent-[#D4AF37] cursor-pointer"
                    />
                  </div>

                  {formPurchasable && (
                    <div className="space-y-1.5 pt-2 border-t border-[#E5E0D5] dark:border-gray-800">
                      <div className="flex items-center justify-between">
                        <label className="font-bold text-[#171513] dark:text-white block">
                          Tarif en Boutique (jetons) *
                        </label>
                        <span className="text-[10px] font-mono text-[#D4AF37]">Débit de la sacoche (jetons)</span>
                      </div>
                      <div className="relative">
                        <input
                          type="number"
                          min={50}
                          step={50}
                          required={formPurchasable}
                          value={formPrice}
                          onChange={(e) => setFormPrice(Math.max(50, parseInt(e.target.value) || 50))}
                          className="w-full min-h-[44px] px-3.5 pr-14 rounded-xl bg-white dark:bg-black border border-[#D4AF37] text-[#171513] dark:text-white focus:outline-none focus:ring-1 focus:ring-[#D4AF37]"
                        />
                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 font-mono font-bold text-xs text-gray-400">
                          jetons
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SECTION VERROU PARTENARIAT REQUIS (Point 2) */}
              <div className="p-3.5 rounded-xl bg-[#FAF7F0] dark:bg-black/50 border border-amber-500/40 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <span className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                      <Handshake className="w-4 h-4" />
                      Verrou Partenariat Requis
                    </span>
                    <span className="text-[10px] text-gray-500 block">
                      Empêche l'achat et le déblocage citoyen tant que le partenariat officiel n'est pas actif.
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={formPartnershipRequired}
                    onChange={(e) => setFormPartnershipRequired(e.target.checked)}
                    className="w-5 h-5 accent-amber-500 cursor-pointer"
                  />
                </div>

                {formPartnershipRequired && (
                  <div className="space-y-1.5 pt-2 border-t border-[#E5E0D5] dark:border-gray-800">
                    <label className="font-bold text-xs text-[#171513] dark:text-white block">
                      Nom du Partenaire Officiel (optionnel)
                    </label>
                    <input
                      type="text"
                      value={formPartnerName}
                      onChange={(e) => setFormPartnerName(e.target.value)}
                      placeholder="Ex: Ministère des Transports, SAMU, Police..."
                      className="w-full min-h-[44px] px-3.5 rounded-xl bg-white dark:bg-black border border-amber-500/50 text-[#171513] dark:text-white text-xs focus:outline-none focus:ring-1 focus:ring-amber-500"
                    />
                  </div>
                )}
              </div>

              {/* Boutons d'action */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E5E0D5] dark:border-gray-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="min-h-[44px] px-4 rounded-xl font-bold text-gray-500 hover:text-black dark:hover:text-white cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] px-6 rounded-xl font-bold bg-[#D4AF37] hover:bg-amber-400 text-black shadow-md transition-all cursor-pointer flex items-center gap-2 active:scale-95 disabled:opacity-50"
                >
                  <Check className="w-4 h-4 stroke-[3]" />
                  <span>{editingNodeId ? 'Enregistrer Modifications' : 'Créer la Compétence'}</span>
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* GARDE-FOU RENFORCÉ : CONFIRMATION SÉCURITÉ (Point 3.d) */}
      {/* ========================================================= */}
      {safetyWarningModalOpen && pendingSavePayload && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-[#120508] border-2 border-rose-500 rounded-3xl p-6 sm:p-7 max-w-lg w-full space-y-5 shadow-2xl text-xs font-mono">
            <div className="flex items-center gap-3 text-rose-500">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-500 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-7 h-7 text-rose-500 animate-pulse" />
              </div>
              <div>
                <h3 className="text-base font-black font-serif text-white">
                  GARDE-FOU RENFORCÉ SÉCURITÉ CITOYENNE
                </h3>
                <span className="text-[10px] text-rose-300">Responsabilité Souveraine du Fondateur</span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/30 text-rose-200 space-y-2 leading-relaxed">
              <p>
                ⚠️ <strong>ATTENTION :</strong> La compétence <strong>« {pendingSavePayload.name} »</strong> est classée comme influençant la <strong>sécurité physique</strong> (SOS, gestion des urgences ou assistance sur le terrain).
              </p>
              <p>
                En tant que Fondateur, vous confirmez que le niveau requis (Nv.{pendingSavePayload.requiredLevel}) ou son impact <strong>ne bloquera pas un citoyen en danger immédiat</strong> d'accéder aux secours élémentaires garantis par AfriSOS.
              </p>
            </div>

            <label className="flex items-start gap-3 p-3 rounded-xl bg-black/50 border border-rose-500/30 cursor-pointer">
              <input
                type="checkbox"
                checked={safetyConfirmationChecked}
                onChange={(e) => setSafetyConfirmationChecked(e.target.checked)}
                className="w-5 h-5 accent-rose-600 mt-0.5"
              />
              <span className="text-[11px] text-white">
                Je confirme explicitement sous ma responsabilité de Fondateur que ce réglage est sûr pour les citoyens sur le terrain.
              </span>
            </label>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setSafetyWarningModalOpen(false);
                  setPendingSavePayload(null);
                }}
                className="min-h-[44px] px-4 rounded-xl font-bold text-gray-400 hover:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={!safetyConfirmationChecked}
                onClick={() => {
                  if (pendingSavePayload) {
                    executeSavePayload(pendingSavePayload);
                  }
                }}
                className="min-h-[44px] px-5 rounded-xl font-black bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white shadow-lg transition-all cursor-pointer flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>Confirmer & Enregistrer</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* CONFIRMATION ÉDITION D'UNE COMPÉTENCE EXISTANTE (Point 3.e) */}
      {/* ========================================================= */}
      {confirmEditExistingModalOpen && pendingSavePayload && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white dark:bg-[#0C0F17] border-2 border-amber-500 rounded-3xl p-6 max-w-md w-full space-y-4 shadow-2xl text-xs font-mono">
            <div className="flex items-center gap-3 text-amber-500">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-base font-bold font-serif text-[#171513] dark:text-white">
                Modification d'une Compétence Existante
              </h3>
            </div>

            <p className="text-[#57524D] dark:text-gray-300 leading-relaxed">
              Vous modifiez <strong>« {pendingSavePayload.name} »</strong>. Cette mise à jour sera écrite dans Firestore <code className="text-[#D4AF37]">/raphaelSkillTree/{pendingSavePayload.id}</code> et s'appliquera immédiatement aux citoyens connectés.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmEditExistingModalOpen(false);
                  setPendingSavePayload(null);
                }}
                className="min-h-[44px] px-4 rounded-xl font-bold text-gray-500 hover:text-black dark:hover:text-white cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  if (pendingSavePayload) {
                    executeSavePayload(pendingSavePayload);
                  }
                }}
                className="min-h-[44px] px-5 rounded-xl font-black bg-amber-500 hover:bg-amber-400 text-black shadow-md transition-all cursor-pointer"
              >
                Appliquer en direct
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
