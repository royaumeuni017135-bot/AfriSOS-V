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
  LayoutTemplate,
  Megaphone,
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
    badgeClass: 'text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10'
  },
  { 
    id: 'home-studio', 
    label: 'Studio de l’Accueil', 
    icon: LayoutTemplate, 
    desc: 'Configuration des sections de l’accueil, ordre, aperçu Mobile/PC & barre inférieure',
    category: 'governance',
    categoryLabel: 'Gouvernance',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10'
  },
  { 
    id: 'command', 
    label: '⚡ Commandement Direct', 
    icon: Activity, 
    desc: 'Météo temps réel & Flux du réseau',
    category: 'system',
    categoryLabel: 'Système / Superviseur',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10'
  },
  { 
    id: 'engine', 
    label: '🧠 Moteur AI Raphaël', 
    icon: Cpu, 
    desc: 'Pilotage du cerveau IA, modèles & fournisseurs',
    category: 'system',
    categoryLabel: 'Moteur IA',
    colorHex: '#38BDF8',
    badgeClass: 'text-sky-400 border-sky-500/30 bg-sky-500/10'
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
    badgeClass: 'text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10'
  },
  { 
    id: 'trends', 
    label: '📢 Annonce officielle', 
    icon: Megaphone, 
    desc: 'Publication officielle du Fondateur épinglée en tête du fil d\'accueil',
    category: 'governance',
    categoryLabel: 'Gouvernance',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10'
  },
  { 
    id: 'deployment', 
    label: '🚀 Déploiement & Modules', 
    icon: Rocket, 
    desc: 'Pilotage & Registre des fonctionnalités',
    category: 'deployment',
    categoryLabel: 'Gouvernance',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10'
  },
  { 
    id: 'maintenance', 
    label: '🔧 Centre de Maintenance', 
    icon: Wrench, 
    desc: 'Gestion des maintenances et bascules de statut',
    category: 'deployment',
    categoryLabel: 'Gouvernance',
    colorHex: '#F59E0B',
    badgeClass: 'text-amber-500 border-amber-500/30 bg-amber-500/10'
  },
  { 
    id: 'legal-texts', 
    label: '📜 Textes Légaux', 
    icon: FileText, 
    desc: 'Charte, CGU, règles & décrets légaux',
    category: 'governance',
    categoryLabel: 'Gouvernance',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10'
  },
  { 
    id: 'territory', 
    label: '📍 Territoire & Villes', 
    icon: MapPin, 
    desc: 'Registre & Subdivisions officielles',
    category: 'territory',
    categoryLabel: 'Carte / Territoire',
    colorHex: '#A16207',
    badgeClass: 'text-[#A16207] light:text-[#78350F] border-[#A16207]/30 bg-[#A16207]/10'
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
    badgeClass: 'text-rose-500 light:text-rose-600 border-rose-500/30 bg-rose-500/10'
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
    badgeClass: 'text-emerald-500 light:text-emerald-700 border-emerald-500/30 bg-emerald-500/10'
  },
  { 
    id: 'users', 
    label: '👥 Utilisateurs', 
    icon: Users, 
    desc: 'Comptes & Privilèges',
    category: 'users',
    categoryLabel: 'Gouvernance',
    colorHex: '#64748B',
    badgeClass: 'text-slate-400 light:text-slate-600 border-slate-500/30 bg-slate-500/10'
  },
  { 
    id: 'account-trash', 
    label: '🗑️ Corbeille des Comptes', 
    icon: Trash2, 
    desc: 'Comptes en suppression (30j) & Restauration',
    category: 'users',
    categoryLabel: 'Gouvernance',
    colorHex: '#EF4444',
    badgeClass: 'text-rose-500 light:text-rose-600 border-rose-500/30 bg-rose-500/10'
  },
  { 
    id: 'family', 
    label: '👪 Cercles Familiaux', 
    icon: Heart, 
    desc: 'Gestion, blocage & offres des cercles Family',
    category: 'users',
    categoryLabel: 'Gouvernance',
    colorHex: '#EC4899',
    badgeClass: 'text-pink-500 light:text-pink-600 border-pink-500/30 bg-pink-500/10'
  },
  { 
    id: 'administrators', 
    label: '🛡️ Administrateurs', 
    icon: ShieldCheck, 
    desc: 'Délégations & RBAC',
    category: 'security',
    categoryLabel: 'Sécurité / Sentinelles',
    colorHex: '#047857',
    badgeClass: 'text-emerald-500 light:text-emerald-700 border-emerald-500/30 bg-emerald-500/10'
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
    badgeClass: 'text-emerald-500 light:text-emerald-700 border-emerald-500/30 bg-emerald-500/10'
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
    badgeClass: 'text-purple-400 light:text-purple-700 border-purple-500/30 bg-purple-500/10'
  },
  { 
    id: 'faq-questions', 
    label: '❓ Questions FAQ', 
    icon: HelpCircle, 
    desc: 'Gestion des questions et réponses certifiées',
    category: 'support',
    categoryLabel: 'Notifications / Support',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10'
  },
  { 
    id: 'languages', 
    label: '🌐 Langues', 
    icon: Globe, 
    desc: 'Activer / Désactiver les langues disponibles',
    category: 'system',
    categoryLabel: 'Système / Configuration',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10'
  },
  { 
    id: 'finance', 
    label: '💰 Finances & Trésorerie', 
    icon: Wallet, 
    badgeKey: 'finance',
    desc: 'Recharges, retraits & flux',
    category: 'finance',
    categoryLabel: 'Wallet / Finance',
    colorHex: '#10B981',
    badgeClass: 'text-emerald-400 light:text-emerald-600 border-emerald-400/30 bg-emerald-400/10'
  },
  { 
    id: 'mobility', 
    label: '🧭 Mobilité', 
    icon: Compass, 
    desc: 'Corridors & Axes B6',
    category: 'mobility',
    categoryLabel: 'Trajets / Mobilité',
    colorHex: '#4F46E5',
    badgeClass: 'text-indigo-400 light:text-indigo-600 border-indigo-500/30 bg-indigo-500/10'
  },
  { 
    id: 'map', 
    label: '🗺️ Carte Directe', 
    icon: Globe, 
    desc: 'Géolocalisation réseau',
    category: 'map',
    categoryLabel: 'Carte / Territoire',
    colorHex: '#854D0E',
    badgeClass: 'text-amber-600 light:text-amber-800 border-amber-600/30 bg-amber-600/10'
  },
  { 
    id: 'business', 
    label: '💼 Business & Abonnements', 
    icon: Briefcase, 
    badgeKey: 'business',
    desc: 'Pass & Partenaires Pro',
    category: 'business',
    categoryLabel: 'Wallet / Business',
    colorHex: '#D4AF37',
    badgeClass: 'text-[#D4AF37] border-[#D4AF37]/30 bg-[#D4AF37]/10'
  },
  { 
    id: 'intelligence', 
    label: '✨ Analytics IA', 
    icon: Sparkles, 
    desc: 'Intelligence prédictive',
    category: 'intelligence',
    categoryLabel: 'Système / Analytics',
    colorHex: '#0284C7',
    badgeClass: 'text-sky-400 light:text-sky-600 border-sky-500/30 bg-sky-500/10'
  },
  { 
    id: 'broadcast', 
    label: '📢 Décrets', 
    icon: Radio, 
    desc: 'Annonces officielles',
    category: 'broadcast',
    categoryLabel: 'Publications / Communication',
    colorHex: '#EA580C',
    badgeClass: 'text-orange-500 light:text-orange-600 border-orange-500/30 bg-orange-500/10'
  },
  { 
    id: 'alerts', 
    label: '🔔 Alertes', 
    icon: Bell, 
    desc: 'Événements prioritaires',
    category: 'alerts',
    categoryLabel: 'Notifications / Support',
    colorHex: '#9333EA',
    badgeClass: 'text-purple-400 light:text-purple-700 border-purple-500/30 bg-purple-500/10'
  },
  { 
    id: 'system', 
    label: '⚡ Système & Audit', 
    icon: Server, 
    desc: 'Santé DB & Journalisation',
    category: 'system',
    categoryLabel: 'Système / Superviseur',
    colorHex: '#64748B',
    badgeClass: 'text-slate-400 light:text-slate-600 border-slate-500/30 bg-slate-500/10'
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
    badgeClass: 'text-red-400 light:text-red-600 border-red-500/30 bg-red-500/10'
  },
  { 
    id: 'raphael-logs', 
    label: '🤖 Logs Raphaël (IA)', 
    icon: Bot, 
    desc: 'Observabilité & échanges IA Copilote',
    category: 'intelligence',
    categoryLabel: 'Système / Analytics',
    colorHex: '#0284C7',
    badgeClass: 'text-sky-400 light:text-sky-600 border-sky-500/30 bg-sky-500/10'
  }
];
