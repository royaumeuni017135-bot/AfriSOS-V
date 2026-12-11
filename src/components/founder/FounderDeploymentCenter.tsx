import React, { useState, useMemo, useEffect } from 'react';
import { 
  Rocket, 
  Search, 
  CheckCircle2, 
  Wrench, 
  Ban, 
  Eye,
  EyeOff, 
  RotateCcw, 
  Save, 
  X, 
  Globe, 
  Users, 
  UserCheck, 
  Sparkles, 
  Compass, 
  Briefcase, 
  AlertOctagon, 
  HelpCircle, 
  Server, 
  Crown,
  ChevronRight,
  ChevronDown,
  Layers,
  Info,
  Check,
  Shield,
  MessageSquare,
  Lock,
  Flag,
  History,
  Clock,
  Activity,
  AlertTriangle,
  Wallet,
  Newspaper,
  PhoneCall,
  Bell,
  Navigation,
  Smartphone,
  Flame,
  Radio,
  Sliders,
  Power,
  ArrowLeft,
  Tag,
  Trash2,
  Volume2,
  Camera,
  FastForward,
  Mic,
  RefreshCw
} from 'lucide-react';
import { collection, query, getDocs, writeBatch, doc, setDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useCountryRegistry } from '../../context/CountryRegistryContext';
import { useAuth } from '../../context/AuthContext';
import { getDisabledFonts, setDisabledFonts } from '../../utils/storage';
import { AuditLogRepository } from '../../repositories/AuditLogRepository';
import { DeploymentAuditLog } from '../../types/auditLog';
import { 
  SystemModuleConfig, 
  ModuleStatus, 
  ModuleCategory 
} from '../../types/moduleRegistry';
import { CountryConfig, CountryStatus } from '../../types/countryRegistry';
import { AppPreviewControl } from './preview/AppPreviewControl';
import { HomeStudioCenter } from './HomeStudioCenter';
import { FounderVersionsCenter } from './FounderVersionsCenter';
import { AccountTrashCenter } from './AccountTrashCenter';

const CATEGORIES: { id: ModuleCategory | 'all'; label: string; icon: any }[] = [
  { id: 'all', label: 'Toutes les catégories', icon: Layers },
  { id: 'core', label: 'Cœur & Navigation', icon: Globe },
  { id: 'safety', label: 'Sécurité & Alertes', icon: AlertOctagon },
  { id: 'intelligence', label: 'Intelligence & IA', icon: Sparkles },
  { id: 'mobility', label: 'Mobilité & Trajets', icon: Compass },
  { id: 'community', label: 'Communauté & Sentinelles', icon: Users },
  { id: 'services', label: 'Services & Dépannage', icon: Wrench },
  { id: 'business', label: 'Espace Pro & Flottes', icon: Briefcase },
  { id: 'finance', label: 'Finances & Boutique', icon: Wallet },
  { id: 'account', label: 'Profil & Citoyen', icon: UserCheck },
  { id: 'support', label: 'Assistance & Support', icon: HelpCircle },
  { id: 'system', label: 'Système & Diagnostic', icon: Server },
  { id: 'founder', label: 'Commandement Suprême', icon: Crown }
];

const MODULE_STATUS_OPTIONS: { status: ModuleStatus; label: string; desc: string; icon: any; color: string; bg: string; border: string; badge: string }[] = [
  { 
    status: 'ACTIVE', 
    label: 'Actif', 
    desc: 'Module pleinement opérationnel pour l\'ensemble des utilisateurs.',
    icon: CheckCircle2,
    color: 'text-emerald-400 light:text-emerald-700',
    bg: 'bg-emerald-500/10 light:bg-emerald-50',
    border: 'border-emerald-500/30 light:border-emerald-300',
    badge: '🟢 ACTIF'
  },
  { 
    status: 'INACTIVE', 
    label: 'Désactivé', 
    desc: 'Accès totalement bloqué aux citoyens et masqué des menus.',
    icon: Ban,
    color: 'text-rose-400 light:text-rose-700',
    bg: 'bg-rose-500/10 light:bg-rose-50',
    border: 'border-rose-500/30 light:border-rose-300',
    badge: '⚪ DÉSACTIVÉ'
  },
  { 
    status: 'MAINTENANCE', 
    label: 'En maintenance (Indisponible)', 
    desc: 'Indisponible temporairement avec affichage d\'un écran explicatif.',
    icon: Wrench,
    color: 'text-amber-400 light:text-amber-800',
    bg: 'bg-amber-500/10 light:bg-amber-50',
    border: 'border-amber-500/30 light:border-amber-300',
    badge: '🟡 INDISPONIBLE (MAINTENANCE)'
  },
  { 
    status: 'COMING_SOON', 
    label: 'Bientôt disponible (Indisponible)', 
    desc: 'Affiche un badge teaser et un écran d\'annonce de déploiement.',
    icon: Sparkles,
    color: 'text-[#D4AF37] light:text-[#8A6A12]',
    bg: 'bg-[#D4AF37]/10 light:bg-[#FFF8E7]',
    border: 'border-[#D4AF37]/30 light:border-[#D4AF37]/50',
    badge: '🟡 INDISPONIBLE (BIENTÔT)'
  },
  { 
    status: 'HIDDEN', 
    label: 'Masqué', 
    desc: 'Totalement invisible dans l\'ensemble des surfaces applicatives.',
    icon: EyeOff,
    color: 'text-gray-400 light:text-gray-600',
    bg: 'bg-gray-800/40 light:bg-gray-100',
    border: 'border-gray-700 light:border-gray-300',
    badge: '⚪ MASQUÉ'
  },
  { 
    status: 'ERROR', 
    label: 'Anomalie technique (Erreur)', 
    desc: 'Signale un incident technique critique et protège les flux.',
    icon: AlertTriangle,
    color: 'text-red-500 light:text-red-700',
    bg: 'bg-red-950/60 light:bg-red-50',
    border: 'border-red-500/50 light:border-red-300',
    badge: '🔴 ERREUR TECHNIQUE'
  }
];

const COUNTRY_STATUS_OPTIONS: { status: CountryStatus; label: string; desc: string; icon: any; color: string; bg: string; border: string; badge: string }[] = [
  { 
    status: 'ACTIVE', 
    label: 'Déployé (Actif)', 
    desc: 'Territoire ouvert, métropole et communes accessibles aux citoyens.',
    icon: CheckCircle2,
    color: 'text-emerald-400 light:text-emerald-700',
    bg: 'bg-emerald-500/10 light:bg-emerald-50',
    border: 'border-emerald-500/30 light:border-emerald-300',
    badge: '🟢 DÉPLOYÉ'
  },
  { 
    status: 'INACTIVE', 
    label: 'Désactivé', 
    desc: 'Territoire temporairement suspendu des sélections citoyennes.',
    icon: Ban,
    color: 'text-rose-400 light:text-rose-700',
    bg: 'bg-rose-500/10 light:bg-rose-50',
    border: 'border-rose-500/30 light:border-rose-300',
    badge: '⚪ DÉSACTIVÉ'
  },
  { 
    status: 'COMING_SOON', 
    label: 'En déploiement (Bientôt disponible)', 
    desc: 'Visible dans les listes avec badge Bientôt disponible.',
    icon: Sparkles,
    color: 'text-[#D4AF37] light:text-[#8A6A12]',
    bg: 'bg-[#D4AF37]/10 light:bg-[#FFF8E7]',
    border: 'border-[#D4AF37]/30 light:border-[#D4AF37]/50',
    badge: '🟡 EN DÉPLOIEMENT'
  },
  { 
    status: 'MAINTENANCE', 
    label: 'Maintenance territoriale', 
    desc: 'Opérations réseau ou mise à jour cartographique en cours.',
    icon: Wrench,
    color: 'text-amber-400 light:text-amber-800',
    bg: 'bg-amber-500/10 light:bg-amber-50',
    border: 'border-amber-500/30 light:border-amber-300',
    badge: '🟡 EN MAINTENANCE'
  },
  { 
    status: 'HIDDEN', 
    label: 'Masqué', 
    desc: 'Invisible pour les citoyens (réservé aux tests Fondateur).',
    icon: EyeOff,
    color: 'text-gray-400 light:text-gray-600',
    bg: 'bg-gray-800/40 light:bg-gray-100',
    border: 'border-gray-700 light:border-gray-300',
    badge: '⚪ MASQUÉ'
  },
  { 
    status: 'ERROR', 
    label: 'Incident territorial (Erreur)', 
    desc: 'Incident technique majeur sur les données cartographiques du pays.',
    icon: AlertTriangle,
    color: 'text-red-500 light:text-red-700',
    bg: 'bg-red-950/60 light:bg-red-50',
    border: 'border-red-500/50 light:border-red-300',
    badge: '🔴 INCIDENT TECHNIQUE'
  }
];

// Helper to get module icon
const getModuleIcon = (id: string, category: string) => {
  switch (id) {
    case 'home': return Globe;
    case 'map': return Compass;
    case 'report': return AlertOctagon;
    case 'alerts': return Bell;
    case 'sentinel': return Shield;
    case 'intelligence': return Sparkles;
    case 'copilot': return Sparkles;
    case 'trip_protection': return Navigation;
    case 'family': return Users;
    case 'services': return Wrench;
    case 'explore': return Compass;
    case 'publications': return Newspaper;
    case 'inbox': return MessageSquare;
    case 'wallet': return Wallet;
    case 'pro_dashboard': return Briefcase;
    case 'support': return HelpCircle;
    case 'support_chat': return MessageSquare;
    case 'about': return Users;
    case 'settings': return Sliders;
    case 'pwa_diagnostic': return Smartphone;
    case 'founder_throne': return Crown;
    case 'drawer_menu_content': return Layers;
    case 'drawer_security_vigilance': return Shield;
    case 'drawer_discovery_services': return Compass;
    case 'drawer_my_space_offers': return Wallet;
    case 'drawer_app_support': return HelpCircle;
    default:
      if (category === 'safety') return AlertOctagon;
      if (category === 'intelligence') return Sparkles;
      if (category === 'community') return Users;
      if (category === 'services') return Wrench;
      if (category === 'finance') return Wallet;
      return Layers;
  }
};

interface ConfirmationDialogState {
  isOpen: boolean;
  title: string;
  message: string;
  warning?: string;
  confirmLabel: string;
  confirmVariant: 'primary' | 'danger' | 'warning' | 'success';
  onConfirm: () => Promise<void>;
}

interface FounderDeploymentCenterProps {
  initialCenterTab?: 'home_studio' | 'preview' | 'sidebar_menu' | 'modules' | 'countries' | 'fonts' | 'versions' | 'audit' | 'trash';
  onBack?: () => void;
}

const DRAWER_GROUP_MODULES = [
  {
    id: 'drawer_security_vigilance',
    name: 'Sécurité et vigilance',
    desc: 'Module parent des sous-modules de sécurité et vigilance du menu latéral.',
    icon: Shield
  },
  {
    id: 'drawer_discovery_services',
    name: 'Découvertes et services',
    desc: 'Module parent des sous-modules de découvertes et services du menu latéral.',
    icon: Compass
  },
  {
    id: 'drawer_my_space_offers',
    name: 'Mon espace et offres',
    desc: 'Module parent des sous-modules de mon espace et offres du menu latéral.',
    icon: Wallet
  },
  {
    id: 'drawer_app_support',
    name: 'Application et support',
    desc: 'Module parent des sous-modules d\'application et support du menu latéral.',
    icon: HelpCircle
  }
] as const;

