import { 
  BarChart3, 
  AlertOctagon, 
  ShieldCheck, 
  Users, 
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
  LucideIcon
} from 'lucide-react';
import { FounderTab } from './founderTypes';

export interface FounderModuleItem {
  id: FounderTab;
  label: string;
  icon: LucideIcon;
  badgeKey?: 'critical' | 'moderation' | 'sentinels';
  desc: string;
}

export const FOUNDER_MODULES: FounderModuleItem[] = [
  { id: 'overview', label: '👑 Vue Souveraine', icon: BarChart3, desc: 'Tableau de bord central' },
  { id: 'deployment', label: '🚀 Déploiement & Modules', icon: Rocket, desc: 'Pilotage & Registre des fonctionnalités' },
  { id: 'territory', label: '📍 Gestion du territoire', icon: MapPin, desc: 'Registre & Subdivisions officielles' },
  { id: 'emergency', label: '🚨 Incidents & SOS', icon: AlertOctagon, badgeKey: 'critical', desc: 'Urgences & Code Rouge' },
  { id: 'sentinels', label: '🛰️ Sentinelles', icon: ShieldCheck, badgeKey: 'sentinels', desc: 'Grades & Distinctions' },
  { id: 'users', label: '👥 Utilisateurs', icon: Users, desc: 'Comptes & Privilèges' },
  { id: 'administrators', label: '🛡️ Administrateurs', icon: ShieldCheck, desc: 'Délégations & RBAC' },
  { id: 'moderation', label: '🛡️ Modération', icon: ShieldAlert, badgeKey: 'moderation', desc: 'Validation & Litiges' },
  { id: 'support', label: '💬 Support 24/7', icon: MessageSquare, desc: 'Assistance citoyens' },
  { id: 'finance', label: '💰 Finances & Trésorerie', icon: Wallet, desc: 'Recharges, retraits & flux' },
  { id: 'mobility', label: '🧭 Mobilité', icon: Compass, desc: 'Corridors & Axes B6' },
  { id: 'map', label: '🗺️ Carte Directe', icon: Globe, desc: 'Géolocalisation réseau' },
  { id: 'business', label: '💼 Business', icon: Briefcase, desc: 'Partenaires & Comptes Pro' },
  { id: 'intelligence', label: '✨ Analytics IA', icon: Sparkles, desc: 'Intelligence prédictive' },
  { id: 'broadcast', label: '📢 Décrets', icon: Radio, desc: 'Annonces officielles' },
  { id: 'alerts', label: '🔔 Alertes', icon: Bell, desc: 'Événements prioritaires' },
  { id: 'system', label: '⚡ Système & Audit', icon: Server, desc: 'Santé DB & Journalisation' }
];
