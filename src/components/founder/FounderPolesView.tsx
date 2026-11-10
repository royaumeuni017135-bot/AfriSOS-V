import React, { useState, useMemo } from 'react';
import { 
  ChevronRight, 
  BarChart3, 
  Activity, 
  Rocket, 
  Wrench, 
  Radio, 
  Cpu, 
  AlertOctagon, 
  ShieldCheck, 
  ShieldAlert, 
  Bell, 
  Globe, 
  MapPin, 
  Compass, 
  Users, 
  Shield, 
  Wallet, 
  Briefcase, 
  MessageSquare, 
  Star, 
  FileText, 
  Server,
  ArrowLeft,
  Sparkles,
  HelpCircle,
  UserSearch
} from 'lucide-react';
import { Incident } from '../../types';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useCountryRegistry } from '../../context/CountryRegistryContext';
import { FounderTab } from './founderTypes';

interface FounderPolesViewProps {
  incidents: Incident[];
  sentinelsList: any[];
  onNavigateTab: (tab: FounderTab) => void;
  onBackToOverview: () => void;
}

type StrategicClusterId = 'all' | 'governance' | 'security' | 'territory' | 'ecosystem';

interface FounderModuleCard {
  id: FounderTab;
  title: string;
  description: string;
  icon: React.ElementType;
  cluster: 'governance' | 'security' | 'territory' | 'ecosystem';
  badge?: string | number;
  badgeVariant?: 'danger' | 'warning' | 'gold' | 'emerald' | 'cyan';
  statusLabel?: string;
}

interface StrategicPoleConfig {
  id: 'governance' | 'security' | 'territory' | 'ecosystem';
  name: string;
  headerTitle: string;
  subtitle: string;
  icon: string;
  bgClasses: string;
  borderClasses: string;
  modules: FounderModuleCard[];
}