export const FounderDeploymentCenter: React.FC<FounderDeploymentCenterProps> = ({
  initialCenterTab = 'preview',
  onBack
}) => {
  const { 
    modulesList, 
    stats, 
    getModule,
    updateModule, 
    activateModule,
    deactivateModule,
    resetModule, 
    resetAllModules,
    isSuperFounder,
    getParentModule,
    getChildModules
  } = useModuleRegistry();

  const {
    countriesList,
    updateCountry,
    resetCountry
  } = useCountryRegistry();

  const { firebaseUser, user, raphaelConfig, updateRaphaelConfig } = useAuth();
  const currentEmail = (firebaseUser?.email || user?.email || '').toLowerCase().trim();

  // Tabs
  const [activeCenterTab, setActiveCenterTab] = useState<'home_studio' | 'preview' | 'sidebar_menu' | 'modules' | 'countries' | 'fonts' | 'versions' | 'audit' | 'trash'>(initialCenterTab);
  const [disabledFonts, setDisabledFontsState] = useState<string[]>(getDisabledFonts());

  useEffect(() => {
    if (!db) return;
    try {
      const docRef = doc(db, 'systemConfig', 'fonts');
      const unsubscribe = onSnapshot(docRef, (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          const list = Array.isArray(data?.disabledFonts) ? data.disabledFonts : [];
          setDisabledFontsState(list);
          setDisabledFonts(list); // Sync local storage fallback
        }
      }, (err) => {
        console.warn('[FounderDeploymentCenter] System fonts listener notice:', err?.message || err);
      });
      return () => unsubscribe();
    } catch (error) {
      console.error('[FounderDeploymentCenter] Error listening to system fonts:', error);
    }
  }, []);

  // Raphael AI advanced config open state
  const [isRaphaelConfigOpen, setIsRaphaelConfigOpen] = useState(false);
  const [isWipingConversations, setIsWipingConversations] = useState(false);

  useEffect(() => {
    if (initialCenterTab) {
      setActiveCenterTab(initialCenterTab);
    }
  }, [initialCenterTab]);

  const handleToggleRaphaelSetting = async (key: string, value: boolean) => {
    try {
      await updateRaphaelConfig({ [key]: value });
      setToastMessage({ 
        text: `Réglage Raphaël "${key}" mis à jour avec succès.`, 
        type: 'success' 
      });
      setTimeout(() => setToastMessage(null), 3000);
    } catch (error) {
      setToastMessage({ text: 'Erreur lors de la mise à jour du réglage Raphaël.', type: 'error' });
    }
  };

  const handleWipeAllConversations = async () => {
    promptConfirmation({
      title: "VIDER TOUTES LES CONVERSATIONS ?",
      message: "Cette action supprimera DÉFINITIVEMENT tous les échanges de tous les citoyens avec Raphaël AI.",
      warning: "Portée : Tous les logs d'interaction stockés dans Firestore (collection 'raphael_logs'). Cette opération est irréversible.",
      confirmLabel: "EFFACER TOUT DÉFINITIVEMENT",
      confirmVariant: "danger",
      action: async () => {
        setIsWipingConversations(true);
        try {
          const q = query(collection(db, 'raphael_logs'));
          const snap = await getDocs(q);
          
          if (snap.empty) {
            showToast('Aucune conversation à supprimer.', 'info');
            setIsWipingConversations(false);
            return;
          }

          const batch = writeBatch(db);
          snap.docs.forEach((doc) => {
            batch.delete(doc.ref);
          });
          await batch.commit();
          
          showToast(`${snap.size} interactions Raphaël ont été effacées de la base de données.`, 'success');
        } catch (error) {
          console.error('[FounderDeploymentCenter] Error wiping conversations:', error);
          showToast('Erreur lors de la suppression des conversations.', 'error');
        } finally {
          setIsWipingConversations(false);
        }
      }
    });
  };
  const handleToggleFontStatus = async (fontId: string) => {
    const current = disabledFonts;
    let updated: string[];
    if (current.includes(fontId)) {
      updated = current.filter(id => id !== fontId);
    } else {
      updated = [...current, fontId];
    }
    try {
      if (db) {
        const docRef = doc(db, 'systemConfig', 'fonts');
        await setDoc(docRef, { disabledFonts: updated }, { merge: true });
      }
      setDisabledFonts(updated);
      setDisabledFontsState(updated);
      setToastMessage({ text: `Police ${fontId} ${updated.includes(fontId) ? 'désactivée' : 'activée'} avec succès`, type: 'success' });
    } catch (error) {
      console.error('[FounderDeploymentCenter] Error toggling font status:', error);
      setToastMessage({ text: 'Erreur lors de la mise à jour sur Firestore', type: 'error' });
    }
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Modules Filter & Search
  const [moduleSearch, setModuleSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ModuleCategory | 'all'>('all');
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('all');

  // Country Filter & Search
  const [countrySearch, setCountrySearch] = useState('');
  const [selectedCountryStatusFilter, setSelectedCountryStatusFilter] = useState<string>('all');

  // Accordion open states
  const [openModuleId, setOpenModuleId] = useState<string | null>(null);
  const [openCountryCode, setOpenCountryCode] = useState<string | null>(null);

  // Pop-up modal selected states
  const [selectedModuleForModal, setSelectedModuleForModal] = useState<SystemModuleConfig | null>(null);
  const [selectedCountryForModal, setSelectedCountryForModal] = useState<CountryConfig | null>(null);

  // Navigation history stack for nested module view (sub-modules)
  const [moduleNavStack, setModuleNavStack] = useState<SystemModuleConfig[]>([]);

  // Sync moduleNavStack when selectedModuleForModal opens or closes
  useEffect(() => {
    if (selectedModuleForModal) {
      setModuleNavStack([selectedModuleForModal]);
    } else {
      setModuleNavStack([]);
    }
  }, [selectedModuleForModal]);

  // Compute active module being displayed inside the modal
  const activeModalModule = useMemo(() => {
    if (moduleNavStack.length > 0) {
      const currentStackItem = moduleNavStack[moduleNavStack.length - 1];
      return modulesList.find(m => m.id === currentStackItem.id) || currentStackItem;
    }
    return selectedModuleForModal;
  }, [moduleNavStack, selectedModuleForModal, modulesList]);

  // Local draft configs
  const [moduleDrafts, setModuleDrafts] = useState<Record<string, SystemModuleConfig>>({});
  const [countryDrafts, setCountryDrafts] = useState<Record<string, CountryConfig>>({});

  // Loading / Saving indicators
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);

  // Audit Logs state
  const [auditLogs, setAuditLogs] = useState<DeploymentAuditLog[]>([]);

  // Confirmation Modal state
  const [confirmDialog, setConfirmDialog] = useState<ConfirmationDialogState>({
    isOpen: false,
    title: '',
    message: '',
    confirmLabel: 'Confirmer',
    confirmVariant: 'primary',
    onConfirm: async () => {}
  });

  // Subscribe to audit logs
  useEffect(() => {
    const unsubscribe = AuditLogRepository.subscribeRecentLogs((logs) => {
      setAuditLogs(logs);
    }, 40);
    return () => unsubscribe();
  }, []);

  // Show Toast
  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  // Toggle Module accordion
  const toggleModuleAccordion = (mod: SystemModuleConfig) => {
    if (openModuleId === mod.id) {
      setOpenModuleId(null);
    } else {
      setOpenModuleId(mod.id);
      if (!moduleDrafts[mod.id]) {
        setModuleDrafts(prev => ({ ...prev, [mod.id]: { ...mod } }));
      }
    }
  };

  // Toggle Country accordion
  const toggleCountryAccordion = (country: CountryConfig) => {
    if (openCountryCode === country.code) {
      setOpenCountryCode(null);
    } else {
      setOpenCountryCode(country.code);
      if (!countryDrafts[country.code]) {
        setCountryDrafts(prev => ({ ...prev, [country.code]: { ...country } }));
      }
    }
  };

  // 1. Request Confirmation Helper
  const promptConfirmation = (options: {
    title: string;
    message: string;
    warning?: string;
    confirmLabel?: string;
    confirmVariant?: 'primary' | 'danger' | 'warning' | 'success';
    action: () => Promise<void>;
  }) => {
    setConfirmDialog({
      isOpen: true,
      title: options.title,
      message: options.message,
      warning: options.warning,
      confirmLabel: options.confirmLabel || 'CONFIRMER L\'ACTION',
      confirmVariant: options.confirmVariant || 'primary',
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        await options.action();
      }
    });
  };

  // 2. Quick Status Change with Confirmation for Module
  const handleQuickModuleStatusChange = (mod: SystemModuleConfig, targetStatus: ModuleStatus) => {
    if (!isSuperFounder) {
      showToast('Accès restreint au Super Fondateur (SUPREME_FOUNDER)', 'error');
      return;
    }

    const statusObj = MODULE_STATUS_OPTIONS.find(o => o.status === targetStatus);
    const isDeactivation = targetStatus === 'INACTIVE' || targetStatus === 'HIDDEN';
    const isActivation = targetStatus === 'ACTIVE';

    let title = `Modifier l'état du module ${mod.name} ?`;
    let message = `Passage à l'état : ${statusObj?.label || targetStatus}.`;
    let warning: string | undefined = undefined;
    let variant: 'primary' | 'danger' | 'warning' | 'success' = 'primary';

    if (isDeactivation) {
      title = `Désactiver le module "${mod.name}" pour les utilisateurs ?`;
      message = `Ce module sera instantanément bloqué et masqué pour l'ensemble des citoyens AfriSOS.`;
      warning = `En tant que Super Fondateur, vous conserverez l'accès de contrôle en mode inspection.`;
      variant = 'danger';
    } else if (isActivation) {
      title = `Activer le module "${mod.name}" pour tous les utilisateurs ?`;
      message = `Le module redeviendra pleinement accessible et visible sur les surfaces autorisées (Nav, Drawer, Accueil).`;
      variant = 'success';
    } else if (targetStatus === 'MAINTENANCE') {
      title = `Placer "${mod.name}" en maintenance technique ?`;
      message = `Les citoyens accédant à ce module verront un écran de maintenance avec le message configuré.`;
      variant = 'warning';
    } else if (targetStatus === 'ERROR') {
      title = `Déclarer un incident technique sur "${mod.name}" ?`;
      message = `Le module affichera un écran d'alerte rouge informant les citoyens d'une intervention technique en cours.`;
      variant = 'danger';
    }

    promptConfirmation({
      title,
      message,
      warning,
      confirmVariant: variant,
      confirmLabel: isDeactivation ? 'DÉSACTIVER' : isActivation ? 'ACTIVER' : 'CONFIRMER LE CHANGEMENT',
      action: async () => {
        try {
          setSavingId(mod.id);
          const targetVisibility = targetStatus === 'ACTIVE' || targetStatus === 'COMING_SOON' || targetStatus === 'MAINTENANCE';
          const success = await updateModule(mod.id, { 
            status: targetStatus,
            isCitizenVisible: targetVisibility
          });
          if ((success as any)?.success) {
            setModuleDrafts(prev => ({
              ...prev,
              [mod.id]: { ...(prev[mod.id] || mod), status: targetStatus, isCitizenVisible: targetVisibility }
            }));
            showToast(`Module "${mod.name}" passé à : ${statusObj?.label || targetStatus}`, 'success');
          } else {
            showToast((success as any)?.error || `Erreur lors de la mise à jour`, 'error');
          }
        } catch (err) {
          console.error(err);
          showToast(`Échec de l'opération`, 'error');
        } finally {
          setSavingId(null);
        }
      }
    });
  };

  // 3. Save full Module Draft
  const handleSaveModuleDraft = async (mod: SystemModuleConfig) => {
    if (!isSuperFounder) {
      showToast('Accès restreint au Super Fondateur', 'error');
      return;
    }

    const draft = moduleDrafts[mod.id] || mod;

    promptConfirmation({
      title: `Enregistrer la configuration de "${draft.name}" ?`,
      message: `Toutes les modifications (statut: ${draft.status}, visibilités surfaces, messages) seront appliquées en temps réel sur la plateforme.`,
      confirmVariant: 'primary',
      confirmLabel: 'ENREGISTRER LA CONFIGURATION',
      action: async () => {
        try {
          setSavingId(mod.id);
          const success = await updateModule(mod.id, draft);
          if ((success as any)?.success) {
            showToast(`Configuration du module "${draft.name}" enregistrée !`, 'success');
          } else {
            showToast((success as any)?.error || `Erreur lors de l'enregistrement`, 'error');
          }
        } catch (err) {
          console.error(err);
          showToast(`Échec de la sauvegarde`, 'error');
        } finally {
          setSavingId(null);
        }
      }
    });
  };

  // 4. Reset Module to default
  const handleResetModule = (mod: SystemModuleConfig) => {
    if (!isSuperFounder) {
      showToast('Accès restreint au Super Fondateur', 'error');
      return;
    }

    promptConfirmation({
      title: `Réinitialiser "${mod.name}" aux valeurs canoniques ?`,
      message: `Les visibilités, messages personnalisés et statuts seront restaurés selon la configuration source de l'application.`,
      confirmVariant: 'warning',
      confirmLabel: 'RÉINITIALISER LE MODULE',
      action: async () => {
        try {
          setSavingId(mod.id);
          const success = await resetModule(mod.id);
          if (success) {
            setModuleDrafts(prev => {
              const updated = { ...prev };
              delete updated[mod.id];
              return updated;
            });
            showToast(`Module "${mod.name}" réinitialisé aux valeurs canoniques`, 'success');
          }
        } finally {
          setSavingId(null);
        }
      }
    });
  };

  // 4.b Toggle Citizen Visibility for Module (Independent from Operational Status)
  const handleToggleModuleVisibility = (mod: SystemModuleConfig, targetVisibility: boolean) => {
    if (!isSuperFounder) {
      showToast('Accès restreint au Super Fondateur', 'error');
      return;
    }

    const title = targetVisibility
      ? `Afficher le module "${mod.name}" aux citoyens ?`
      : `Masquer le module "${mod.name}" aux citoyens ?`;

    const message = targetVisibility
      ? `Le module redeviendra immédiatement visible pour les citoyens sur les surfaces autorisées (navigation, tiroir, accueil, explorer).`
      : `Le module sera totalement retiré des interfaces citoyennes sans laisser d'espace vide ni bouton fantôme. Il reste accessible dans le Trône du Fondateur.`;

    promptConfirmation({
      title,
      message,
      confirmVariant: targetVisibility ? 'success' : 'warning',
      confirmLabel: targetVisibility ? 'AFFICHER LE MODULE' : 'MASQUER LE MODULE',
      action: async () => {
        try {
          setSavingId(mod.id);
          const success = await updateModule(mod.id, { isCitizenVisible: targetVisibility });
          if ((success as any)?.success) {
            setModuleDrafts(prev => ({
              ...prev,
              [mod.id]: {
                ...(prev[mod.id] || mod),
                isCitizenVisible: targetVisibility
              }
            }));
            showToast(
              `Visibilité de "${mod.name}" : ${targetVisibility ? 'AFFICHÉ' : 'MASQUÉ'}`,
              'success'
            );
          } else {
            showToast('Erreur lors de la mise à jour de la visibilité', 'error');
          }
        } catch (err) {
          console.error(err);
          showToast('Échec de l\'opération', 'error');
        } finally {
          setSavingId(null);
        }
      }
    });
  };

  // 5. Quick Status Change with Confirmation for Country
  const handleQuickCountryStatusChange = (country: CountryConfig, targetStatus: CountryStatus) => {
    if (!isSuperFounder) {
      showToast('Accès restreint au Super Fondateur', 'error');
      return;
    }

    const statusObj = COUNTRY_STATUS_OPTIONS.find(o => o.status === targetStatus);
    const isDeactivation = targetStatus === 'INACTIVE' || targetStatus === 'HIDDEN';
    const isActivation = targetStatus === 'ACTIVE';

    let title = `Modifier le statut du territoire ${country.name} (${country.flag}) ?`;
    let message = `Passage à l'état : ${statusObj?.label || targetStatus}.`;
    let warning: string | undefined = undefined;
    let variant: 'primary' | 'danger' | 'warning' | 'success' = 'primary';

    if (isDeactivation) {
      title = `Désactiver le territoire ${country.name} (${country.flag}) ?`;
      message = `Les citoyens ne pourront plus sélectionner ce pays dans le sélecteur d'accueil ni créer de signalements.`;
      variant = 'danger';
    } else if (isActivation) {
      title = `Ouvrir le déploiement opérationnel pour ${country.name} (${country.flag}) ?`;
      message = `Ce territoire sera actif et sélectionnable pour l'ensemble des citoyens avec ses métropoles associées.`;
      variant = 'success';
    }

    promptConfirmation({
      title,
      message,
      warning,
      confirmVariant: variant,
      confirmLabel: isDeactivation ? 'DÉSACTIVER LE TERRITOIRE' : isActivation ? 'DÉPLOYER LE TERRITOIRE' : 'CONFIRMER',
      action: async () => {
        try {
          setSavingId(country.code);
          const success = await updateCountry(country.code, { status: targetStatus });
          if (success) {
            setCountryDrafts(prev => ({
              ...prev,
              [country.code]: { ...(prev[country.code] || country), status: targetStatus }
            }));
            showToast(`Territoire "${country.name}" passé à : ${statusObj?.label || targetStatus}`, 'success');
          } else {
            showToast(`Erreur lors de la mise à jour`, 'error');
          }
        } catch (err) {
          console.error(err);
          showToast(`Échec de l'opération`, 'error');
        } finally {
          setSavingId(null);
        }
      }
    });
  };

  // 5.b Toggle Citizen Visibility for Country (Independent from Operational Status)
  const handleToggleCountryVisibility = (country: CountryConfig, targetVisibility: boolean) => {
    if (!isSuperFounder) {
      showToast('Accès restreint au Super Fondateur', 'error');
      return;
    }

    const title = targetVisibility
      ? `Afficher le territoire ${country.name} (${country.flag}) aux citoyens ?`
      : `Masquer le territoire ${country.name} (${country.flag}) aux citoyens ?`;

    const message = targetVisibility
      ? `Le territoire apparaîtra dans le sélecteur de pays pour l'ensemble des citoyens non-fondateurs.`
      : `Le territoire sera totalement retiré des sélecteurs pour tous les citoyens non-fondateurs, sans espace vide ni bouton résiduel.`;

    promptConfirmation({
      title,
      message,
      confirmVariant: targetVisibility ? 'success' : 'warning',
      confirmLabel: targetVisibility ? 'AFFICHER LE TERRITOIRE' : 'MASQUER LE TERRITOIRE',
      action: async () => {
        try {
          setSavingId(country.code);
          const success = await updateCountry(country.code, { isCitizenVisible: targetVisibility });
          if (success) {
            setCountryDrafts(prev => ({
              ...prev,
              [country.code]: {
                ...(prev[country.code] || country),
                isCitizenVisible: targetVisibility
              }
            }));
            showToast(
              `Visibilité de "${country.name}" mise à jour : ${targetVisibility ? 'AFFICHÉ' : 'MASQUÉ'}`,
              'success'
            );
          } else {
            showToast('Erreur lors de la mise à jour de la visibilité', 'error');
          }
        } catch (err) {
          console.error(err);
          showToast('Échec de l\'opération', 'error');
        } finally {
          setSavingId(null);
        }
      }
    });
  };

  // 6. Save full Country Draft
  const handleSaveCountryDraft = async (country: CountryConfig) => {
    if (!isSuperFounder) {
      showToast('Accès restreint au Super Fondateur', 'error');
      return;
    }

    const draft = countryDrafts[country.code] || country;

    promptConfirmation({
      title: `Enregistrer le territoire ${draft.name} (${draft.flag}) ?`,
      message: `Statut: ${draft.status}. Les badges et messages d'annonces territoriales seront synchronisés.`,
      confirmVariant: 'primary',
      confirmLabel: 'ENREGISTRER LE TERRITOIRE',
      action: async () => {
        try {
          setSavingId(country.code);
          const success = await updateCountry(country.code, draft);
          if (success) {
            showToast(`Territoire ${draft.name} mis à jour avec succès !`, 'success');
          } else {
            showToast(`Erreur lors de l'enregistrement`, 'error');
          }
        } catch (err) {
          console.error(err);
          showToast(`Échec de la sauvegarde`, 'error');
        } finally {
          setSavingId(null);
        }
      }
    });
  };

  // 7. Reset Country to default
  const handleResetCountry = (country: CountryConfig) => {
    if (!isSuperFounder) {
      showToast('Accès restreint au Super Fondateur', 'error');
      return;
    }

    promptConfirmation({
      title: `Réinitialiser ${country.name} (${country.flag}) aux valeurs initiales ?`,
      message: `Le statut et les messages du pays seront réinitialisés selon la configuration par défaut.`,
      confirmVariant: 'warning',
      confirmLabel: 'RÉINITIALISER LE PAYS',
      action: async () => {
        try {
          setSavingId(country.code);
          const success = await resetCountry(country.code);
          if (success) {
            setCountryDrafts(prev => {
              const updated = { ...prev };
              delete updated[country.code];
              return updated;
            });
            showToast(`Territoire ${country.name} réinitialisé`, 'success');
          }
        } finally {
          setSavingId(null);
        }
      }
    });
  };

  // 8. Filtered Modules list
  // Seuls les modules « racine » sont listés (les autres sont dans leur carte parent). La recherche et le filtre de statut
  // regardent aussi les modules à l'intérieur : un module caché dans un parent fait apparaître ce parent.
  const filteredModules = useMemo(() => {
    const q = moduleSearch.toLowerCase();
    const byId = new Map(modulesList.map((m) => [m.id, m] as const));
    const rootOf = (m: (typeof modulesList)[number]) => {
      let cur = m; let guard = 0;
      while (cur.parentId && byId.get(cur.parentId) && guard++ < 10) cur = byId.get(cur.parentId)!;
      return cur.id;
    };
    const textMatch = (m: (typeof modulesList)[number]) =>
      m.name.toLowerCase().includes(q) || m.id.toLowerCase().includes(q) ||
      m.shortDescription.toLowerCase().includes(q) || m.route.toLowerCase().includes(q);
    const statusMatch = (m: (typeof modulesList)[number]) => {
      if (selectedStatusFilter === 'active') return m.status === 'ACTIVE';
      if (selectedStatusFilter === 'inactive') return m.status === 'INACTIVE';
      if (selectedStatusFilter === 'maintenance') return m.status === 'MAINTENANCE';
      if (selectedStatusFilter === 'coming_soon') return m.status === 'COMING_SOON';
      if (selectedStatusFilter === 'hidden') return m.status === 'HIDDEN' || m.isCitizenVisible === false;
      if (selectedStatusFilter === 'visible') return m.status !== 'HIDDEN' && m.isCitizenVisible !== false;
      if (selectedStatusFilter === 'error') return m.status === 'ERROR';
      return true;
    };
    const groups = new Map<string, (typeof modulesList)[number][]>();
    modulesList.forEach((m) => { const r = rootOf(m); const a = groups.get(r) || []; a.push(m); groups.set(r, a); });
    return modulesList.filter((m) => {
      const isParent = !m.parentId && !m.isSubFeature;
      if (!isParent) return false;
      const matchesCat = selectedCategory === 'all' || m.category === selectedCategory;
      const family = groups.get(m.id) || [m];
      return matchesCat && family.some((x) => textMatch(x) && statusMatch(x));
    });
  }, [modulesList, moduleSearch, selectedCategory, selectedStatusFilter]);

  // 9. Filtered Countries list
  const filteredCountries = useMemo(() => {
    return countriesList.filter((c) => {
      const matchesSearch = 
        c.name.toLowerCase().includes(countrySearch.toLowerCase()) ||
        c.code.toLowerCase().includes(countrySearch.toLowerCase()) ||
        c.phoneCode.includes(countrySearch);

      let matchesStatus = true;
      if (selectedCountryStatusFilter === 'active') matchesStatus = c.status === 'ACTIVE';
      else if (selectedCountryStatusFilter === 'inactive') matchesStatus = c.status === 'INACTIVE';
      else if (selectedCountryStatusFilter === 'coming_soon') matchesStatus = c.status === 'COMING_SOON';
      else if (selectedCountryStatusFilter === 'maintenance') matchesStatus = c.status === 'MAINTENANCE';
      else if (selectedCountryStatusFilter === 'error') matchesStatus = c.status === 'ERROR';

      return matchesSearch && matchesStatus;
    });
  }, [countriesList, countrySearch, selectedCountryStatusFilter]);

  // Status Badge Component for Module
  const getModuleStatusBadge = (status: ModuleStatus) => {
    const opt = MODULE_STATUS_OPTIONS.find(o => o.status === status) || MODULE_STATUS_OPTIONS[0];
    const Icon = opt.icon;
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-black border uppercase tracking-wider ${opt.bg} ${opt.color} ${opt.border}`}>
        <Icon className="w-3 h-3" />
        <span>{opt.label}</span>
      </span>
    );
  };

  // Status Badge Component for Country
  const getCountryStatusBadge = (status: CountryStatus) => {
    const opt = COUNTRY_STATUS_OPTIONS.find(o => o.status === status) || COUNTRY_STATUS_OPTIONS[0];
    const Icon = opt.icon;
    return (
      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-mono font-black border uppercase tracking-wider ${opt.bg} ${opt.color} ${opt.border}`}>
        <Icon className="w-3 h-3" />
        <span>{opt.label}</span>
      </span>
    );
  };

  return (
    <div className="space-y-4 text-[#171513] dark:text-white pb-28">
      
      {/* 1. TOAST FEEDBACK NOTIFICATION */}
      {toastMessage && (
        <div className={`fixed top-4 right-4 left-4 z-50 p-3.5 rounded-2xl border shadow-2xl flex items-center justify-between gap-3 text-xs font-bold animate-in slide-in-from-top duration-300 max-w-md mx-auto ${
          toastMessage.type === 'success' ? 'bg-emerald-950/90 border-emerald-500 text-emerald-200' :
          toastMessage.type === 'error' ? 'bg-rose-950/90 border-rose-500 text-rose-200' :
          'bg-blue-950/90 border-blue-500 text-blue-200'
        }`}>
          <div className="flex items-center gap-2">
            {toastMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> : <AlertOctagon className="w-4 h-4 text-rose-400 shrink-0" />}
            <span>{toastMessage.text}</span>
          </div>
          <button onClick={() => setToastMessage(null)} className="p-1 hover:opacity-80">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 2. CONFIRMATION MODAL (ANDROID-FIRST BOTTOM-SHEET / MODAL) */}
      {confirmDialog.isOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div 
            className="w-full max-w-lg bg-[#0A0D18] light:bg-[#FFFFFF] border-2 border-[#D4AF37]/50 rounded-3xl p-5 shadow-2xl space-y-4 animate-in slide-in-from-bottom duration-200 text-[#171513] dark:text-white"
            role="dialog"
            aria-modal="true"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className={`p-2.5 rounded-2xl ${
                  confirmDialog.confirmVariant === 'danger' ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40' :
                  confirmDialog.confirmVariant === 'warning' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
                  confirmDialog.confirmVariant === 'success' ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40' :
                  'bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40'
                }`}>
                  <Power className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[10px] font-mono font-black uppercase text-[#D4AF37] tracking-wider block">
                    Confirmation Souveraine Requise
                  </span>
                  <h3 className="text-sm font-black font-serif text-[#171513] dark:text-white">
                    {confirmDialog.title}
                  </h3>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
                className="p-2 rounded-xl bg-[#F5F2EB] dark:bg-white/5 text-gray-400 hover:text-[#171513] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border-[#E5E0D5] dark:border-gray-800 space-y-2 text-xs">
              <p className="text-[#4A453E] dark:text-gray-300 leading-relaxed">
                {confirmDialog.message}
              </p>
              {confirmDialog.warning && (
                <div className="flex items-start gap-2 text-[11px] text-[#D4AF37] pt-1">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{confirmDialog.warning}</span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
                className="flex-1 py-3 px-4 rounded-2xl bg-[#F5F2EB] dark:bg-white/5 border-[#E5E0D5] dark:border-white/10 text-xs font-mono font-bold text-[#6B6661] dark:text-gray-300 hover:bg-white/10 min-h-[44px]"
              >
                ANNULER
              </button>

              <button
                type="button"
                onClick={() => confirmDialog.onConfirm()}
                className={`flex-1 py-3 px-4 rounded-2xl text-xs font-mono font-black tracking-wider uppercase flex items-center justify-center gap-2 shadow-lg min-h-[44px] ${
                  confirmDialog.confirmVariant === 'danger'
                    ? 'bg-gradient-to-r from-rose-600 to-red-600 text-white shadow-rose-900/40'
                    : confirmDialog.confirmVariant === 'warning'
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-black shadow-amber-900/40'
                    : confirmDialog.confirmVariant === 'success'
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-black shadow-emerald-900/40'
                    : 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black shadow-[#D4AF37]/30'
                }`}
              >
                <Check className="w-4 h-4" />
                <span>{confirmDialog.confirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. HERO OVERVIEW HEADER & STATS */}
      <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-b from-[#FAF7F0] via-white to-white dark:from-[#101426] dark:via-[#0A0D18] dark:to-[#080B12] border border-[#E5E0D5] dark:border-[#D4AF37]/40 shadow-sm dark:shadow-xl space-y-4 transition-colors">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#8A6A12] dark:text-[#D4AF37]">
                <Crown className="w-4 h-4" />
              </div>
              <span className="text-[11px] font-mono font-black uppercase text-[#8A6A12] dark:text-[#D4AF37] tracking-wider">
                Console Souveraine de Commandement
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-black font-serif text-[#171513] dark:text-white">
              Centre de Déploiement & Registre Opérationnel
            </h2>
            <p className="text-xs text-[#57524D] dark:text-gray-400 leading-relaxed max-w-2xl">
              Contrôle granulaire et temps réel de l'activation des modules AfriSOS, déploiement des pays et traçabilité immuable des actions.
            </p>
          </div>

          <div className="hidden sm:flex flex-col items-end shrink-0 space-y-1">
            <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400">État de synchronisation :</span>
            <span className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${
              savingId 
                ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border-amber-500/40 animate-pulse' 
                : 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/40'
            }`}>
              {savingId ? '🔄 Synchronisation...' : '🟢 Synchronisé (Firestore)'}
            </span>
          </div>
        </div>

        {/* STATS CHIPS BAR */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-[#E5E0D5] dark:border-gray-800/80">
          <div className="p-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Actifs</span>
            </div>
            <span className="text-sm font-mono font-black text-emerald-800 dark:text-emerald-300">{stats.active}</span>
          </div>

          <div className="p-2.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-rose-700 dark:text-rose-400">
              <Ban className="w-3.5 h-3.5" />
              <span>Désactivés</span>
            </div>
            <span className="text-sm font-mono font-black text-rose-800 dark:text-rose-300">{stats.inactive}</span>
          </div>

          <div className="p-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-amber-700 dark:text-amber-400">
              <Wrench className="w-3.5 h-3.5" />
              <span>Maintenance</span>
            </div>
            <span className="text-sm font-mono font-black text-amber-800 dark:text-amber-300">{stats.maintenance}</span>
          </div>

          <div className="p-2.5 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-[#8A6A12] dark:text-[#D4AF37]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Bientôt</span>
            </div>
            <span className="text-sm font-mono font-black text-[#8A6A12] dark:text-[#FFE58F]">{stats.comingSoon}</span>
          </div>

          <div className="p-2.5 rounded-2xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-between col-span-2 sm:col-span-1">
            <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-blue-700 dark:text-blue-400">
              <Globe className="w-3.5 h-3.5" />
              <span>Territoires</span>
            </div>
            <span className="text-sm font-mono font-black text-blue-800 dark:text-blue-300">{countriesList.length}</span>
          </div>
        </div>
      </div>

      {/* 4. TABS NAVIGATION */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-[#FAF7F0] dark:bg-[#0A0D18] border border-[#E5E0D5] dark:border-gray-800/80 pb-1 sm:pb-1.5 shadow-2xs transition-colors">
        <button
          type="button"
          onClick={() => setActiveCenterTab('home_studio')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all min-h-[44px] shrink-0 sm:shrink ${
            activeCenterTab === 'home_studio'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-[#57524D] hover:text-[#171513] dark:text-gray-400 dark:hover:text-white'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>Studio de l'Accueil</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCenterTab('preview')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all min-h-[44px] shrink-0 sm:shrink ${
            activeCenterTab === 'preview'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-[#57524D] hover:text-[#171513] dark:text-gray-400 dark:hover:text-white'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>APP — Aperçu & Contrôle</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCenterTab('sidebar_menu')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all min-h-[44px] shrink-0 sm:shrink ${
            activeCenterTab === 'sidebar_menu'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-[#57524D] hover:text-[#171513] dark:text-gray-400 dark:hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Contenu du menu latéral</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCenterTab('modules')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all min-h-[44px] shrink-0 sm:shrink ${
            activeCenterTab === 'modules'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-[#57524D] hover:text-[#171513] dark:text-gray-400 dark:hover:text-white'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Modules Système ({modulesList.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCenterTab('countries')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all min-h-[44px] shrink-0 sm:shrink ${
            activeCenterTab === 'countries'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-gray-400 hover:text-white light:text-[#6B6661] light:hover:text-[#171513]'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span>Territoires & Pays ({countriesList.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCenterTab('fonts')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all min-h-[44px] shrink-0 sm:shrink ${
            activeCenterTab === 'fonts'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-gray-400 hover:text-white light:text-[#6B6661] light:hover:text-[#171513]'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Polices</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCenterTab('versions')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all min-h-[44px] shrink-0 sm:shrink ${
            activeCenterTab === 'versions'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-gray-400 hover:text-white light:text-[#6B6661] light:hover:text-[#171513]'
          }`}
        >
          <Tag className="w-4 h-4" />
          <span>Versions (8)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCenterTab('audit')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all min-h-[44px] shrink-0 sm:shrink ${
            activeCenterTab === 'audit'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-gray-400 hover:text-white light:text-[#6B6661] light:hover:text-[#171513]'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Journal ({auditLogs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCenterTab('trash')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all min-h-[44px] shrink-0 sm:shrink ${
            activeCenterTab === 'trash'
              ? 'bg-red-600 text-white shadow-md'
              : 'text-red-500 hover:text-red-400 light:text-red-700 light:hover:text-red-800 bg-red-500/10 border border-red-500/20'
          }`}
        >
          <Trash2 className="w-4 h-4" />
          <span>Corbeille Comptes</span>
        </button>
      </div>

      {/* ========================================================================= */}
      {/* SECTION : STUDIO DE L'ACCUEIL (RÉFORME GLOBALE DE L'ACCUEIL PUBLIC)       */}
      {/* ========================================================================= */}
      {activeCenterTab === 'home_studio' && (
        <HomeStudioCenter />
      )}

      {/* ========================================================================= */}
      {/* SECTION : APP — APERÇU MINIATURE & CONTRÔLE SOUVERAIN                    */}
      {/* ========================================================================= */}
      {activeCenterTab === 'preview' && (
        <AppPreviewControl />
      )}

      {/* ========================================================================= */}
      {/* SOUS-MODULE GROUPÉ : CONTENU DU MENU LATÉRAL                             */}
      {/* ========================================================================= */}
      {activeCenterTab === 'sidebar_menu' && (
        <div className="space-y-3">
          <div className="p-4 sm:p-5 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-800/60 light:border-[#E5E0D5]/60 pb-3">
              <div>
                <h3 className="text-sm font-black text-[#171513] dark:text-white uppercase tracking-wider flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#D4AF37]" />
                  <span>Contenu du menu latéral</span>
                </h3>
                <p className="text-xs text-gray-400 light:text-[#57524D] mt-0.5">
                  Groupement des 4 modules parents du menu latéral. Désactivez un module parent pour faire disparaître intégralement sa section et tout son contenu chez tous les utilisateurs, sans aucun espace vide.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37] text-xs font-mono font-black border border-[#D4AF37]/30 shrink-0 self-start sm:self-center">
                4 Modules Parents Groupés
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {DRAWER_GROUP_MODULES.map((item) => {
                const modCfg = getModule(item.id);
                const isActive = !modCfg || (modCfg.status === 'ACTIVE' && modCfg.isCitizenVisible !== false);
                const ItemIcon = item.icon;
                const isItemSaving = savingId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      !isActive
                        ? 'bg-rose-950/15 light:bg-rose-50/60 border-rose-500/40'
                        : 'bg-black/40 light:bg-[#FAF7F0] border-gray-800/80 light:border-[#E5E0D5]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`p-2.5 rounded-xl border shrink-0 ${
                        isActive
                          ? 'bg-[#D4AF37]/15 border-[#D4AF37]/30 text-[#D4AF37]'
                          : 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                      }`}>
                        <ItemIcon className="w-4 h-4" />
                      </div>
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-black text-[#171513] dark:text-white">
                            {item.name}
                          </span>
                          <span className={`text-[10px] font-mono font-black px-2 py-0.5 rounded-full border uppercase ${
                            isActive
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                              : 'bg-rose-500/20 text-rose-400 border-rose-500/40'
                          }`}>
                            {isActive ? '🟢 ACTIF & AFFICHÉ' : '⚪ DÉSACTIVÉ & MASQUÉ'}
                          </span>
                        </div>
                        <p className="text-xs text-gray-400 light:text-[#6B6661]">
                          {item.desc}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        disabled={isItemSaving}
                        onClick={async () => {
                          if (!isSuperFounder) {
                            showToast('Accès restreint au Super Fondateur', 'error');
                            return;
                          }
                          try {
                            setSavingId(item.id);
                            const res = isActive
                              ? await deactivateModule(item.id)
                              : await activateModule(item.id);
                            if (res.success) {
                              showToast(
                                isActive
                                  ? `Module "${item.name}" désactivé : la section et son contenu ont disparu chez tous les utilisateurs.`
                                  : `Module "${item.name}" réactivé dans le menu latéral.`,
                                'success'
                              );
                            } else {
                              showToast(res.error || 'Erreur lors de la mise à jour', 'error');
                            }
                          } finally {
                            setSavingId(null);
                          }
                        }}
                        className={`px-4 py-2.5 rounded-xl text-xs font-mono font-black uppercase tracking-wider transition-all shrink-0 min-h-[42px] flex items-center gap-2 cursor-pointer disabled:opacity-50 ${
                          isActive
                            ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 hover:bg-rose-600 hover:text-white'
                            : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 hover:bg-emerald-500 hover:text-black'
                        }`}
                      >
                        {isActive ? (
                          <>
                            <Ban className="w-3.5 h-3.5" />
                            <span>Désactiver</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Activer</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION : POLICES & STYLES (DÉPLOIEMENT & GESTION) */}
      {/* ========================================================================= */}
      {activeCenterTab === 'fonts' && (
        <div className="space-y-3">
          <div className="p-4 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] space-y-4 shadow-sm">
            <div className="flex items-center justify-between border-b border-gray-800/60 light:border-[#E5E0D5]/60 pb-3">
              <div>
                <h3 className="text-sm font-black text-[#171513] dark:text-white uppercase tracking-wider">
                  Centre de Déploiement • Polices Cursives, Scribes & Standard
                </h3>
                <p className="text-xs text-gray-400 light:text-[#57524D] mt-0.5">
                  Activez ou désactivez les polices disponibles dans l'application pour l'ensemble des citoyens.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37] text-xs font-mono font-black border border-[#D4AF37]/30">
                14 Styles Gérés
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { id: 'inter', name: 'Inter', category: 'Moderne / Sans-serif', previewClass: 'font-preview-inter', sample: 'Lisibilité moderne et épurée.' },
                { id: 'roboto', name: 'Roboto', category: 'Standard Android', previewClass: 'font-preview-roboto', sample: 'Standard d’interface universel.' },
                { id: 'jakarta', name: 'Plus Jakarta Sans', category: 'Géométrique', previewClass: 'font-preview-jakarta', sample: 'Clarté géométrique de pointe.' },
                { id: 'caveat', name: 'Caveat', category: 'Cursive / Manuscrite', previewClass: 'font-preview-caveat', sample: 'Tracé manuscrit vivant et naturel.' },
                { id: 'dancing', name: 'Dancing Script', category: 'Cursive / Fluide', previewClass: 'font-preview-dancing', sample: 'Écriture cursive élégante et fluide.' },
                { id: 'marck', name: 'Marck Script', category: 'Script / Calligraphique', previewClass: 'font-preview-marck', sample: 'Style calligraphique artistique.' },
                { id: 'pacifico', name: 'Pacifico', category: 'Cursive Douce', previewClass: 'font-preview-pacifico', sample: 'Style chaleureux et amical.' },
                { id: 'satisfy', name: 'Satisfy', category: 'Cursive Élégante', previewClass: 'font-preview-satisfy', sample: 'Écriture raffinée et soignée.' },
                { id: 'greatvibes', name: 'Great Vibes', category: 'Calligraphie Royale', previewClass: 'font-preview-greatvibes', sample: 'Prestige et distinction suprême.' },
                { id: 'kalam', name: 'Kalam', category: 'Scribe Africain / Main', previewClass: 'font-preview-kalam', sample: 'Tracé authentique et ancré.' },
                { id: 'sacramento', name: 'Sacramento', category: 'Script Fine', previewClass: 'font-preview-sacramento', sample: 'Légèreté et raffinement délicat.' },
                { id: 'playfair', name: 'Playfair Display', category: 'Serif / Distinction', previewClass: 'font-preview-playfair', sample: 'Serif à haute distinction.' },
                { id: 'barlow', name: 'Barlow Condensed', category: 'Compacte / Densité', previewClass: 'font-preview-barlow', sample: 'Densité optimisée pour écrans.' },
                { id: 'system', name: 'Système', category: 'Native / Système', previewClass: 'font-preview-system', sample: 'Typographie native du terminal.' }
              ].map(font => {
                const isDisabled = disabledFonts.includes(font.id);
                return (
                  <div 
                    key={font.id}
                    className={`p-3.5 rounded-2xl border transition-all flex items-center justify-between gap-3 ${
                      isDisabled 
                        ? 'bg-rose-950/10 light:bg-rose-50/50 border-rose-500/30' 
                        : 'bg-black/40 light:bg-[#FAF7F0] border-gray-800/80 light:border-[#E5E0D5]'
                    }`}
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-bold truncate ${font.previewClass} text-[#171513] dark:text-white`}>
                          {font.name}
                        </span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-gray-800/50 light:bg-[#EFECE3] text-gray-300 light:text-[#57524D]">
                          {font.category}
                        </span>
                      </div>
                      <p className={`text-xs truncate ${font.previewClass} text-gray-400 light:text-[#6B6661]`}>
                        {font.sample}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleFontStatus(font.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-mono font-black uppercase tracking-wider transition-all shrink-0 min-h-[40px] flex items-center gap-1.5 ${
                        isDisabled
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 hover:bg-rose-500 hover:text-white'
                          : 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 hover:bg-emerald-500 hover:text-black'
                      }`}
                    >
                      {isDisabled ? (
                        <>
                          <Ban className="w-3.5 h-3.5" />
                          <span>Désactivé</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Actif</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 1 : MODULES SYSTÈME */}
      {/* ========================================================================= */}
      {activeCenterTab === 'modules' && (
        <div className="space-y-3">
          
          {/* SEARCH & FILTERS BAR */}
          <div className="p-3.5 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] space-y-3 shadow-sm">
            
            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={moduleSearch}
                onChange={(e) => setModuleSearch(e.target.value)}
                placeholder="Rechercher un module par nom, identifiant ou route..."
                className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white placeholder:text-gray-500 focus:outline-none focus:border-[#D4AF37]"
              />
              {moduleSearch && (
                <button
                  type="button"
                  onClick={() => setModuleSearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-[#171513] dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Quick Status Filter Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pb-1">
              {[
                { id: 'all', label: 'Tous les états' },
                { id: 'active', label: '🟢 Actifs' },
                { id: 'inactive', label: '⚪ Désactivés' },
                { id: 'maintenance', label: '🟡 En maintenance' },
                { id: 'coming_soon', label: '🟡 Bientôt dispo' },
                { id: 'error', label: '🔴 Anomalie' },
                { id: 'hidden', label: '🙈 Masqués' },
                { id: 'visible', label: '👁️ Affichés' }
              ].map(st => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedStatusFilter(st.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-mono font-bold whitespace-nowrap transition-all ${
                    selectedStatusFilter === st.id
                      ? 'bg-[#D4AF37] text-black font-black shadow-sm'
                      : 'bg-[#FAF7F0] dark:bg-white/5 border-[#E5E0D5] dark:border-gray-800 text-[#6B6661] dark:text-gray-400'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Category Filter Chips */}
            <div className="flex flex-wrap items-center gap-1.5 pb-1">
              {CATEGORIES.map(cat => {
                const Icon = cat.icon;
                const isSelected = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-2.5 py-1 rounded-xl text-[10px] font-mono flex items-center gap-1.5 whitespace-nowrap transition-all ${
                      isSelected
                        ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40 font-bold'
                        : 'bg-[#FAF7F0] dark:bg-white/5 border-[#E5E0D5] dark:border-gray-800/80 text-gray-500 dark:text-gray-400'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* MODULES ACCORDION LIST */}
          <div className="space-y-2.5">
            {filteredModules.length === 0 ? (
              <div className="p-8 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] text-center space-y-2">
                <p className="text-xs font-bold text-gray-400">Aucun module ne correspond aux filtres sélectionnés.</p>
                <button
                  type="button"
                  onClick={() => {
                    setModuleSearch('');
                    setSelectedCategory('all');
                    setSelectedStatusFilter('all');
                  }}
                  className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs text-[#D4AF37] font-mono font-bold"
                >
                  Réinitialiser les filtres
                </button>
              </div>
            ) : (
              filteredModules.map((mod) => {
                const ModIcon = getModuleIcon(mod.id, mod.category);

                return (
                  <div
                    key={mod.id}
                    className="rounded-3xl border bg-white dark:bg-[#080B12] border-[#E5E0D5] dark:border-gray-800/80 hover:border-[#D4AF37]/40 shadow-sm transition-all overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedModuleForModal(mod);
                        if (!moduleDrafts[mod.id]) {
                          setModuleDrafts(prev => ({ ...prev, [mod.id]: { ...mod } }));
                        }
                      }}
                      className="w-full p-3.5 sm:p-4 text-left flex items-center justify-between gap-3 hover:bg-black/[0.01] dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2.5 rounded-2xl bg-[#F5F2EB] dark:bg-white/5 border-[#E5E0D5] dark:border-gray-800 text-[#D4AF37] shrink-0">
                          <ModIcon className="w-4 h-4" />
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-xs sm:text-sm font-black text-[#171513] dark:text-white truncate">
                              {mod.name}
                            </h3>
                            <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-md bg-[#E5E0D5] dark:bg-white/5 text-[#6B6661] dark:text-gray-400 uppercase">
                              {mod.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#6B6661] dark:text-gray-400 truncate max-w-md mt-0.5">
                            {mod.shortDescription}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-3">
                        <div className="hidden xs:flex items-center gap-2">
                          {getModuleStatusBadge(mod.status)}
                          <span className={`text-[9px] font-mono font-extrabold px-2 py-0.5 rounded-full border ${
                            mod.isCitizenVisible !== false
                              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                              : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                          }`}>
                            {mod.isCitizenVisible !== false ? '👁️ AFFICHÉ' : '🙈 MASQUÉ'}
                          </span>
                        </div>
                        <div className="p-1.5 rounded-xl bg-[#F5F2EB] dark:bg-white/5 text-[#D4AF37]">
                          <ChevronRight className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    </button>

                    {/* GROUPEMENT DIRECT DES 4 MODULES PARENTS DU MENU LATÉRAL */}
                    {mod.id === 'drawer_menu_content' && (
                      <div className="px-4 pb-4 pt-3 border-t border-[#E5E0D5] dark:border-gray-800/80 space-y-2.5 bg-[#FAF7F0]/60 dark:bg-black/30">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono font-black uppercase text-[#D4AF37] flex items-center gap-1.5">
                            <Layers className="w-3.5 h-3.5" />
                            <span>Modules parents groupés (4) :</span>
                          </span>
                          <span className="text-[10px] font-mono text-gray-400">
                            Désactivation complète sans espace vide
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {DRAWER_GROUP_MODULES.map((item) => {
                            const subCfg = getModule(item.id);
                            const isSubActive = !subCfg || (subCfg.status === 'ACTIVE' && subCfg.isCitizenVisible !== false);
                            const ItemIcon = item.icon;
                            const isItemSaving = savingId === item.id;

                            return (
                              <div
                                key={item.id}
                                className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 transition-all ${
                                  !isSubActive
                                    ? 'bg-rose-950/15 light:bg-rose-50/60 border-rose-500/40'
                                    : 'bg-white dark:bg-[#080B12] border-[#E5E0D5] dark:border-gray-800'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <ItemIcon className={`w-4 h-4 shrink-0 ${isSubActive ? 'text-[#D4AF37]' : 'text-rose-400'}`} />
                                  <div className="min-w-0">
                                    <span className="text-xs font-black text-[#171513] dark:text-white block truncate">
                                      {item.name}
                                    </span>
                                    <span className={`text-[9px] font-mono font-bold block ${isSubActive ? 'text-emerald-400' : 'text-rose-400'}`}>
                                      {isSubActive ? '🟢 Actif' : '⚪ Désactivé'}
                                    </span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={isItemSaving}
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    if (!isSuperFounder) {
                                      showToast('Accès restreint au Super Fondateur', 'error');
                                      return;
                                    }
                                    try {
                                      setSavingId(item.id);
                                      const res = isSubActive
                                        ? await deactivateModule(item.id)
                                        : await activateModule(item.id);
                                      if (res.success) {
                                        showToast(
                                          isSubActive
                                            ? `Module "${item.name}" désactivé : disparition complète chez tous les utilisateurs.`
                                            : `Module "${item.name}" réactivé.`,
                                          'success'
                                        );
                                      } else {
                                        showToast(res.error || 'Erreur de mise à jour', 'error');
                                      }
                                    } finally {
                                      setSavingId(null);
                                    }
                                  }}
                                  className={`px-3 py-1.5 rounded-xl text-[10px] font-mono font-black uppercase border transition-all shrink-0 cursor-pointer disabled:opacity-50 ${
                                    isSubActive
                                      ? 'bg-rose-500/20 text-rose-400 border-rose-500/40 hover:bg-rose-600 hover:text-white'
                                      : 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500 hover:text-black'
                                  }`}
                                >
                                  {isSubActive ? 'Désactiver' : 'Activer'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* SÉLECTEUR RAPIDE 4 ÉTATS POUR RAPHAËL SKILLS (Exigence Fondateur) */}
                    {mod.id === 'raphael_skills' && (
                      <div className="px-4 pb-3.5 pt-2 border-t border-[#E5E0D5] dark:border-gray-800/80 flex flex-wrap items-center justify-between gap-2 bg-[#FAF7F0]/60 dark:bg-black/30">
                        <span className="text-[10px] font-mono font-black uppercase text-[#D4AF37] flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Sélecteur 4 états Fondateur :</span>
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {(['ACTIVE', 'COMING_SOON', 'MAINTENANCE', 'HIDDEN'] as const).map((targetMode) => {
                            const currentMode = mod.mode || mod.status;
                            const isSelected = currentMode === targetMode;
                            return (
                              <button
                                key={targetMode}
                                type="button"
                                onClick={async (e) => {
                                  e.stopPropagation();
                                  setSavingId(mod.id);
                                  await updateModule('raphael_skills', {
                                    mode: targetMode,
                                    status: targetMode,
                                    isCitizenVisible: targetMode !== 'HIDDEN',
                                    updatedAt: new Date().toISOString()
                                  });
                                  setSavingId(null);
                                  showToast(`Statut Raphaël Skills mis à jour : ${targetMode}`, 'success');
                                }}
                                className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-extrabold border transition-all cursor-pointer ${
                                  isSelected
                                    ? targetMode === 'ACTIVE'
                                      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/60 ring-1 ring-emerald-500 shadow-xs'
                                      : targetMode === 'COMING_SOON'
                                      ? 'bg-sky-500/20 text-sky-400 border-sky-500/60 ring-1 ring-sky-500 shadow-xs'
                                      : targetMode === 'MAINTENANCE'
                                      ? 'bg-amber-500/20 text-amber-400 border-amber-500/60 ring-1 ring-amber-500 shadow-xs'
                                      : 'bg-rose-500/20 text-rose-400 border-rose-500/60 ring-1 ring-rose-500 shadow-xs'
                                    : 'bg-white dark:bg-white/5 text-gray-400 hover:text-white border-[#E5E0D5] dark:border-gray-800'
                                }`}
                              >
                                {targetMode === 'ACTIVE' && '🟢 ACTIF'}
                                {targetMode === 'COMING_SOON' && '🔵 BIENTÔT'}
                                {targetMode === 'MAINTENANCE' && '🟡 MAINTENANCE'}
                                {targetMode === 'HIDDEN' && '🙈 MASQUÉ'}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 2 : TERRITOIRES & PAYS */}
      {/* ========================================================================= */}
      {activeCenterTab === 'countries' && (
        <div className="space-y-3">
          
          {/* NOTICE: ABIDJAN & TERRITORIAL HIERARCHY */}
          <div className="p-4 rounded-3xl bg-blue-950/40 border border-blue-500/30 text-xs space-y-2">
            <div className="flex items-center gap-2 text-blue-300 font-bold font-mono">
              <Info className="w-4 h-4 text-blue-400 shrink-0" />
              <span>Hiérarchie Territoriale Souveraine :</span>
            </div>
            <p className="text-gray-300 leading-relaxed text-[11.5px]">
              <strong>Côte d'Ivoire (🇨🇮)</strong> est le territoire national de référence. La <strong>Métropole d'Abidjan</strong> chapeaute l'ensemble des 13 communes rattachées : <em>Cocody, Yopougon, Abobo, Marcory, Plateau, Treichville, Adjamé, Koumassi, Port-Bouët, Attécoubé, Bingerville, Anyama, Songon</em>. Les autres pays d'Afrique de l'Ouest sont activables individuellement ci-dessous.
            </p>
          </div>

          {/* SEARCH & FILTERS BAR */}
          <div className="p-3.5 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] space-y-3 shadow-sm">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder="Rechercher un pays par nom, indicatif (+225) ou code ISO..."
                className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white placeholder:text-gray-500 focus:outline-none focus:border-[#D4AF37]"
              />
              {countrySearch && (
                <button
                  type="button"
                  onClick={() => setCountrySearch('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-[#171513] dark:hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pb-1">
              {[
                { id: 'all', label: 'Tous les pays' },
                { id: 'active', label: '🟢 Déployés' },
                { id: 'coming_soon', label: '🟡 En déploiement' },
                { id: 'inactive', label: '⚪ Désactivés' }
              ].map(st => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedCountryStatusFilter(st.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-mono font-bold whitespace-nowrap transition-all ${
                    selectedCountryStatusFilter === st.id
                      ? 'bg-[#D4AF37] text-black font-black shadow-sm'
                      : 'bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#6B6661]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          {/* COUNTRIES LIST */}
          <div className="space-y-2.5">
            {filteredCountries.map((country) => {
              const draft = countryDrafts[country.code] || country;

              return (
                <div
                  key={country.code}
                  className="rounded-3xl border bg-white dark:bg-[#080B12] border-[#E5E0D5] dark:border-gray-800/80 hover:border-[#D4AF37]/40 shadow-sm transition-all overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCountryForModal(country);
                      if (!countryDrafts[country.code]) {
                        setCountryDrafts(prev => ({ ...prev, [country.code]: { ...country } }));
                      }
                    }}
                    className="w-full p-3.5 sm:p-4 text-left flex items-center justify-between gap-3 hover:bg-black/[0.01] dark:hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2.5 rounded-2xl bg-[#F5F2EB] dark:bg-white/5 border-[#E5E0D5] dark:border-gray-800 text-[#D4AF37] shrink-0">
                        <Globe className="w-4 h-4" />
                      </div>

                      <span className="text-2xl shrink-0">{country.flag}</span>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-xs sm:text-sm font-black text-[#171513] dark:text-white truncate">
                            {country.name}
                          </h3>
                          <span className="text-[10px] font-mono text-gray-400">
                            ({country.code} • {country.phoneCode})
                          </span>
                        </div>
                        <span className="text-[10px] text-gray-400 block truncate">
                          {country.availableCitiesCount ? `${country.availableCitiesCount} localités & communes surveillées` : (country.region || 'Afrique de l\'Ouest')}
                        </span>
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-2">
                      {country.isCitizenVisible === false && (
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                          <EyeOff className="w-3 h-3" />
                          <span>MASQUÉ</span>
                        </span>
                      )}
                      {getCountryStatusBadge(country.status)}
                      <div className="p-1.5 rounded-xl bg-[#F5F2EB] dark:bg-white/5 text-[#D4AF37]">
                        <ChevronRight className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 3 : JOURNAL D'AUDIT DU DÉPLOIEMENT */}
      {/* ========================================================================= */}
      {activeCenterTab === 'audit' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <div>
              <h3 className="text-xs font-mono font-extrabold uppercase text-[#D4AF37] flex items-center gap-1.5">
                <History className="w-4 h-4" />
                <span>Journal d'Audit Immuable ({auditLogs.length})</span>
              </h3>
              <p className="text-[10px] text-gray-400">
                Traçabilité certifiée de chaque modification de statut de module ou territoire par le Fondateur.
              </p>
            </div>
          </div>

          {auditLogs.length === 0 ? (
            <div className="p-8 rounded-3xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-white/5 mx-auto flex items-center justify-center text-gray-400">
                <History className="w-6 h-6" />
              </div>
              <p className="text-xs font-bold text-gray-300 light:text-[#171513]">Aucune entrée d'audit pour le moment</p>
              <p className="text-[11px] text-gray-500">Toute activation, désactivation ou modification sera automatiquement tracée ici.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {auditLogs.map((log, index) => {
                const isModule = log.targetType === 'MODULE';
                const formattedDate = new Date(log.timestamp).toLocaleString('fr-FR', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit'
                });

                return (
                  <div
                    key={log.id || index}
                    className="p-3.5 rounded-2xl bg-[#080B12] light:bg-[#FFFFFF] border border-gray-800/80 light:border-[#E5E0D5] space-y-2 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <div className={`p-1.5 rounded-xl text-xs ${
                          isModule ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                        }`}>
                          {isModule ? <Layers className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                        </div>
                        <div>
                          <h4 className="text-xs font-black text-[#171513] dark:text-white">
                            {log.targetName}
                          </h4>
                          <span className="text-[9.5px] font-mono text-gray-400">
                            {log.targetType} • {log.targetId}
                          </span>
                        </div>
                      </div>

                      <span className="text-[9.5px] font-mono text-gray-400 flex items-center gap-1 shrink-0">
                        <Clock className="w-3 h-3 text-[#D4AF37]" />
                        {formattedDate}
                      </span>
                    </div>

                    <div className="p-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[11px] font-mono text-gray-300 light:text-[#4A453E] flex items-center justify-between gap-2">
                      <div className="truncate">
                        <strong className="text-[#D4AF37]">{log.action}</strong>
                      </div>
                      <span className="text-[9px] text-gray-400 shrink-0">
                        Par : {log.founderEmail}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SECTION : REGISTRE CENTRAL DES VERSIONS                                   */}
      {activeCenterTab === 'versions' && (
        <FounderVersionsCenter />
      )}

      {/* SECTION : CORBEILLE DES COMPTES CITOYENS (30 JOURS)                       */}
      {activeCenterTab === 'trash' && (
        <AccountTrashCenter />
      )}

      {/* 3. CENTERED MODAL POPUP FOR MODULE CONFIGURATION & SUB-MODULES */}
      {selectedModuleForModal && activeModalModule && (() => {
        const draft = moduleDrafts[activeModalModule.id] || activeModalModule;
        const isSaving = savingId === activeModalModule.id;
        const subModules = getChildModules(activeModalModule.id);
        const hasParent = moduleNavStack.length > 1;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
            <div 
              className="w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-[#FAF7F0] dark:bg-[#0A0D18] border-2 border-[#D4AF37]/50 rounded-3xl p-6 shadow-2xl space-y-5 text-[#171513] dark:text-white animate-in zoom-in-95 duration-200"
              role="dialog"
              aria-modal="true"
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[#E5E0D5] dark:border-gray-800 pb-4">
                <div className="space-y-1.5 min-w-0">
                  {hasParent && (
                    <button
                      type="button"
                      onClick={() => setModuleNavStack(prev => prev.slice(0, -1))}
                      className="flex items-center gap-1.5 text-[#8A6A12] dark:text-[#D4AF37] text-xs font-bold font-mono uppercase hover:underline cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Retour au module parent</span>
                    </button>
                  )}
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono font-black uppercase px-2 py-0.5 rounded bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                      {activeModalModule.category}
                    </span>
                    {getModuleStatusBadge(draft.status)}
                  </div>
                  <h3 className="text-lg font-black font-serif text-[#171513] dark:text-white truncate">
                    {activeModalModule.name}
                  </h3>
                  <p className="text-xs text-[#57524D] dark:text-gray-400 leading-relaxed">
                    {activeModalModule.description || activeModalModule.shortDescription}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedModuleForModal(null)}
                  className="p-2 rounded-xl bg-[#FAF7F0] dark:bg-white/5 text-gray-400 hover:text-[#171513] dark:hover:text-white shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body: Configurations */}
              <div className="space-y-4">
                {/* Citizen Visibility Control */}
                <div className="p-3.5 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-mono font-black uppercase text-[#8A6A12] dark:text-[#D4AF37] flex items-center gap-1.5">
                      {draft.isCitizenVisible !== false ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-amber-500" />}
                      <span>Visibilité Citoyenne :</span>
                    </label>
                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                      draft.isCitizenVisible !== false
                        ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-400 border border-emerald-500/30'
                        : 'bg-amber-500/20 text-amber-800 dark:text-amber-400 border border-amber-500/30'
                    }`}>
                      {draft.isCitizenVisible !== false ? '👁 AFFICHÉ' : '🙈 MASQUÉ'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleToggleModuleVisibility(activeModalModule, true)}
                      className={`p-2.5 rounded-xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[40px] cursor-pointer ${
                        draft.isCitizenVisible !== false
                          ? 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border-emerald-500/50 ring-1 ring-emerald-500'
                          : 'bg-white dark:bg-white/5 hover:bg-gray-100 text-[#57524D] dark:text-gray-400 border-[#E5E0D5] dark:border-gray-800'
                      }`}
                    >
                      <Eye className="w-4 h-4" />
                      <span>AFFICHÉ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleModuleVisibility(activeModalModule, false)}
                      className={`p-2.5 rounded-xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[40px] cursor-pointer ${
                        draft.isCitizenVisible === false
                          ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border-amber-500/50 ring-1 ring-amber-500'
                          : 'bg-white dark:bg-white/5 hover:bg-gray-100 text-[#57524D] dark:text-gray-400 border-[#E5E0D5] dark:border-gray-800'
                      }`}
                    >
                      <EyeOff className="w-4 h-4" />
                      <span>MASQUÉ</span>
                    </button>
                  </div>
                </div>

                {/* CONFIGURATION SPÉCIFIQUE RAPHAËL AI (Nouveaux réglages dépliables) */}
                {activeModalModule.id === 'copilot' && (
                  <div className="pt-2 space-y-3 border-t border-gray-800 light:border-[#E5E0D5]">
                    <button
                      type="button"
                      onClick={() => setIsRaphaelConfigOpen(!isRaphaelConfigOpen)}
                      className="w-full flex items-center justify-between p-2 rounded-xl bg-[#D4AF37]/5 hover:bg-[#D4AF37]/10 transition-all border border-[#D4AF37]/20 cursor-pointer group"
                    >
                      <h4 className="text-[11px] font-mono font-black uppercase text-[#8A6A12] dark:text-[#D4AF37] flex items-center gap-2">
                        <Sparkles className="w-4 h-4" />
                        <span>Réglages Avancés Raphaël AI</span>
                      </h4>
                      {isRaphaelConfigOpen ? <ChevronDown className="w-4 h-4 text-[#D4AF37]" /> : <ChevronRight className="w-4 h-4 text-[#D4AF37]" />}
                    </button>

                    {isRaphaelConfigOpen && (
                      <div className="p-4 rounded-2xl bg-black/20 dark:bg-black/40 border border-[#D4AF37]/30 space-y-4 animate-in fade-in slide-in-from-top-1 duration-200">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {/* Toggle Voice Selector */}
                          <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                            <div className="flex items-center gap-3 min-w-0">
                              <Mic className="w-4 h-4 text-sky-400 shrink-0" />
                              <div className="min-w-0">
                                <span className="text-[11px] font-bold block">Sélecteur de Voix</span>
                                <span className="text-[9px] text-gray-400 block truncate">Choix de la voix par l'utilisateur</span>
                              </div>
                            </div>
                            <button
                              onClick={() => handleToggleRaphaelSetting('voiceSelectorEnabled', !raphaelConfig.voiceSelectorEnabled)}
                              className={`w-10 h-5 rounded-full transition-all relative ${raphaelConfig.voiceSelectorEnabled ? 'bg-emerald-500' : 'bg-gray-600'}`}
                            >
                              <div className={`absolute top-1 w-3 h-3 rounded-full bg-white transition-all ${raphaelConfig.voiceSelectorEnabled ? 'right-1' : 'left-1'}`} />
                            </button>
                          </div>

                          {/* Toggle Auto Playback */}
                          <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                            <div className="flex items-center gap-3 min-w-0">
                              <Volume2 className="w-4 h-4 text-emerald-400 shrink-0" />
                              <div className="min-w-0">
                                <span className="text-[11px] font-bold block">Lecture Auto</span>
                                <span className="text-[9px] text-gray-400 block truncate">Synthèse après dictée vocale</span>
                              </div>
                            </div>
                            <button
                              onClick={() => handleToggleRaphaelSetting('autoPlaybackEnabled', !raphaelConfig.autoPlaybackEnabled)}
                              className={`w-10 h-5 rounded-full transition-all relative ${raphaelConfig.autoPlaybackEnabled ? 'bg-emerald-500' : 'bg-gray-600'}`}
                            >
                              <div className={`absolute top-1 w-3 h-3 rounded-full bg-white transition-all ${raphaelConfig.autoPlaybackEnabled ? 'right-1' : 'left-1'}`} />
                            </button>
                          </div>

                          {/* Toggle Photo Analysis */}
                          <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                            <div className="flex items-center gap-3 min-w-0">
                              <Camera className="w-4 h-4 text-amber-400 shrink-0" />
                              <div className="min-w-0">
                                <span className="text-[11px] font-bold block">Analyse Photo</span>
                                <span className="text-[9px] text-gray-400 block truncate">Envoi d'images au moteur AI</span>
                              </div>
                            </div>
                            <button
                              onClick={() => handleToggleRaphaelSetting('photoAnalysisEnabled', !raphaelConfig.photoAnalysisEnabled)}
                              className={`w-10 h-5 rounded-full transition-all relative ${raphaelConfig.photoAnalysisEnabled ? 'bg-emerald-500' : 'bg-gray-600'}`}
                            >
                              <div className={`absolute top-1 w-3 h-3 rounded-full bg-white transition-all ${raphaelConfig.photoAnalysisEnabled ? 'right-1' : 'left-1'}`} />
                            </button>
                          </div>

                          {/* Toggle Playback Speed */}
                          <div className="flex items-center justify-between p-3 rounded-xl bg-white/5 border border-white/10">
                            <div className="flex items-center gap-3 min-w-0">
                              <FastForward className="w-4 h-4 text-purple-400 shrink-0" />
                              <div className="min-w-0">
                                <span className="text-[11px] font-bold block">Vitesse Lecture</span>
                                <span className="text-[9px] text-gray-400 block truncate">Contrôle de vitesse (0.5x - 2x)</span>
                              </div>
                            </div>
                            <button
                              onClick={() => handleToggleRaphaelSetting('playbackSpeedControlEnabled', !raphaelConfig.playbackSpeedControlEnabled)}
                              className={`w-10 h-5 rounded-full transition-all relative ${raphaelConfig.playbackSpeedControlEnabled ? 'bg-emerald-500' : 'bg-gray-600'}`}
                            >
                              <div className={`absolute top-1 w-3 h-3 rounded-full bg-white transition-all ${raphaelConfig.playbackSpeedControlEnabled ? 'right-1' : 'left-1'}`} />
                            </button>
                          </div>
                        </div>

                        {/* Action: Wipe Conversations */}
                        <div className="pt-2 border-t border-white/10">
                          <button
                            type="button"
                            onClick={handleWipeAllConversations}
                            disabled={isWipingConversations}
                            className="w-full py-3 px-4 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 text-[11px] font-black font-mono uppercase flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                          >
                            {isWipingConversations ? (
                              <RefreshCw className="w-4 h-4 animate-spin" />
                            ) : (
                              <Trash2 className="w-4 h-4" />
                            )}
                            <span>Vider toutes les conversations (Global)</span>
                          </button>
                          <p className="mt-2 text-[9px] text-gray-500 text-center italic leading-relaxed">
                            ⚠️ Supprime l'intégralité de la collection raphael_logs pour tous les utilisateurs.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Status Selector */}
                <div className="space-y-2">
                  <label className="text-xs font-mono font-black uppercase text-[#57524D] dark:text-gray-400 block">
                    {activeModalModule.id === 'raphael_skills' ? "Sélecteur Fondateur Raphaël Skills (4 états) :" : "Statut Opérationnel du Module :"}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(activeModalModule.id === 'raphael_skills'
                      ? [
                          {
                            status: 'ACTIVE' as ModuleStatus,
                            label: 'Actif (ACTIVE)',
                            desc: 'Comportement actuel complet : arbre et boutique ouverts à tous les citoyens.',
                            icon: CheckCircle2,
                            color: 'text-emerald-400',
                            bg: 'bg-emerald-500/10',
                            border: 'border-emerald-500/30'
                          },
                          {
                            status: 'COMING_SOON' as ModuleStatus,
                            label: 'Bientôt disponible (COMING_SOON)',
                            desc: 'L\'onglet reste visible mais affiche l\'écran « Bientôt disponible » sans l\'arbre ni la boutique.',
                            icon: Sparkles,
                            color: 'text-sky-400',
                            bg: 'bg-sky-500/10',
                            border: 'border-sky-500/30'
                          },
                          {
                            status: 'MAINTENANCE' as ModuleStatus,
                            label: 'En maintenance (MAINTENANCE)',
                            desc: 'L\'onglet affiche l\'écran « En maintenance, revenez bientôt » sans l\'arbre ni la boutique.',
                            icon: Wrench,
                            color: 'text-amber-400',
                            bg: 'bg-amber-500/10',
                            border: 'border-amber-500/30'
                          },
                          {
                            status: 'HIDDEN' as ModuleStatus,
                            label: 'Masqué (HIDDEN)',
                            desc: 'L\'onglet n\'apparaît plus du tout dans l\'application pour les citoyens.',
                            icon: EyeOff,
                            color: 'text-rose-400',
                            bg: 'bg-rose-500/10',
                            border: 'border-rose-500/30'
                          }
                        ]
                      : MODULE_STATUS_OPTIONS
                    ).map((opt) => {
                      const isSelected = draft.status === opt.status;
                      const Icon = opt.icon;
                      return (
                        <button
                          type="button"
                          key={opt.status}
                          onClick={() => {
                            setModuleDrafts(prev => ({
                              ...prev,
                              [activeModalModule.id]: {
                                ...draft,
                                status: opt.status,
                                mode: opt.status as any,
                                isCitizenVisible: opt.status !== 'HIDDEN' && (opt.status === 'ACTIVE' || opt.status === 'COMING_SOON' || opt.status === 'MAINTENANCE')
                              }
                            }));
                          }}
                          className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all cursor-pointer ${
                            isSelected
                              ? `${opt.bg} ${opt.border} ring-1 ring-[#D4AF37]`
                              : 'bg-[#FAF7F0] dark:bg-white/5 border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/40'
                          }`}
                        >
                          <div className={`p-2 rounded-xl ${opt.bg} ${opt.color}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className={`text-xs font-bold block ${isSelected ? opt.color : 'text-[#171513] dark:text-white'}`}>
                              {opt.label}
                            </span>
                            <span className="text-[10px] text-[#57524D] dark:text-gray-400 block truncate">
                              {opt.desc}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom messages */}
                {draft.status === 'MAINTENANCE' && (
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-gray-400 uppercase block">Message de maintenance :</label>
                    <input
                      type="text"
                      value={draft.maintenanceMessage || ''}
                      onChange={(e) => setModuleDrafts(prev => ({ ...prev, [activeModalModule.id]: { ...draft, maintenanceMessage: e.target.value } }))}
                      placeholder="Ex: Maintenance technique en cours..."
                      className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white outline-none"
                    />
                  </div>
                )}

                {draft.status === 'COMING_SOON' && (
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-gray-400 uppercase block">Message 'Bientôt disponible' :</label>
                    <input
                      type="text"
                      value={draft.comingSoonMessage || ''}
                      onChange={(e) => setModuleDrafts(prev => ({ ...prev, [activeModalModule.id]: { ...draft, comingSoonMessage: e.target.value } }))}
                      placeholder="Ex: Disponible prochainement..."
                      className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white outline-none"
                    />
                  </div>
                )}

                {/* Sub-modules / Children list if any */}
                {subModules.length > 0 && !hasParent && (
                  <div className="space-y-2 pt-2 border-t border-gray-800 light:border-[#E5E0D5]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-black uppercase text-[#D4AF37]">
                        Sous-modules & Éléments Enfans ({subModules.length}) :
                      </span>
                      <span className="text-[10px] text-gray-400">Cliquez pour configurer</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {subModules.map((child) => (
                        <button
                          key={child.id}
                          type="button"
                          onClick={() => {
                            setModuleNavStack(prev => [...prev, child]);
                            if (!moduleDrafts[child.id]) {
                              setModuleDrafts(prev => ({ ...prev, [child.id]: { ...child } }));
                            }
                          }}
                          className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] hover:border-[#D4AF37] text-left flex items-center justify-between gap-2 transition-all"
                        >
                          <div className="min-w-0">
                            <h4 className="text-xs font-bold text-[#171513] dark:text-white truncate">{child.name}</h4>
                            <span className="text-[10px] text-gray-400 truncate block">{child.shortDescription}</span>
                          </div>
                          <ChevronRight className="w-4 h-4 text-[#D4AF37] shrink-0" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Modal Actions */}
              <div className="flex items-center gap-3 pt-3 border-t border-gray-800 light:border-[#E5E0D5]">
                <button
                  type="button"
                  onClick={() => handleResetModule(activeModalModule)}
                  className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs font-mono text-gray-300 hover:text-rose-400 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 inline mr-1" />
                  <span>Réinitialiser</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await handleSaveModuleDraft(activeModalModule);
                    setSelectedModuleForModal(null);
                  }}
                  disabled={isSaving}
                  className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black text-xs font-black font-mono uppercase tracking-wider flex items-center justify-center gap-2 shadow-md disabled:opacity-50 min-h-[44px]"
                >
                  {isSaving ? (
                    <span>Enregistrement...</span>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Enregistrer la Configuration</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* 4. CENTERED MODAL POPUP FOR COUNTRY CONFIGURATION */}
      {selectedCountryForModal && (() => {
        const country = selectedCountryForModal;
        const draft = countryDrafts[country.code] || country;
        const isSaving = savingId === country.code;

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200">
            <div 
              className="w-full max-w-xl max-h-[90vh] overflow-y-auto bg-[#0A0D18] light:bg-[#FFFFFF] border-2 border-[#D4AF37]/50 rounded-3xl p-6 shadow-2xl space-y-5 text-white light:text-[#171513] animate-in zoom-in-95 duration-200"
              role="dialog"
              aria-modal="true"
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 border-b border-gray-800 light:border-[#E5E0D5] pb-4">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="text-3xl shrink-0">{country.flag}</span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-black font-serif text-[#171513] dark:text-white truncate">
                        {country.name}
                      </h3>
                      <span className="text-xs font-mono text-[#D4AF37]">({country.code} • {country.phoneCode})</span>
                    </div>
                    <span className="text-xs text-gray-400 block truncate">
                      {country.availableCitiesCount ? `${country.availableCitiesCount} localités & communes surveillées` : country.region}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedCountryForModal(null)}
                  className="p-2 rounded-xl bg-white/5 light:bg-[#F5F2EB] text-gray-400 hover:text-[#171513] dark:hover:text-white shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="space-y-4">
                {/* Citizen Visibility Control */}
                <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-mono font-black uppercase text-[#D4AF37] flex items-center gap-1.5">
                      {draft.isCitizenVisible !== false ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4 text-amber-400" />}
                      <span>Visibilité Citoyenne du Territoire :</span>
                    </label>
                    <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                      draft.isCitizenVisible !== false
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    }`}>
                      {draft.isCitizenVisible !== false ? '👁 AFFICHÉ' : '🙈 MASQUÉ'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleToggleCountryVisibility(country, true)}
                      className={`p-2.5 rounded-xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[40px] ${
                        draft.isCitizenVisible !== false
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 ring-1 ring-emerald-500'
                          : 'bg-white/5 hover:bg-white/10 text-gray-400 border-gray-800'
                      }`}
                    >
                      <Eye className="w-4 h-4" />
                      <span>AFFICHÉ</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCountryVisibility(country, false)}
                      className={`p-2.5 rounded-xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[40px] ${
                        draft.isCitizenVisible === false
                          ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 ring-1 ring-amber-500'
                          : 'bg-white/5 hover:bg-white/10 text-gray-400 border-gray-800'
                      }`}
                    >
                      <EyeOff className="w-4 h-4" />
                      <span>MASQUÉ</span>
                    </button>
                  </div>
                </div>

                {/* Country Status Selector */}
                <div className="space-y-2">
                  <label className="text-xs font-mono font-black uppercase text-gray-400 light:text-[#6B6661] block">
                    Statut Administratif du Territoire :
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {COUNTRY_STATUS_OPTIONS.map((opt) => {
                      const isSelected = draft.status === opt.status;
                      const Icon = opt.icon;
                      return (
                        <button
                          type="button"
                          key={opt.status}
                          onClick={() => setCountryDrafts(prev => ({
                            ...prev,
                            [country.code]: { ...draft, status: opt.status }
                          }))}
                          className={`p-3 rounded-2xl border text-left flex items-center gap-3 transition-all ${
                            isSelected
                              ? `${opt.bg} ${opt.border} ring-1 ring-[#D4AF37]`
                              : 'bg-[#FAF7F0] dark:bg-white/5 border-[#E5E0D5] dark:border-gray-800'
                          }`}
                        >
                          <div className={`p-2 rounded-xl ${opt.bg} ${opt.color}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <span className={`text-xs font-bold block ${isSelected ? opt.color : 'text-[#171513] dark:text-white'}`}>
                              {opt.label}
                            </span>
                            <span className="text-[10px] text-gray-400 block truncate">
                              {opt.desc}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom status badge */}
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-gray-400 uppercase block">Texte du Badge d'État (ex: Bientôt Q4) :</label>
                  <input
                    type="text"
                    value={draft.statusBadge || ''}
                    onChange={(e) => setCountryDrafts(prev => ({ ...prev, [country.code]: { ...draft, statusBadge: e.target.value } }))}
                    placeholder="Ex: Bientôt disponible..."
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white outline-none"
                  />
                </div>

                {/* Announcement text */}
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-gray-400 uppercase block">Message d'information territoriale :</label>
                  <textarea
                    value={draft.announcement || ''}
                    onChange={(e) => setCountryDrafts(prev => ({ ...prev, [country.code]: { ...draft, announcement: e.target.value } }))}
                    placeholder="Informations spécifiques..."
                    rows={2}
                    className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white outline-none"
                  />
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center gap-3 pt-3 border-t border-gray-800 light:border-[#E5E0D5]">
                <button
                  type="button"
                  onClick={() => handleResetCountry(country)}
                  className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs font-mono text-gray-300 hover:text-rose-400 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5 inline mr-1" />
                  <span>Réinitialiser</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await handleSaveCountryDraft(country);
                    setSelectedCountryForModal(null);
                  }}
                  disabled={isSaving}
                  className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black text-xs font-black font-mono uppercase tracking-wider flex items-center justify-center gap-2 shadow-md disabled:opacity-50 min-h-[44px]"
                >
                  {isSaving ? (
                    <span>Enregistrement...</span>
                  ) : (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Enregistrer le Territoire</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* BOUTON RETOUR SOUVERAIN TOUT EN BAS DE LA PAGE DU CENTRE DE DÉPLOIEMENT */}
      <div 
        id="founder-deployment-bottom-back-container"
        className="pt-8 pb-16 flex flex-col items-center justify-center border-t border-[#E5E0D5] dark:border-gray-800/80 mt-10 shrink-0"
      >
        <button
          type="button"
          id="founder-deployment-bottom-back-btn"
          onClick={onBack || (() => {
            if (typeof window !== 'undefined') {
              window.location.href = '/';
            }
          })}
          className="px-6 py-3.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5D061] to-[#D4AF37] hover:brightness-105 text-black font-black text-sm uppercase tracking-wider flex items-center gap-2.5 shadow-lg shadow-[#D4AF37]/20 transition-all active:scale-95 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 text-black shrink-0" />
          <span>Retour à l'application AfriSOS</span>
        </button>
        <p className="text-[11px] font-mono text-[#57524D] dark:text-gray-400 mt-2">
          Quitter le Centre de Déploiement et revenir à l'espace citoyen
        </p>
      </div>

    </div>
  );
};
