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
  Power
} from 'lucide-react';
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

const CATEGORIES: { id: ModuleCategory | 'all'; label: string; icon: any }[] = [
  { id: 'all', label: 'Toutes les catégories', icon: Layers },
  { id: 'core', label: 'Cœur & Navigation', icon: Globe },
  { id: 'safety', label: 'Sécurité & Alertes', icon: AlertOctagon },
  { id: 'intelligence', label: 'Intelligence & IA', icon: Sparkles },
  { id: 'mobility', label: 'Mobilité & Trajets', icon: Compass },
  { id: 'community', label: 'Communauté & Sentinelles', icon: Users },
  { id: 'services', label: 'Services & Dépannage', icon: Wrench },
  { id: 'business', label: 'Espace Pro & Flottes', icon: Briefcase },
  { id: 'finance', label: 'Finances & Wallet', icon: Wallet },
  { id: 'account', label: 'Profil & Citoyen', icon: UserCheck },
  { id: 'support', label: 'Assistance & FAQ', icon: HelpCircle },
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
    case 'settings': return Sliders;
    case 'pwa_diagnostic': return Smartphone;
    case 'founder_throne': return Crown;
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
  initialCenterTab?: 'preview' | 'modules' | 'countries' | 'fonts' | 'audit';
}

export const FounderDeploymentCenter: React.FC<FounderDeploymentCenterProps> = ({
  initialCenterTab = 'preview'
}) => {
  const { 
    modulesList, 
    stats, 
    updateModule, 
    resetModule, 
    resetAllModules,
    isSuperFounder 
  } = useModuleRegistry();

  const {
    countriesList,
    updateCountry,
    resetCountry
  } = useCountryRegistry();

  const { firebaseUser, user } = useAuth();
  const currentEmail = (firebaseUser?.email || user?.email || '').toLowerCase().trim();

  // Tabs
  const [activeCenterTab, setActiveCenterTab] = useState<'preview' | 'modules' | 'countries' | 'fonts' | 'audit'>(initialCenterTab);
  const [disabledFonts, setDisabledFontsState] = useState<string[]>(getDisabledFonts());

  useEffect(() => {
    if (initialCenterTab) {
      setActiveCenterTab(initialCenterTab);
    }
  }, [initialCenterTab]);

  const handleToggleFontStatus = (fontId: string) => {
    const current = getDisabledFonts();
    let updated: string[];
    if (current.includes(fontId)) {
      updated = current.filter(id => id !== fontId);
    } else {
      updated = [...current, fontId];
    }
    setDisabledFonts(updated);
    setDisabledFontsState(updated);
    setToastMessage({ text: `Police ${fontId} ${updated.includes(fontId) ? 'désactivée' : 'activée'} avec succès`, type: 'success' });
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
      showToast('Accès restreint au Super Fondateur (jhs.kmj7@gmail.com)', 'error');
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
          if (success) {
            setModuleDrafts(prev => ({
              ...prev,
              [mod.id]: { ...(prev[mod.id] || mod), status: targetStatus, isCitizenVisible: targetVisibility }
            }));
            showToast(`Module "${mod.name}" passé à : ${statusObj?.label || targetStatus}`, 'success');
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
          if (success) {
            showToast(`Configuration du module "${draft.name}" enregistrée !`, 'success');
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
          if (success) {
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
  const filteredModules = useMemo(() => {
    return modulesList.filter((m) => {
      const matchesSearch = 
        m.name.toLowerCase().includes(moduleSearch.toLowerCase()) ||
        m.id.toLowerCase().includes(moduleSearch.toLowerCase()) ||
        m.shortDescription.toLowerCase().includes(moduleSearch.toLowerCase()) ||
        m.route.toLowerCase().includes(moduleSearch.toLowerCase());

      const matchesCat = selectedCategory === 'all' || m.category === selectedCategory;

      let matchesStatus = true;
      if (selectedStatusFilter === 'active') matchesStatus = m.status === 'ACTIVE';
      else if (selectedStatusFilter === 'inactive') matchesStatus = m.status === 'INACTIVE';
      else if (selectedStatusFilter === 'maintenance') matchesStatus = m.status === 'MAINTENANCE';
      else if (selectedStatusFilter === 'coming_soon') matchesStatus = m.status === 'COMING_SOON';
      else if (selectedStatusFilter === 'hidden') matchesStatus = m.status === 'HIDDEN' || m.isCitizenVisible === false;
      else if (selectedStatusFilter === 'visible') matchesStatus = m.status !== 'HIDDEN' && m.isCitizenVisible !== false;
      else if (selectedStatusFilter === 'error') matchesStatus = m.status === 'ERROR';

      return matchesSearch && matchesCat && matchesStatus;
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
                className="p-2 rounded-xl bg-white/5 light:bg-[#F5F2EB] text-gray-400 hover:text-[#171513] dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-2 text-xs">
              <p className="text-gray-300 light:text-[#4A453E] leading-relaxed">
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
                className="flex-1 py-3 px-4 rounded-2xl bg-white/5 light:bg-[#F5F2EB] border border-white/10 light:border-[#E5E0D5] text-xs font-mono font-bold text-gray-300 light:text-[#6B6661] hover:bg-white/10 min-h-[44px]"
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
      <div className="p-4 sm:p-5 rounded-3xl bg-gradient-to-b from-[#101426] via-[#0A0D18] to-[#080B12] light:from-[#F5F0E6] light:to-[#FFFFFF] border border-[#D4AF37]/40 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37]">
                <Crown className="w-4 h-4" />
              </div>
              <span className="text-[11px] font-mono font-black uppercase text-[#D4AF37] tracking-wider">
                Console Souveraine de Commandement
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-black font-serif text-[#171513] dark:text-white">
              Centre de Déploiement & Registre Opérationnel
            </h2>
            <p className="text-xs text-gray-400 light:text-[#6B6661] leading-relaxed max-w-2xl">
              Contrôle granulaire et temps réel de l'activation des modules AfriSOS, déploiement des pays et traçabilité immuable des actions.
            </p>
          </div>

          <div className="hidden sm:flex flex-col items-end shrink-0 space-y-1">
            <span className="text-[10px] font-mono text-gray-400">État de synchronisation :</span>
            <span className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded-full border ${
              savingId 
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse' 
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            }`}>
              {savingId ? '🔄 Synchronisation...' : '🟢 Synchronisé (Firestore)'}
            </span>
          </div>
        </div>

        {/* STATS CHIPS BAR */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-gray-800/80 light:border-[#E5E0D5]">
          <div className="p-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Actifs</span>
            </div>
            <span className="text-sm font-mono font-black text-emerald-300">{stats.active}</span>
          </div>

          <div className="p-2.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-rose-400">
              <Ban className="w-3.5 h-3.5" />
              <span>Désactivés</span>
            </div>
            <span className="text-sm font-mono font-black text-rose-300">{stats.inactive}</span>
          </div>

          <div className="p-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-amber-400">
              <Wrench className="w-3.5 h-3.5" />
              <span>Maintenance</span>
            </div>
            <span className="text-sm font-mono font-black text-amber-300">{stats.maintenance}</span>
          </div>

          <div className="p-2.5 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-[#D4AF37]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Bientôt</span>
            </div>
            <span className="text-sm font-mono font-black text-[#FFE58F]">{stats.comingSoon}</span>
          </div>

          <div className="p-2.5 rounded-2xl bg-blue-500/10 border border-blue-500/25 flex items-center justify-between col-span-2 sm:col-span-1">
            <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-blue-400">
              <Globe className="w-3.5 h-3.5" />
              <span>Territoires</span>
            </div>
            <span className="text-sm font-mono font-black text-blue-300">{countriesList.length}</span>
          </div>
        </div>
      </div>

      {/* 4. TABS NAVIGATION */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-[#0A0D18] light:bg-[#F5F2EB] border border-gray-800/80 light:border-[#E5E0D5] pb-1 sm:pb-1.5">
        <button
          type="button"
          onClick={() => setActiveCenterTab('preview')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all min-h-[44px] shrink-0 sm:shrink ${
            activeCenterTab === 'preview'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-gray-400 hover:text-white light:text-[#6B6661] light:hover:text-[#171513]'
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>APP — Aperçu & Contrôle</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveCenterTab('modules')}
          className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-mono font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all min-h-[44px] shrink-0 sm:shrink ${
            activeCenterTab === 'modules'
              ? 'bg-[#D4AF37] text-black shadow-md'
              : 'text-gray-400 hover:text-white light:text-[#6B6661] light:hover:text-[#171513]'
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
          <span>Polices ({[
            { id: 'inter', name: 'Inter' },
            { id: 'roboto', name: 'Roboto' },
            { id: 'jakarta', name: 'Plus Jakarta Sans' },
            { id: 'caveat', name: 'Caveat' },
            { id: 'dancing', name: 'Dancing Script' },
            { id: 'marck', name: 'Marck Script' },
            { id: 'pacifico', name: 'Pacifico' },
            { id: 'satisfy', name: 'Satisfy' },
            { id: 'greatvibes', name: 'Great Vibes' },
            { id: 'kalam', name: 'Kalam' },
            { id: 'sacramento', name: 'Sacramento' },
            { id: 'playfair', name: 'Playfair Display' },
            { id: 'barlow', name: 'Barlow Condensed' },
            { id: 'system', name: 'Système' }
          ].filter(f => !disabledFonts.includes(f.id)).length}/14)</span>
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
      </div>

      {/* ========================================================================= */}
      {/* SECTION : APP — APERÇU MINIATURE & CONTRÔLE SOUVERAIN                    */}
      {/* ========================================================================= */}
      {activeCenterTab === 'preview' && (
        <AppPreviewControl />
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
                      : 'bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-gray-400 light:text-[#6B6661]'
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
                        : 'bg-white/5 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] text-gray-400'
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
                const isOpen = openModuleId === mod.id;
                const draft = moduleDrafts[mod.id] || mod;
                const ModIcon = getModuleIcon(mod.id, mod.category);
                const isSaving = savingId === mod.id;

                return (
                  <div
                    key={mod.id}
                    className={`rounded-3xl border transition-all overflow-hidden ${
                      isOpen
                        ? 'bg-[#0A0D18] light:bg-[#FAF7F0] border-[#D4AF37] shadow-xl ring-1 ring-[#D4AF37]/30'
                        : 'bg-[#080B12] light:bg-[#FFFFFF] border-gray-800/80 light:border-[#E5E0D5] hover:border-[#D4AF37]/40 shadow-sm'
                    }`}
                  >
                    {/* ACCORDION HEADER */}
                    <button
                      type="button"
                      onClick={() => toggleModuleAccordion(mod)}
                      className="w-full p-3.5 sm:p-4 text-left flex items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="p-1 rounded-lg bg-white/5 light:bg-[#F5F2EB] text-[#D4AF37] shrink-0">
                          {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </div>

                        <div className="p-2.5 rounded-2xl bg-white/5 light:bg-[#F5F2EB] border border-gray-800 light:border-[#E5E0D5] text-[#D4AF37] shrink-0">
                          <ModIcon className="w-4 h-4" />
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-xs sm:text-sm font-black text-[#171513] dark:text-white truncate">
                              {mod.name}
                            </h3>
                            <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-md bg-white/5 light:bg-[#E5E0D5] text-gray-400 light:text-[#6B6661] uppercase">
                              {mod.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-gray-400 light:text-[#6B6661] truncate max-w-md">
                            {mod.shortDescription}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        {getModuleStatusBadge(mod.status)}
                        <span className={`text-[9px] font-mono font-extrabold px-2 py-0.5 rounded-full border ${
                          mod.isCitizenVisible !== false
                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                            : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                        }`}>
                          {mod.isCitizenVisible !== false ? '👁️ AFFICHÉ' : '🙈 MASQUÉ'}
                        </span>
                      </div>
                    </button>

                    {/* ACCORDION CONTENT */}
                    {isOpen && (
                      <div className="px-4 pb-4 pt-2 border-t border-gray-800/80 light:border-[#E5E0D5] space-y-4 bg-black/20 light:bg-white animate-in fade-in duration-200">
                        
                        {/* 1. QUICK DIRECT ACTIONS BAR */}
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-mono font-black uppercase text-[#D4AF37] block">
                            Actions Directes d'État Opérationnel :
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {/* Activer */}
                            <button
                              type="button"
                              onClick={() => handleQuickModuleStatusChange(mod, 'ACTIVE')}
                              disabled={isSaving || mod.status === 'ACTIVE'}
                              className={`p-2.5 rounded-2xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[44px] ${
                                mod.status === 'ACTIVE'
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 cursor-default ring-1 ring-emerald-500'
                                  : 'bg-emerald-500/5 hover:bg-emerald-500/15 text-emerald-400 border-emerald-500/20'
                              }`}
                            >
                              <CheckCircle2 className="w-4 h-4" />
                              <span>Activer (🟢)</span>
                            </button>

                            {/* Désactiver */}
                            <button
                              type="button"
                              onClick={() => handleQuickModuleStatusChange(mod, 'INACTIVE')}
                              disabled={isSaving || mod.status === 'INACTIVE'}
                              className={`p-2.5 rounded-2xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[44px] ${
                                mod.status === 'INACTIVE'
                                  ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 cursor-default ring-1 ring-rose-500'
                                  : 'bg-rose-500/5 hover:bg-rose-500/15 text-rose-400 border-rose-500/20'
                              }`}
                            >
                              <Ban className="w-4 h-4" />
                              <span>Désactiver (⚪)</span>
                            </button>

                            {/* Maintenance */}
                            <button
                              type="button"
                              onClick={() => handleQuickModuleStatusChange(mod, 'MAINTENANCE')}
                              disabled={isSaving || mod.status === 'MAINTENANCE'}
                              className={`p-2.5 rounded-2xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[44px] ${
                                mod.status === 'MAINTENANCE'
                                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 cursor-default ring-1 ring-amber-500'
                                  : 'bg-amber-500/5 hover:bg-amber-500/15 text-amber-400 border-amber-500/20'
                              }`}
                            >
                              <Wrench className="w-4 h-4" />
                              <span>Maintenance (🟡)</span>
                            </button>

                            {/* Bientôt disponible */}
                            <button
                              type="button"
                              onClick={() => handleQuickModuleStatusChange(mod, 'COMING_SOON')}
                              disabled={isSaving || mod.status === 'COMING_SOON'}
                              className={`p-2.5 rounded-2xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[44px] ${
                                mod.status === 'COMING_SOON'
                                  ? 'bg-[#D4AF37]/20 text-[#FFE58F] border-[#D4AF37]/50 cursor-default ring-1 ring-[#D4AF37]'
                                  : 'bg-[#D4AF37]/5 hover:bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/20'
                              }`}
                            >
                              <Sparkles className="w-4 h-4" />
                              <span>Bientôt dispo (🟡)</span>
                            </button>
                          </div>
                        </div>

                        {/* 2. VISIBILITÉ CITOYENNE GLOBALE (AFFICHÉ / MASQUÉ) */}
                        <div className="space-y-2 p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5]">
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <label className="text-[11px] font-mono font-black uppercase text-[#D4AF37] block">
                              Visibilité Citoyenne ({mod.name}) :
                            </label>
                            <span className={`text-[10px] font-mono font-black px-2.5 py-0.5 rounded-full border ${
                              draft.isCitizenVisible !== false 
                                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' 
                                : 'bg-rose-500/20 text-rose-400 border-rose-500/40'
                            }`}>
                              {draft.isCitizenVisible !== false ? '👁️ AFFICHÉ AUX CITOYENS' : '🙈 MASQUÉ AUX CITOYENS'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => handleToggleModuleVisibility(mod, true)}
                              disabled={isSaving || draft.isCitizenVisible !== false}
                              className={`p-2.5 rounded-2xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[44px] ${
                                draft.isCitizenVisible !== false
                                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500 cursor-default ring-1 ring-emerald-500'
                                  : 'bg-white/5 light:bg-[#FFFFFF] border-gray-800 light:border-[#E5E0D5] text-gray-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:border-emerald-500'
                              }`}
                            >
                              <Eye className="w-4 h-4 text-emerald-400" />
                              <span>AFFICHÉ (Visible)</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleToggleModuleVisibility(mod, false)}
                              disabled={isSaving || draft.isCitizenVisible === false}
                              className={`p-2.5 rounded-2xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[44px] ${
                                draft.isCitizenVisible === false
                                  ? 'bg-rose-500/20 text-rose-300 border-rose-500 cursor-default ring-1 ring-rose-500'
                                  : 'bg-white/5 light:bg-[#FFFFFF] border-gray-800 light:border-[#E5E0D5] text-gray-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-500'
                              }`}
                            >
                              <EyeOff className="w-4 h-4 text-rose-400" />
                              <span>MASQUÉ (Retiré)</span>
                            </button>
                          </div>

                          <p className="text-[10.5px] text-gray-400 light:text-[#6B6661] pt-0.5 leading-relaxed">
                            {draft.isCitizenVisible !== false
                              ? "• AFFICHÉ : Le module est visible par les citoyens sur les surfaces configurées ci-dessous."
                              : "• MASQUÉ : Totalement retiré de l'interface citoyenne (nav, menu, accueil, explorer, profil). Aucun bouton, aucun espace vide."
                            }
                          </p>
                        </div>

                        {/* 2. ADVANCED AVAILABILITY SELECTOR */}
                        <div className="space-y-2">
                          <label className="text-[11px] font-mono font-black uppercase text-gray-400 light:text-[#6B6661] block">
                            Registre détaillé de Disponibilité :
                          </label>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {MODULE_STATUS_OPTIONS.map((opt) => {
                              const isSelected = draft.status === opt.status;
                              const Icon = opt.icon;
                              return (
                                <button
                                  type="button"
                                  key={opt.status}
                                  onClick={() => setModuleDrafts(prev => ({
                                    ...prev,
                                    [mod.id]: { ...draft, status: opt.status }
                                  }))}
                                  className={`p-2.5 rounded-2xl border text-left flex items-center gap-2.5 transition-all ${
                                    isSelected
                                      ? `${opt.bg} ${opt.border} ring-1 ring-[#D4AF37]`
                                      : 'bg-white/5 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5]'
                                  }`}
                                >
                                  <div className={`p-1.5 rounded-xl ${opt.bg} ${opt.color}`}>
                                    <Icon className="w-3.5 h-3.5" />
                                  </div>
                                  <div className="min-w-0">
                                    <span className={`text-xs font-bold block ${isSelected ? opt.color : 'text-[#171513] dark:text-white'}`}>
                                      {opt.label}
                                    </span>
                                    <span className="text-[9.5px] text-gray-400 block truncate">
                                      {opt.desc}
                                    </span>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* 3. TECHNICAL DEPENDENCIES */}
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-mono font-black uppercase text-gray-400 light:text-[#6B6661] block">
                            Dépendances Techniques & Services Requis :
                          </label>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {mod.dependencies && mod.dependencies.length > 0 ? (
                              mod.dependencies.map((dep, idx) => (
                                <span 
                                  key={idx}
                                  className="px-2.5 py-1 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-300 font-mono text-[10px] font-bold"
                                >
                                  📦 {dep}
                                </span>
                              ))
                            ) : (
                              <span className="text-[10px] text-gray-500 font-mono">Aucune dépendance externe critique déclarée</span>
                            )}
                          </div>
                        </div>

                        {/* 4. VISIBILITY SURFACES TOGGLES */}
                        <div className="space-y-2">
                          <label className="text-[11px] font-mono font-black uppercase text-gray-400 light:text-[#6B6661] block">
                            Surfaces de Visibilité Applicative :
                          </label>
                          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                            {[
                              { key: 'showInNav', label: 'Barre Nav Bas' },
                              { key: 'showInDrawer', label: 'Menu Drawer' },
                              { key: 'showInHome', label: 'Écran Accueil' },
                              { key: 'showInExplore', label: 'Page Explorer' },
                              { key: 'showInProfile', label: 'Profil Citoyen' }
                            ].map((surf) => {
                              const isChecked = Boolean((draft as any)[surf.key]);
                              return (
                                <button
                                  type="button"
                                  key={surf.key}
                                  onClick={() => setModuleDrafts(prev => ({
                                    ...prev,
                                    [mod.id]: { ...draft, [surf.key]: !isChecked }
                                  }))}
                                  className={`p-2 rounded-2xl border text-xs font-mono font-bold flex items-center justify-between gap-2 transition-all ${
                                    isChecked
                                      ? 'bg-[#D4AF37]/15 border-[#D4AF37]/50 text-[#D4AF37]'
                                      : 'bg-white/5 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5] text-gray-500'
                                  }`}
                                >
                                  <span className="truncate text-[10px]">{surf.label}</span>
                                  <div className={`w-3.5 h-3.5 rounded-full flex items-center justify-center text-[9px] ${
                                    isChecked ? 'bg-[#D4AF37] text-black font-black' : 'bg-gray-800 text-gray-600'
                                  }`}>
                                    {isChecked ? '✓' : '×'}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* 5. CUSTOM MESSAGES INPUTS */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="space-y-1">
                            <label className="text-[10px] font-mono text-gray-400 uppercase block">
                              Message personnalisé en cas de maintenance :
                            </label>
                            <input
                              type="text"
                              value={draft.maintenanceMessage || ''}
                              onChange={(e) => setModuleDrafts(prev => ({
                                ...prev,
                                [mod.id]: { ...draft, maintenanceMessage: e.target.value }
                              }))}
                              placeholder="Ex: Mise à niveau de sécurité en cours..."
                              className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white outline-none"
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] font-mono text-gray-400 uppercase block">
                              Message de teaser pour Bientôt disponible :
                            </label>
                            <input
                              type="text"
                              value={draft.comingSoonMessage || ''}
                              onChange={(e) => setModuleDrafts(prev => ({
                                ...prev,
                                [mod.id]: { ...draft, comingSoonMessage: e.target.value }
                              }))}
                              placeholder="Ex: Déploiement planifié pour la semaine prochaine..."
                              className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white outline-none"
                            />
                          </div>
                        </div>

                        {/* 6. ACTION BUTTONS */}
                        <div className="flex items-center gap-2 pt-2 border-t border-gray-800/80 light:border-[#E5E0D5]">
                          <button
                            type="button"
                            onClick={() => handleResetModule(mod)}
                            className="px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs font-mono text-gray-300 hover:text-rose-400 transition-colors"
                          >
                            <RotateCcw className="w-3.5 h-3.5 inline mr-1" />
                            <span>Réinitialiser</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSaveModuleDraft(mod)}
                            disabled={isSaving}
                            className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black text-xs font-black font-mono uppercase tracking-wider flex items-center justify-center gap-2 shadow-md disabled:opacity-50 min-h-[44px]"
                          >
                            {isSaving ? (
                              <span>Enregistrement en cours...</span>
                            ) : (
                              <>
                                <Save className="w-4 h-4" />
                                <span>Enregistrer les modifications</span>
                              </>
                            )}
                          </button>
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

          {/* COUNTRIES ACCORDION LIST */}
          <div className="space-y-2.5">
            {filteredCountries.map((country) => {
              const isOpen = openCountryCode === country.code;
              const draft = countryDrafts[country.code] || country;
              const isSaving = savingId === country.code;

              return (
                <div
                  key={country.code}
                  className={`rounded-3xl border transition-all overflow-hidden ${
                    isOpen
                      ? 'bg-[#0A0D18] light:bg-[#FAF7F0] border-[#D4AF37] shadow-xl ring-1 ring-[#D4AF37]/30'
                      : 'bg-[#080B12] light:bg-[#FFFFFF] border-gray-800/80 light:border-[#E5E0D5] hover:border-[#D4AF37]/40 shadow-sm'
                  }`}
                >
                  {/* ACCORDION HEADER */}
                  <button
                    type="button"
                    onClick={() => toggleCountryAccordion(country)}
                    className="w-full p-3.5 sm:p-4 text-left flex items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-1 rounded-lg bg-white/5 light:bg-[#F5F2EB] text-[#D4AF37] shrink-0">
                        {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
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
                    </div>
                  </button>

                  {/* ACCORDION CONTENT */}
                  {isOpen && (
                    <div className="px-4 pb-4 pt-2 border-t border-gray-800/80 light:border-[#E5E0D5] space-y-4 bg-black/20 light:bg-white animate-in fade-in duration-200">
                      
                      {/* CITIZEN VISIBILITY CONTROL (INDEPENDENT FROM OPERATIONAL STATUS) */}
                      <div className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-mono font-black uppercase text-[#D4AF37] flex items-center gap-1.5">
                            {draft.isCitizenVisible !== false ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-amber-400" />}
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
                        <p className="text-[10px] text-gray-400 light:text-[#6B6661] leading-normal">
                          Contrôle indépendant du statut opérationnel. Un territoire MASQUÉ est totalement retiré des interfaces citoyennes sans laisser d'espace vide.
                        </p>
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleToggleCountryVisibility(country, true)}
                            disabled={isSaving}
                            className={`p-2.5 rounded-xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[44px] ${
                              draft.isCitizenVisible !== false
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 ring-1 ring-emerald-500'
                                : 'bg-white/5 hover:bg-white/10 text-gray-400 border-gray-800'
                            }`}
                          >
                            <Eye className="w-4 h-4" />
                            <span>👁 AFFICHÉ</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleToggleCountryVisibility(country, false)}
                            disabled={isSaving}
                            className={`p-2.5 rounded-xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[44px] ${
                              draft.isCitizenVisible === false
                                ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 ring-1 ring-amber-500'
                                : 'bg-white/5 hover:bg-white/10 text-gray-400 border-gray-800'
                            }`}
                          >
                            <EyeOff className="w-4 h-4" />
                            <span>🙈 MASQUÉ</span>
                          </button>
                        </div>
                      </div>

                      {/* QUICK DIRECT ACTIONS */}
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-mono font-black uppercase text-[#D4AF37] block">
                          Contrôle Rapide du Déploiement :
                        </label>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                          <button
                            type="button"
                            onClick={() => handleQuickCountryStatusChange(country, 'ACTIVE')}
                            disabled={isSaving || country.status === 'ACTIVE'}
                            className={`p-2.5 rounded-2xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[44px] ${
                              country.status === 'ACTIVE'
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50 cursor-default ring-1 ring-emerald-500'
                                : 'bg-emerald-500/5 hover:bg-emerald-500/15 text-emerald-400 border-emerald-500/20'
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Déployer (🟢)</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleQuickCountryStatusChange(country, 'COMING_SOON')}
                            disabled={isSaving || country.status === 'COMING_SOON'}
                            className={`p-2.5 rounded-2xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[44px] ${
                              country.status === 'COMING_SOON'
                                ? 'bg-[#D4AF37]/20 text-[#FFE58F] border-[#D4AF37]/50 cursor-default ring-1 ring-[#D4AF37]'
                                : 'bg-[#D4AF37]/5 hover:bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/20'
                            }`}
                          >
                            <Sparkles className="w-4 h-4" />
                            <span>En déploiement (🟡)</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleQuickCountryStatusChange(country, 'INACTIVE')}
                            disabled={isSaving || country.status === 'INACTIVE'}
                            className={`p-2.5 rounded-2xl border text-xs font-mono font-bold flex items-center justify-center gap-2 transition-all min-h-[44px] col-span-2 sm:col-span-1 ${
                              country.status === 'INACTIVE'
                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/50 cursor-default ring-1 ring-rose-500'
                                : 'bg-rose-500/5 hover:bg-rose-500/15 text-rose-400 border-rose-500/20'
                            }`}
                          >
                            <Ban className="w-4 h-4" />
                            <span>Désactiver (⚪)</span>
                          </button>
                        </div>
                      </div>

                      {/* DETAILED STATUS SELECTOR */}
                      <div className="space-y-2">
                        <label className="text-[11px] font-mono font-black uppercase text-gray-400 light:text-[#6B6661] block">
                          Statut Administratif du Territoire :
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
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
                                className={`p-2.5 rounded-2xl border text-left flex items-center gap-2.5 transition-all ${
                                  isSelected
                                    ? `${opt.bg} ${opt.border} ring-1 ring-[#D4AF37]`
                                    : 'bg-white/5 light:bg-[#FAF7F0] border-gray-800 light:border-[#E5E0D5]'
                                }`}
                              >
                                <div className={`p-1.5 rounded-xl ${opt.bg} ${opt.color}`}>
                                  <Icon className="w-3.5 h-3.5" />
                                </div>
                                <div className="min-w-0">
                                  <span className={`text-xs font-bold block ${isSelected ? opt.color : 'text-[#171513] dark:text-white'}`}>
                                    {opt.label}
                                  </span>
                                  <span className="text-[9.5px] text-gray-400 block truncate">
                                    {opt.desc}
                                  </span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Custom Status Badge Text */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-mono text-gray-400 uppercase block">
                          Texte du Badge d'État affiché aux citoyens (ex: Bientôt disponible Q4) :
                        </label>
                        <input
                          type="text"
                          value={draft.statusBadge || ''}
                          onChange={(e) => setCountryDrafts(prev => ({
                            ...prev,
                            [country.code]: { ...draft, statusBadge: e.target.value }
                          }))}
                          placeholder="Ex: Bientôt disponible..."
                          className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white outline-none"
                        />
                      </div>

                      {/* Announcement text */}
                      <div className="space-y-1">
                        <label className="text-[10px] font-mono text-gray-400 uppercase block">
                          Message d'information territoriale (bandeau d'accueil) :
                        </label>
                        <textarea
                          value={draft.announcement || ''}
                          onChange={(e) => setCountryDrafts(prev => ({
                            ...prev,
                            [country.code]: { ...draft, announcement: e.target.value }
                          }))}
                          placeholder="Informations spécifiques au déploiement du pays..."
                          rows={2}
                          className="w-full p-2.5 rounded-xl bg-black/40 light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs text-[#171513] dark:text-white outline-none"
                        />
                      </div>

                      {/* Action buttons */}
                      <div className="flex items-center gap-2 pt-2 border-t border-gray-800/80 light:border-[#E5E0D5]">
                        <button
                          type="button"
                          onClick={() => handleResetCountry(country)}
                          className="px-3.5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-xs font-mono text-gray-300 hover:text-rose-400 transition-colors"
                        >
                          <RotateCcw className="w-3.5 h-3.5 inline mr-1" />
                          <span>Réinitialiser</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSaveCountryDraft(country)}
                          disabled={isSaving}
                          className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black text-xs font-black font-mono uppercase tracking-wider flex items-center justify-center gap-2 shadow-md disabled:opacity-50 min-h-[44px]"
                        >
                          {isSaving ? (
                            <span>Sauvegarde en cours...</span>
                          ) : (
                            <>
                              <Save className="w-4 h-4" />
                              <span>Enregistrer le Territoire</span>
                            </>
                          )}
                        </button>
                      </div>

                    </div>
                  )}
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

    </div>
  );
};
