import { HelpCircle, 
  BarChart3, 
  Activity,
  Cpu,
  AlertOctagon, 
  ShieldCheck, 
  Users, 
  Heart,
  ShieldAlert, 
  MessageSquare, 
  Compass, 
  Globe, 
  Briefcase, 
  Sparkles, 
  Radio, 
  Bell, 
  Server,
  Rocket,
  MapPin,
  Wallet,
  Wrench,
  Bot,
  FileText,
  Trash2,
  Newspaper,
  LayoutTemplate,
  Megaphone,
  UserSearch,
  Music,
  PackageSearch,
  LucideIcon
} from 'lucide-react';
import { FounderTab } from './founderTypes';

export type ModuleCategory = 
  | 'governance'
  | 'deployment'
  | 'territory'
  | 'emergency'
  | 'security'
  | 'users'
  | 'moderation'
  | 'support'
  | 'finance'
  | 'mobility'
  | 'map'
  | 'business'
  | 'intelligence'
  | 'broadcast'
  | 'alerts'
  | 'system';

export type FounderPoleId = 'governance' | 'security' | 'territory' | 'support' | 'finance';

export interface FounderModuleItem {
  id: FounderTab;
  label: string;
  icon: LucideIcon;
  badgeKey?: 'critical' | 'moderation' | 'sentinels' | 'finance' | 'services' | 'feedback' | 'business';
  desc: string;
  category: ModuleCategory;
  categoryLabel: string;
  colorHex: string;
  badgeClass: string;
  /** Rang d'importance opérationnelle (1 = le plus prioritaire) */
  priority: number;
  /** Identifiant éventuel dans ModuleRegistry pour refléter l'état réel (ACTIVE, COMING_SOON, HIDDEN, MAINTENANCE) */
  registryModuleId?: string;
}

export interface FounderWheelPole {
  id: FounderPoleId;
  label: string;
  shortLabel: string;
  emoji: string;
  subtitle: string;
  accentHex: string;
}

export const FOUNDER_WHEEL_POLES: FounderWheelPole[] = [
  {
    id: 'governance',
    label: 'Gouvernance & Déploiement',
    shortLabel: 'Gouvernance',
    emoji: '🏛️',
    subtitle: 'Cockpit souverain, déploiement des modules, accueil, utilisateurs & charte',
    accentHex: '#D4AF37'
  },
  {
    id: 'security',
    label: 'Sécurité & Urgences SOS',
    shortLabel: 'Sécurité',
    emoji: '🛡️',
    subtitle: 'Incidents critiques, Sentinelles, modération & délégations RBAC',
    accentHex: '#E11D48'
  },
  {
    id: 'territory',
    label: 'Territoire, Carte & Mobilité',
    shortLabel: 'Territoire',
    emoji: '🗺️',
    subtitle: 'Carte tactique directe, registre des villes et corridors de mobilité',
    accentHex: '#0284C7'
  },
  {
    id: 'support',
    label: 'Support, Alertes & Décrets',
    shortLabel: 'Support',
    emoji: '💬',
    subtitle: 'Assistance 24/7, alertes prioritaires, décrets officiels et FAQ',
    accentHex: '#7C3AED'
  },
  {
    id: 'finance',
    label: 'Finances, IA & Système',
    shortLabel: 'Finances & IA',
    emoji: '💼',
    subtitle: 'Trésorerie Boutique, Business Pro, moteur IA Raphaël & infrastructure',
    accentHex: '#10B981'
  }
];

/**
 * Associe chaque module de FOUNDER_MODULES à son pôle sans aucune duplication de données.
 */
export function getModulePoleId(item: FounderModuleItem): FounderPoleId {
  if (['emergency', 'security', 'moderation'].includes(item.category)) {
    return 'security';
  }
  if (['territory', 'mobility', 'map'].includes(item.category)) {
    return 'territory';
  }
  if (['support', 'alerts', 'broadcast'].includes(item.category)) {
    return 'support';
  }
  if (['finance', 'business', 'system', 'intelligence'].includes(item.category)) {
    return 'finance';
  }
  return 'governance';
}