export const FounderPolesView: React.FC<FounderPolesViewProps> = ({
  incidents,
  sentinelsList = [],
  onNavigateTab,
  onBackToOverview
}) => {
  const { stats, modulesList } = useModuleRegistry();
  const { countriesList } = useCountryRegistry();

  const [activeCluster, setActiveCluster] = useState<StrategicClusterId>('all');

  const criticalIncidentsCount = incidents.filter(i => i.severity === 'critique').length;
  const pendingModerationCount = incidents.filter(i => i.confirmationsCount < 3).length;
  const activeSentinelsCount = sentinelsList.length;
  const hiddenModulesCount = modulesList.filter(m => m.status === 'HIDDEN' || m.isCitizenVisible === false).length;

  const ALL_MODULES: FounderModuleCard[] = useMemo(() => [
    // ==================== PÔLE 1 : GOUVERNANCE & DÉPLOIEMENT ====================
    {
      id: 'overview',
      title: 'Vue Souveraine',
      description: 'Cockpit centralisé, métriques temps réel et synthèse décisionnelle',
      icon: BarChart3,
      cluster: 'governance',
      badge: 'Principal',
      badgeVariant: 'gold',
      statusLabel: 'Actif'
    },
    {
      id: 'home-studio',
      title: 'Studio de l’Accueil',
      description: 'Organisation des sections de l’accueil, aperçu Mobile/PC et position de la barre inférieure',
      icon: Rocket,
      cluster: 'governance',
      badge: 'Studio',
      badgeVariant: 'gold',
      statusLabel: 'Accueil'
    },
    {
      id: 'command',
      title: 'Commandement Direct',
      description: 'Météo réseau temps réel, flux des déclarations et supervision directe',
      icon: Activity,
      cluster: 'governance',
      badge: 'Live',
      badgeVariant: 'cyan',
      statusLabel: 'Temps réel'
    },
    {
      id: 'deployment',
      title: 'Déploiement & Modules',
      description: `${stats.active} actifs · ${hiddenModulesCount} masqués · ${modulesList.length} au registre`,
      icon: Rocket,
      cluster: 'governance',
      badge: `${stats.active}/${modulesList.length}`,
      badgeVariant: 'gold',
      statusLabel: 'Registre'
    },
    {
      id: 'maintenance',
      title: 'Centre de Maintenance',
      description: 'Bascule granulaire des états de maintenance et messages personnalisés',
      icon: Wrench,
      cluster: 'governance',
      badge: stats.maintenance > 0 ? `${stats.maintenance} en cours` : 'Opérationnel',
      badgeVariant: stats.maintenance > 0 ? 'warning' : 'emerald',
      statusLabel: 'Travaux'
    },
    {
      id: 'broadcast',
      title: 'Décrets Souverains',
      description: 'Promulgation d\'annonces officielles et diffusion push d\'autorité',
      icon: Radio,
      cluster: 'governance',
      statusLabel: 'Diffusion'
    },
    {
      id: 'services',
      title: 'Services & Prestataires',
      description: 'Catalogue des services, assignation & flux temps réel',
      icon: Wrench,
      cluster: 'governance',
      statusLabel: 'Services'
    },
    {
      id: 'trends',
      title: 'Module Tendances',
      description: 'Épinglage, règles automatiques et carrousel d\'accueil',
      icon: Sparkles,
      cluster: 'governance',
      badgeVariant: 'gold',
      statusLabel: 'Tendances'
    },
    {
      id: 'legal-texts',
      title: 'Textes Légaux & Charte',
      description: 'Gestion des CGU, mentions légales, charte d\'engagement et décrets',
      icon: FileText,
      cluster: 'governance',
      badge: 'Légal',
      badgeVariant: 'gold',
      statusLabel: 'Légal'
    },
    {
      id: 'about-page',
      title: 'Qui est derrière AfriSOS',
      description: 'Ma photo, mon nom et mon mot affichés sur la page publique « À propos »',
      icon: Users,
      cluster: 'governance',
      badge: 'Public',
      badgeVariant: 'gold',
      statusLabel: 'Page publique'
    },
    {
      id: 'faq-questions',
      title: 'Questions FAQ & Guide',
      description: 'Questions fréquentes, guides certifiés et assistance citoyens',
      icon: HelpCircle,
      cluster: 'governance',
      statusLabel: 'FAQ'
    },

    // ==================== PÔLE 2 : SÉCURITÉ, IA RAPHAËL & URGENCES SOS (5) ====================
    {
      id: 'engine',
      title: 'Moteur AI Raphaël',
      description: 'Supervision de l\'intelligence artificielle, modèles, clés et routage d\'urgence',
      icon: Cpu,
      cluster: 'security',
      badge: 'Raphaël v2',
      badgeVariant: 'cyan',
      statusLabel: 'Superviseur'
    },
    {
      id: 'emergency',
      title: 'Incidents & SOS',
      description: `${criticalIncidentsCount} critiques · ${incidents.length} signalements enregistrés`,
      icon: AlertOctagon,
      cluster: 'security',
      badge: criticalIncidentsCount > 0 ? `${criticalIncidentsCount} critique(s)` : `${incidents.length} total`,
      badgeVariant: criticalIncidentsCount > 0 ? 'danger' : 'gold',
      statusLabel: 'Urgences'
    },
    {
      id: 'sentinels',
      title: 'Sentinelles & Rangs',
      description: `${activeSentinelsCount} veilleurs actifs et accrédités au réseau citoyen`,
      icon: ShieldCheck,
      cluster: 'security',
      badge: activeSentinelsCount > 0 ? `${activeSentinelsCount} veilleurs` : undefined,
      badgeVariant: 'emerald',
      statusLabel: 'Protection'
    },
    {
      id: 'moderation',
      title: 'Modération & Litiges',
      description: `${pendingModerationCount} signalements en attente de vérification communautaire`,
      icon: ShieldAlert,
      cluster: 'security',
      badge: pendingModerationCount > 0 ? `${pendingModerationCount} en attente` : 'À jour',
      badgeVariant: pendingModerationCount > 0 ? 'warning' : 'emerald',
      statusLabel: 'Litiges'
    },
    {
      id: 'community-trust',
      title: 'Communauté de confiance',
      description: 'Parrainage, bien arrivé, voisinage, transparence : suivi et interrupteurs',
      icon: UserSearch,
      cluster: 'security',
      badge: 'Nouveau',
      badgeVariant: 'warning',
      statusLabel: 'Masqué par défaut'
    },
    {
      id: 'missing-persons',
      title: 'Personnes disparues',
      description: 'Validation des fiches sensibles, numéros de plainte, informations reçues & purge 30j',
      icon: UserSearch,
      cluster: 'security',
      badge: 'Modération',
      badgeVariant: 'warning',
      statusLabel: 'Masqué par défaut'
    },
    {
      id: 'alerts',
      title: 'Alertes & Priorités',
      description: 'Distribution des notifications prioritaires et canaux de crise',
      icon: Bell,
      cluster: 'security',
      badge: criticalIncidentsCount > 0 ? 'Urgence' : undefined,
      badgeVariant: 'danger',
      statusLabel: 'Notifications'
    },

    // ==================== PÔLE 3 : TERRITOIRE, MOBILITÉ & CARTE (3) ====================
    {
      id: 'map',
      title: 'Carte Tactique Réseau',
      description: 'Visualisation spatiale temps réel des incidents, sentinelles et flottes',
      icon: Globe,
      cluster: 'territory',
      badge: 'Géospatial',
      badgeVariant: 'cyan',
      statusLabel: 'Tactique'
    },
    {
      id: 'territory',
      title: 'Gestion Territoriale',
      description: `${countriesList.length} pays et territoires souverains configurés au registre`,
      icon: MapPin,
      cluster: 'territory',
      badge: `${countriesList.length} pays`,
      badgeVariant: 'emerald',
      statusLabel: 'Territoire'
    },
    {
      id: 'mobility',
      title: 'Mobilité & Corridors',
      description: 'Axes sécurisés B6, escortes de transport et surveillance des trajets',
      icon: Compass,
      cluster: 'territory',
      statusLabel: 'Trajets'
    },

    // ==================== PÔLE 4 : ÉCOSYSTÈME, CITOYENS & FINANCES (8) ====================
    {
      id: 'users',
      title: 'Utilisateurs & Profils',
      description: 'Gestion des comptes citoyens, niveaux de confiance et bannissements',
      icon: Users,
      cluster: 'ecosystem',
      statusLabel: 'Citoyens'
    },
    {
      id: 'administrators',
      title: 'Administrateurs & RBAC',
      description: 'Délégations de droits d\'autorité, rôles et privilèges sécurisés',
      icon: Shield,
      cluster: 'ecosystem',
      badge: 'RBAC',
      badgeVariant: 'gold',
      statusLabel: 'Accréditations'
    },
    {
      id: 'finance',
      title: 'Finances & Trésorerie',
      description: 'Recharges, commissions, abonnements SOS et flux économiques',
      icon: Wallet,
      cluster: 'ecosystem',
      badge: 'Trésorerie',
      badgeVariant: 'emerald',
      statusLabel: 'Monétaire'
    },
    {
      id: 'receipts',
      title: 'Reçus par e-mail',
      description: 'Reçus envoyés après achat ou recharge : envoi automatique et renvoi',
      icon: FileText,
      cluster: 'ecosystem',
      badge: 'Reçus',
      badgeVariant: 'gold',
      statusLabel: 'Reçus'
    },
    {
      id: 'business',
      title: 'Business & Flottes Pro',
      description: 'Comptes Entreprises, prestataires agréés, artisans et flottes B2B',
      icon: Briefcase,
      cluster: 'ecosystem',
      statusLabel: 'B2B Pro'
    },
    {
      id: 'support',
      title: 'Support Citoyen 24/7',
      description: 'Assistance directe, réclamations urgentes et médiation',
      icon: MessageSquare,
      cluster: 'ecosystem',
      statusLabel: 'Assistance'
    },
    {
      id: 'feedback',
      title: 'Retours & Évaluations',
      description: 'Avis, notations d\'incidents et suggestions d\'amélioration',
      icon: Star,
      cluster: 'ecosystem',
      statusLabel: 'Avis'
    },
    {
      id: 'raphael-logs',
      title: 'Audit & Télémétrie Raphaël',
      description: 'Historique immuable de traçabilité, requêtes IA et métriques système',
      icon: FileText,
      cluster: 'ecosystem',
      badge: 'Audit',
      badgeVariant: 'cyan',
      statusLabel: 'Logs'
    },
    {
      id: 'system',
      title: 'Système & Infrastructure',
      description: 'Santé de la base Firestore, passerelles Cloud et état des API',
      icon: Server,
      cluster: 'ecosystem',
      badge: '99.9%',
      badgeVariant: 'emerald',
      statusLabel: 'Infrastructure'
    }
  ], [stats.active, stats.maintenance, modulesList.length, hiddenModulesCount, criticalIncidentsCount, incidents.length, activeSentinelsCount, pendingModerationCount, countriesList.length]);

  const STRATEGIC_POLES: StrategicPoleConfig[] = useMemo(() => [
    {
      id: 'governance',
      name: 'Gouvernance & Déploiement',
      headerTitle: `🏛️ GOUVERNANCE & DÉPLOIEMENT [${ALL_MODULES.filter(m => m.cluster === 'governance').length}]`,
      subtitle: 'Pilotage centralisé, registre souverain des modules, charte légale et décrets officiels',
      icon: '🏛️',
      bgClasses: 'bg-gradient-to-br from-[#FAF7F0] via-white to-[#F5EFE0] dark:from-[#0F1420] dark:via-[#0A0D15] dark:to-[#070A10]',
      borderClasses: 'border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-[0_10px_30px_rgba(212,175,55,0.08)]',
      modules: ALL_MODULES.filter(m => m.cluster === 'governance')
    },
    {
      id: 'security',
      name: 'Sécurité/IA & Urgences',
      headerTitle: '🛡️ SÉCURITÉ/IA & URGENCES [5]',
      subtitle: 'Intelligence Raphaël v2, veilleurs sentinelles et gestion des crises SOS',
      icon: '🛡️',
      bgClasses: 'bg-gradient-to-br from-[#FBF8F2] via-white to-[#F4EEE0] dark:from-[#13111C] dark:via-[#0C0E16] dark:to-[#080A10]',
      borderClasses: 'border-2 border-[#D4AF37]/45 shadow-sm dark:shadow-[0_10px_30px_rgba(225,29,72,0.08)]',
      modules: ALL_MODULES.filter(m => m.cluster === 'security')
    },
    {
      id: 'territory',
      name: 'Territoire & Mobilité',
      headerTitle: '🗺️ TERRITOIRE & MOBILITÉ [3]',
      subtitle: 'Maillage géospatial, subdivisions territoriales et corridors sécurisés',
      icon: '🗺️',
      bgClasses: 'bg-gradient-to-br from-[#F8F5EE] via-white to-[#F0EBE0] dark:from-[#0E1520] dark:via-[#090D15] dark:to-[#060910]',
      borderClasses: 'border-2 border-[#D4AF37]/40 shadow-sm dark:shadow-[0_10px_30px_rgba(56,189,248,0.08)]',
      modules: ALL_MODULES.filter(m => m.cluster === 'territory')
    },
    {
      id: 'ecosystem',
      name: 'Écosystème/Finances & Pro',
      headerTitle: '💼 ÉCOSYSTÈME, FINANCES & PRO [8]',
      subtitle: 'Comptes citoyens, trésorerie monétaire, flottes partenaires et support 24/7',
      icon: '💼',
      bgClasses: 'bg-gradient-to-br from-[#FCF9F3] via-white to-[#F6F1E4] dark:from-[#111624] dark:via-[#0B0E17] dark:to-[#070A12]',
      borderClasses: 'border-2 border-[#D4AF37]/45 shadow-sm dark:shadow-[0_10px_30px_rgba(16,185,129,0.08)]',
      modules: ALL_MODULES.filter(m => m.cluster === 'ecosystem')
    }
  ], [ALL_MODULES]);

  const visiblePoles = useMemo(() => {
    if (activeCluster === 'all') return STRATEGIC_POLES;
    return STRATEGIC_POLES.filter(pole => pole.id === activeCluster);
  }, [activeCluster, STRATEGIC_POLES]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Title block with back arrow */}
      <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800 pb-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToOverview}
            className="p-2 rounded-xl bg-white dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-800 text-gray-500 hover:text-black dark:hover:text-white transition-all cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center"
            title="Retour à l'accueil souverain"
          >
            <ArrowLeft className="w-5 h-5 text-[#8A6A12] dark:text-[#D4AF37]" />
          </button>
          <div>
            <h2 className="text-base sm:text-lg font-black font-serif text-[#171513] dark:text-white uppercase tracking-wider">
              🗺️ PÔLES D'AUTORITÉ STRATÉGIQUES
            </h2>
            <p className="text-xs text-[#57524D] dark:text-gray-400">
              Pilotage modulaire structuré par pôle d'autorité et domaines souverains.
            </p>
          </div>
        </div>
      </div>

      {/* FILTER BAR: SINGLE SCROLLABLE LINE (NO WRAP) */}
      <div 
        id="poles-strategic-clusters-nav"
        className="sticky top-0 z-20 p-2 rounded-2xl bg-white/95 dark:bg-[#0A0D14]/95 backdrop-blur-md border border-[#E5E0D5] dark:border-gray-800 shadow-sm flex items-center transition-colors overflow-x-auto no-scrollbar scroll-smooth"
      >
        <div className="flex items-center gap-1.5 flex-nowrap whitespace-nowrap">
          {/* Onglet Tous les Pôles */}
          <button
            type="button"
            onClick={() => setActiveCluster('all')}
            className={`py-2 px-3 sm:px-4 rounded-xl text-xs font-mono font-black transition-all flex items-center gap-2 cursor-pointer min-h-[40px] shrink-0 ${
              activeCluster === 'all'
                ? 'bg-[#D4AF37] text-black shadow-md border-2 border-[#D4AF37]'
                : 'bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white'
            }`}
          >
            <span>🌟</span>
            <span>Tous les Modules ({ALL_MODULES.length})</span>
          </button>

          {/* Onglet Pôle 1 : Gouvernance */}
          <button
            type="button"
            onClick={() => setActiveCluster('governance')}
            className={`py-2 px-3 sm:px-4 rounded-xl text-xs font-mono font-black transition-all flex items-center gap-2 cursor-pointer min-h-[40px] shrink-0 ${
              activeCluster === 'governance'
                ? 'bg-[#D4AF37] text-black shadow-md border-2 border-[#D4AF37]'
                : 'bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white'
            }`}
          >
            <span>🏛️</span>
            <span>Gouvernance [{ALL_MODULES.filter(m => m.cluster === 'governance').length}]</span>
          </button>

          {/* Onglet Pôle 2 : Sécurité */}
          <button
            type="button"
            onClick={() => setActiveCluster('security')}
            className={`py-2 px-3 sm:px-4 rounded-xl text-xs font-mono font-black transition-all flex items-center gap-2 cursor-pointer min-h-[40px] shrink-0 ${
              activeCluster === 'security'
                ? 'bg-[#D4AF37] text-black shadow-md border-2 border-[#D4AF37]'
                : 'bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white'
            }`}
          >
            <span>🛡️</span>
            <span>Sécurité & SOS [{ALL_MODULES.filter(m => m.cluster === 'security').length}]</span>
          </button>

          {/* Onglet Pôle 3 : Territoire */}
          <button
            type="button"
            onClick={() => setActiveCluster('territory')}
            className={`py-2 px-3 sm:px-4 rounded-xl text-xs font-mono font-black transition-all flex items-center gap-2 cursor-pointer min-h-[40px] shrink-0 ${
              activeCluster === 'territory'
                ? 'bg-[#D4AF37] text-black shadow-md border-2 border-[#D4AF37]'
                : 'bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white'
            }`}
          >
            <span>🗺️</span>
            <span>Territoire [{ALL_MODULES.filter(m => m.cluster === 'territory').length}]</span>
          </button>

          {/* Onglet Pôle 4 : Écosystème */}
          <button
            type="button"
            onClick={() => setActiveCluster('ecosystem')}
            className={`py-2 px-3 sm:px-4 rounded-xl text-xs font-mono font-black transition-all flex items-center gap-2 cursor-pointer min-h-[40px] shrink-0 ${
              activeCluster === 'ecosystem'
                ? 'bg-[#D4AF37] text-black shadow-md border-2 border-[#D4AF37]'
                : 'bg-[#FAF7F0] dark:bg-white/5 border border-[#E5E0D5] dark:border-gray-800 text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white'
            }`}
          >
            <span>💼</span>
            <span>Écosystème & Pro [{ALL_MODULES.filter(m => m.cluster === 'ecosystem').length}]</span>
          </button>
        </div>
      </div>

      {/* POLE BLOCKS CONTAINER */}
      <div 
        id="founder-reorganized-poles-container"
        className="space-y-8"
      >
        {visiblePoles.map((pole) => (
          <div
            key={pole.id}
            id={`founder-pole-block-${pole.id}`}
            className={`p-5 sm:p-7 rounded-3xl ${pole.bgClasses} ${pole.borderClasses} space-y-5 transition-all`}
          >
            {/* En-tête de section fixe en haut du bloc : icône + nom du pôle + compteur entre crochets */}
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-white dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-lg shadow-2xs shrink-0">
                    <span>{pole.icon}</span>
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-black font-mono tracking-wider text-[#171513] dark:text-white uppercase flex items-center gap-2">
                      <span>{pole.headerTitle}</span>
                    </h3>
                    <p className="text-xs text-[#57524D] dark:text-gray-400 font-sans">
                      {pole.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-extrabold bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                    {pole.modules.length} MODULES D'AUTORITÉ
                  </span>
                </div>
              </div>

              {/* Ligne de séparation dorée fine */}
              <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
            </div>

            {/* Grille des modules du pôle */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3.5">
              {pole.modules.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    id={`founder-btn-nav-${card.id}`}
                    onClick={() => onNavigateTab(card.id)}
                    className="p-3 sm:p-4 rounded-2xl bg-white dark:bg-[#070A10] border border-[#E5E0D5] dark:border-white/10 hover:border-[#D4AF37] hover:shadow-md transition-all text-left flex flex-col justify-between group min-h-[110px] sm:min-h-[115px] cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2 w-full">
                      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                        <div className="p-2 sm:p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-white/10 text-[#8A6A12] dark:text-[#D4AF37] group-hover:scale-105 group-hover:bg-[#D4AF37]/20 transition-all shrink-0 shadow-2xs">
                          <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-xs sm:text-sm font-bold font-serif text-[#171513] dark:text-white group-hover:text-[#8A6A12] dark:group-hover:text-[#D4AF37] transition-colors leading-snug truncate">
                            {card.title}
                          </h4>
                          {card.statusLabel && (
                            <span className="text-[8px] sm:text-[9px] font-mono text-[#8A6A12] dark:text-[#D4AF37] uppercase tracking-wider block font-semibold mt-0.5 truncate font-bold">
                              {card.statusLabel}
                            </span>
                          )}
                        </div>
                      </div>

                      {card.badge && (
                        <span className={`text-[8px] sm:text-[9px] font-mono font-black px-1.5 sm:px-2 py-0.5 rounded-full border whitespace-nowrap shrink-0 hidden xs:inline-block ${
                          card.badgeVariant === 'danger' ? 'bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/30' :
                          card.badgeVariant === 'warning' ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30' :
                          card.badgeVariant === 'emerald' ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30' :
                          card.badgeVariant === 'cyan' ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-400 border-cyan-500/30' :
                          'bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#FFE58F] border-[#D4AF37]/40'
                        }`}>
                          {card.badge}
                        </span>
                      )}
                    </div>

                    <div className="pt-2 flex items-end justify-between w-full border-t border-[#E5E0D5]/70 dark:border-gray-800/60 mt-2">
                      <p className="text-[10px] sm:text-[11px] text-[#57524D] dark:text-gray-400 line-clamp-2 leading-relaxed pr-1">
                        {card.description}
                      </p>
                      <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-gray-400 group-hover:text-[#8A6A12] dark:group-hover:text-[#D4AF37] group-hover:translate-x-1 transition-all shrink-0" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