/**
 * Nettoie les emojis initiaux d'un libellé pour un tri alphabétique A → Z naturel.
 */
export function getCleanAlphabeticalLabel(label: string): string {
  return label
    .replace(/^[^\p{L}\p{N}]+/gu, '')
    .trim();
}

/**
 * Trie une liste de modules soit par importance stratégique (priority), soit de A à Z.
 */
export function sortFounderModules(
  modules: FounderModuleItem[],
  sortBy: 'priority' | 'alpha'
): FounderModuleItem[] {
  const copy = [...modules];
  if (sortBy === 'alpha') {
    return copy.sort((a, b) =>
      getCleanAlphabeticalLabel(a.label).localeCompare(getCleanAlphabeticalLabel(b.label), 'fr', {
        sensitivity: 'base'
      })
    );
  }
  return copy.sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999));
}

export const FOUNDER_MODULES: FounderModuleItem[] = [
  { 
    id: 'overview', 
    label: '👑 Vue Souveraine', 
    icon: BarChart3, 
    desc: 'Tableau de bord central',
    category: 'governance',
    categoryLabel: 'Gouvernance',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
    priority: 1,
    registryModuleId: 'home'
  },
  { 
    id: 'emergency', 
    label: '🚨 Incidents & SOS', 
    icon: AlertOctagon, 
    badgeKey: 'critical', 
    desc: 'Urgences & Code Rouge',
    category: 'emergency',
    categoryLabel: 'Urgences / SOS',
    colorHex: '#E11D48',
    badgeClass: 'text-rose-600 dark:text-rose-400 border-rose-500/30 bg-rose-500/10',
    priority: 2,
    registryModuleId: 'sos'
  },
  { 
    id: 'command', 
    label: '⚡ Commandement Direct', 
    icon: Activity, 
    desc: 'Météo temps réel & Flux du réseau',
    category: 'system',
    categoryLabel: 'Système / Superviseur',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
    priority: 3
  },
  { 
    id: 'deployment', 
    label: '🚀 Déploiement & Modules', 
    icon: Rocket, 
    desc: 'Pilotage & Registre des fonctionnalités',
    category: 'deployment',
    categoryLabel: 'Gouvernance',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
    priority: 4
  },
  { 
    id: 'engine', 
    label: '🧠 Moteur AI Raphaël', 
    icon: Cpu, 
    desc: 'Pilotage du cerveau IA, modèles & fournisseurs',
    category: 'system',
    categoryLabel: 'Moteur IA',
    colorHex: '#0284C7',
    badgeClass: 'text-sky-700 dark:text-sky-400 border-sky-500/30 bg-sky-500/10',
    priority: 5,
    registryModuleId: 'copilot'
  },
  { 
    id: 'sentinels', 
    label: '🛰️ Sentinelles', 
    icon: ShieldCheck, 
    badgeKey: 'sentinels', 
    desc: 'Grades & Distinctions',
    category: 'security',
    categoryLabel: 'Sécurité / Sentinelles',
    colorHex: '#047857',
    badgeClass: 'text-emerald-700 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
    priority: 6,
    registryModuleId: 'sentinel'
  },
  { 
    id: 'moderation', 
    label: '🛡️ Modération', 
    icon: ShieldAlert, 
    badgeKey: 'moderation', 
    desc: 'Validation & Litiges',
    category: 'moderation',
    categoryLabel: 'Sécurité / Modération',
    colorHex: '#047857',
    badgeClass: 'text-emerald-700 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
    priority: 7,
    registryModuleId: 'publications'
  },
  { 
    id: 'map', 
    label: '🗺️ Carte Directe', 
    icon: Globe, 
    desc: 'Géolocalisation réseau',
    category: 'map',
    categoryLabel: 'Carte / Territoire',
    colorHex: '#854D0E',
    badgeClass: 'text-amber-800 dark:text-amber-500 border-amber-600/30 bg-amber-600/10',
    priority: 8,
    registryModuleId: 'map'
  },
  { 
    id: 'alerts', 
    label: '🔔 Alertes', 
    icon: Bell, 
    desc: 'Événements prioritaires',
    category: 'alerts',
    categoryLabel: 'Notifications / Support',
    colorHex: '#9333EA',
    badgeClass: 'text-purple-700 dark:text-purple-400 border-purple-500/30 bg-purple-500/10',
    priority: 9,
    registryModuleId: 'alerts'
  },
  {
    id: 'broadcast',
    label: '📢 Décrets',
    icon: Radio,
    desc: 'Annonces officielles',
    category: 'broadcast',
    categoryLabel: 'Publications / Communication',
    colorHex: '#EA580C',
    badgeClass: 'text-orange-600 dark:text-orange-400 border-orange-500/30 bg-orange-500/10',
    priority: 10
  },
  {
    id: 'engagement-notifs',
    label: '🔔 Notifications d\'incitation',
    icon: Bell,
    desc: 'Messages réguliers pour faire revenir les utilisateurs',
    category: 'broadcast',
    categoryLabel: 'Publications / Communication',
    colorHex: '#9333EA',
    badgeClass: 'text-purple-700 dark:text-purple-400 border-purple-500/30 bg-purple-500/10',
    priority: 11
  },
  { 
    id: 'home-studio', 
    label: 'Studio de l’Accueil', 
    icon: LayoutTemplate, 
    desc: 'Configuration des sections de l’accueil, ordre, aperçu Mobile/PC & barre inférieure',
    category: 'governance',
    categoryLabel: 'Gouvernance',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
    priority: 11,
    registryModuleId: 'home'
  },
  { 
    id: 'trends', 
    label: '📢 Annonce officielle', 
    icon: Megaphone, 
    desc: 'Publication officielle du Fondateur épinglée en tête du fil d\'accueil',
    category: 'governance',
    categoryLabel: 'Gouvernance',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
    priority: 12
  },
  { 
    id: 'finance', 
    label: '🛍️ Boutique & Finances', 
    icon: Wallet, 
    badgeKey: 'finance',
    desc: 'Boutique, offres & paiements',
    category: 'finance',
    categoryLabel: 'Boutique / Finance',
    colorHex: '#10B981',
    badgeClass: 'text-emerald-700 dark:text-emerald-400 border-emerald-400/30 bg-emerald-400/10',
    priority: 13,
    registryModuleId: 'wallet'
  },
  { 
    id: 'business', 
    label: '💼 Business & Abonnements', 
    icon: Briefcase, 
    badgeKey: 'business',
    desc: 'Pass & Partenaires Pro',
    category: 'business',
    categoryLabel: 'Boutique / Business',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
    priority: 14,
    registryModuleId: 'monetization'
  },
  { 
    id: 'services', 
    label: '⚙️ Services & Prestataires', 
    icon: Wrench, 
    badgeKey: 'services',
    desc: 'Catalogue des 15 services, assignation & flux temps réel',
    category: 'governance',
    categoryLabel: 'Gouvernance',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
    priority: 15,
    registryModuleId: 'services'
  },
  { 
    id: 'users', 
    label: '👥 Utilisateurs', 
    icon: Users, 
    desc: 'Comptes & Privilèges',
    category: 'users',
    categoryLabel: 'Gouvernance',
    colorHex: '#64748B',
    badgeClass: 'text-slate-600 dark:text-slate-400 border-slate-500/30 bg-slate-500/10',
    priority: 16
  },
  { 
    id: 'administrators', 
    label: '🛡️ Administrateurs', 
    icon: ShieldCheck, 
    desc: 'Délégations & RBAC',
    category: 'security',
    categoryLabel: 'Sécurité / Sentinelles',
    colorHex: '#047857',
    badgeClass: 'text-emerald-700 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
    priority: 17
  },
  { 
    id: 'territory', 
    label: '📍 Territoire & Villes', 
    icon: MapPin, 
    desc: 'Registre & Subdivisions officielles',
    category: 'territory',
    categoryLabel: 'Carte / Territoire',
    colorHex: '#A16207',
    badgeClass: 'text-[#78350F] dark:text-[#A16207] border-[#A16207]/30 bg-[#A16207]/10',
    priority: 18
  },
  { 
    id: 'mobility', 
    label: '🧭 Mobilité', 
    icon: Compass, 
    desc: 'Corridors & Axes B6',
    category: 'mobility',
    categoryLabel: 'Trajets / Mobilité',
    colorHex: '#4F46E5',
    badgeClass: 'text-indigo-600 dark:text-indigo-400 border-indigo-500/30 bg-indigo-500/10',
    priority: 19,
    registryModuleId: 'trip_protection'
  },
  { 
    id: 'support', 
    label: '💬 Support 24/7', 
    icon: MessageSquare, 
    badgeKey: 'feedback',
    desc: 'Assistance citoyens',
    category: 'support',
    categoryLabel: 'Notifications / Support',
    colorHex: '#7C3AED',
    badgeClass: 'text-purple-700 dark:text-purple-400 border-purple-500/30 bg-purple-500/10',
    priority: 20,
    registryModuleId: 'help_support'
  },
  { 
    id: 'feedback', 
    label: '🛠️ Retours Utilisateurs', 
    icon: Wrench, 
    badgeKey: 'feedback',
    desc: 'Bugs & Recommandations citoyens',
    category: 'governance',
    categoryLabel: 'Gouvernance / Retours',
    colorHex: '#EF4444',
    badgeClass: 'text-red-600 dark:text-red-400 border-red-500/30 bg-red-500/10',
    priority: 21
  },
  { 
    id: 'maintenance', 
    label: '🔧 Centre de Maintenance', 
    icon: Wrench, 
    desc: 'Gestion des maintenances et bascules de statut',
    category: 'deployment',
    categoryLabel: 'Gouvernance',
    colorHex: '#F59E0B',
    badgeClass: 'text-amber-600 dark:text-amber-500 border-amber-500/30 bg-amber-500/10',
    priority: 22
  },
  { 
    id: 'family', 
    label: '👪 Cercles Familiaux', 
    icon: Heart, 
    desc: 'Gestion, blocage & offres des cercles Family',
    category: 'users',
    categoryLabel: 'Gouvernance',
    colorHex: '#EC4899',
    badgeClass: 'text-pink-600 dark:text-pink-500 border-pink-500/30 bg-pink-500/10',
    priority: 23,
    registryModuleId: 'family'
  },
  { 
    id: 'intelligence', 
    label: '✨ Analytics IA', 
    icon: Sparkles, 
    desc: 'Intelligence prédictive',
    category: 'intelligence',
    categoryLabel: 'Système / Analytics',
    colorHex: '#0284C7',
    badgeClass: 'text-sky-600 dark:text-sky-400 border-sky-500/30 bg-sky-500/10',
    priority: 24,
    registryModuleId: 'intelligence'
  },
  { 
    id: 'raphael-logs', 
    label: '🤖 Logs Raphaël (IA)', 
    icon: Bot, 
    desc: 'Observabilité & échanges IA Copilote',
    category: 'intelligence',
    categoryLabel: 'Système / Analytics',
    colorHex: '#0284C7',
    badgeClass: 'text-sky-600 dark:text-sky-400 border-sky-500/30 bg-sky-500/10',
    priority: 25
  },
  { 
    id: 'system', 
    label: '⚡ Système & Audit', 
    icon: Server, 
    desc: 'Santé DB & Journalisation',
    category: 'system',
    categoryLabel: 'Système / Superviseur',
    colorHex: '#64748B',
    badgeClass: 'text-slate-600 dark:text-slate-400 border-slate-500/30 bg-slate-500/10',
    priority: 26
  },
  { 
    id: 'faq-questions', 
    label: '❓ Questions FAQ', 
    icon: HelpCircle, 
    desc: 'Gestion des questions et réponses certifiées',
    category: 'support',
    categoryLabel: 'Notifications / Support',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
    priority: 27
  },
  { 
    id: 'legal-texts', 
    label: '📜 Textes Légaux', 
    icon: FileText, 
    desc: 'Charte, CGU, règles & décrets légaux',
    category: 'governance',
    categoryLabel: 'Gouvernance',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
    priority: 28
  },
  { 
    id: 'about-page', 
    label: '🧑‍💼 Qui est derrière AfriSOS', 
    icon: Users, 
    desc: 'Ma photo, mon nom et mon mot sur la page publique',
    category: 'governance',
    categoryLabel: 'Gouvernance',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
    priority: 28
  },
  { 
    id: 'receipts', 
    label: '🧾 Reçus e-mail', 
    icon: FileText, 
    desc: 'Reçus après achat ou recharge : envoi auto, renvoi',
    category: 'finance',
    categoryLabel: 'Boutique / Finance',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
    priority: 28
  },
  { 
    id: 'languages', 
    label: '🌐 Langues', 
    icon: Globe, 
    desc: 'Activer / Désactiver les langues disponibles',
    category: 'system',
    categoryLabel: 'Système / Configuration',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
    priority: 29
  },
  { 
    id: 'account-trash', 
    label: '🗑️ Corbeille des Comptes', 
    icon: Trash2, 
    desc: 'Comptes en suppression (30j) & Restauration',
    category: 'users',
    categoryLabel: 'Gouvernance',
    colorHex: '#EF4444',
    badgeClass: 'text-rose-600 dark:text-rose-500 border-rose-500/30 bg-rose-500/10',
    priority: 30
  },
  {
    id: 'founder-publications',
    label: '📰 Publications',
    icon: Newspaper,
    desc: 'Tout ce que publient les citoyens, avec restauration',
    category: 'moderation',
    categoryLabel: 'Sécurité / Modération',
    colorHex: '#047857',
    badgeClass: 'text-emerald-700 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
    priority: 8
  },
  {
    id: 'missing-persons',
    label: '🔍 Personnes disparues',
    icon: UserSearch,
    desc: 'Modération des avis de recherche, plaintes, informations reçues & archivage',
    category: 'moderation',
    categoryLabel: 'Modération / Sécurité',
    colorHex: '#F59E0B',
    badgeClass: 'text-amber-600 dark:text-amber-400 border-amber-500/30 bg-amber-500/10',
    priority: 12
  },
  {
    id: 'lost-found',
    label: '📦 Objets perdus et retrouvés',
    icon: PackageSearch,
    desc: 'Consultation des annonces d’objets perdus et trouvés',
    category: 'moderation',
    categoryLabel: 'Modération / Sécurité',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
    priority: 13,
    registryModuleId: 'lost_found'
  },
  {
    id: 'community-trust',
    label: '🤝 Communauté de confiance',
    icon: UserSearch,
    desc: 'Parrainage, bien arrivé, groupes de voisinage, transparence & problèmes résolus',
    category: 'moderation',
    categoryLabel: 'Modération / Sécurité',
    colorHex: '#10B981',
    badgeClass: 'text-emerald-600 dark:text-emerald-400 border-emerald-500/30 bg-emerald-500/10',
    priority: 13
  },
  {
    id: 'audio-studio',
    label: '🎵 Piste Audio (Musique)',
    icon: Music,
    desc: 'Lecteur audio privé, playlist, rangs, téléversement & enregistrement (Fondateur uniquement)',
    category: 'system',
    categoryLabel: 'Système / Fondateur',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#8A6A12] dark:text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10',
    priority: 14,
    registryModuleId: 'founder_audio_studio'
  }
];
