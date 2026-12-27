import React from 'react';
import { 
  Home, 
  MapPin, 
  ShieldCheck, 
  Bell, 
  Compass, 
  Shield, 
  Users, 
  Sparkles, 
  Briefcase, 
  MessageSquare, 
  Wallet, 
  Crown, 
  Settings, 
  HelpCircle,
  Newspaper,
  PhoneCall,
  TrendingUp,
  Inbox,
  ShieldAlert,
  Smartphone,
  Map as MapIcon,
  UserSearch,
  PackageSearch
} from 'lucide-react';

export interface NavItemConfig {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  moduleId: string;
  sectionId?: string;
  requiresFounder?: boolean;
  requiresScamHunter?: boolean;
  badgeType?: 'unreadNotifs' | 'supportUnread' | 'founderPending';
}

export interface NavSectionConfig {
  id: string;
  title: string;
  moduleId: string;
  items: NavItemConfig[];
}

export const TOP_NAV_ITEMS: NavItemConfig[] = [
  {
    id: 'home',
    label: 'Accueil',
    icon: Home,
    moduleId: ''
  },
  {
    id: 'sentinel',
    label: 'Sentinelles',
    icon: ShieldCheck,
    moduleId: 'sentinel'
  },
  {
    id: 'alerts',
    label: 'Notifications',
    icon: Bell,
    moduleId: 'alerts',
    badgeType: 'unreadNotifs'
  }
];

export const NAV_SECTIONS: NavSectionConfig[] = [
  {
    id: 'security',
    title: 'SÉCURITÉ & VIGILANCE',
    moduleId: 'drawer_security_vigilance',
    items: [
      {
        id: 'map',
        label: 'Carte interactive',
        icon: MapIcon,
        moduleId: 'map'
      },
      {
        id: 'trip_protection',
        label: 'Mon Trajet',
        icon: Compass,
        moduleId: 'trip_protection'
      },
      {
        id: 'family',
        label: 'Cercle familial',
        icon: Users,
        moduleId: 'family'
      },
      {
        id: 'copilot',
        label: 'Raphaël AI',
        icon: Sparkles,
        moduleId: 'copilot'
      }
    ]
  },
  {
    id: 'discovery',
    title: 'DÉCOUVERTES & SERVICES',
    moduleId: 'drawer_discovery_services',
    items: [
      {
        id: 'publications',
        label: 'Fil Communautaire',
        icon: Newspaper,
        moduleId: 'publications'
      },
      {
        id: 'explore',
        label: 'Explorer',
        icon: Compass,
        moduleId: 'explore'
      },
      {
        id: 'services',
        label: 'Services & Secours',
        icon: PhoneCall,
        moduleId: 'services'
      },
      {
        id: 'missing_persons',
        label: 'Personnes disparues',
        icon: UserSearch,
        moduleId: 'missing_persons'
      },
      {
        id: 'lost_found',
        label: 'Objets perdus et retrouvés',
        icon: PackageSearch,
        moduleId: 'lost_found',
        requiresFounder: true
      },
      {
        id: 'intelligence',
        label: 'Intelligence Territoriale',
        icon: TrendingUp,
        moduleId: 'intelligence'
      },
      {
        id: 'communications',
        label: 'Communications',
        icon: Inbox,
        moduleId: 'inbox'
      },
      {
        id: 'scam_report',
        label: "Chasseur d'arnaques",
        icon: ShieldAlert,
        moduleId: 'scam_report',
        requiresScamHunter: true
      }
    ]
  },
  {
    id: 'my_space',
    title: 'MON ESPACE & OFFRES',
    moduleId: 'drawer_my_space_offers',
    items: [
      {
        id: 'wallet',
        label: 'Boutique',
        icon: Wallet,
        moduleId: 'wallet'
      },
      {
        id: 'monetization',
        label: 'Abonnements',
        icon: Crown,
        moduleId: 'monetization'
      },
      {
        id: 'pro',
        label: 'Services Pro',
        icon: Briefcase,
        moduleId: 'pro_dashboard'
      }
    ]
  },
  {
    id: 'app_support',
    title: 'APPLICATION & SUPPORT',
    moduleId: 'drawer_app_support',
    items: [
      {
        id: 'settings',
        label: 'Paramètres',
        icon: Settings,
        moduleId: 'settings'
      },
      {
        id: 'help',
        label: 'Aide et assistance',
        icon: HelpCircle,
        moduleId: 'support'
      },
      {
        id: 'support_chat',
        label: 'Messagerie Assistance',
        icon: MessageSquare,
        moduleId: 'support_chat',
        badgeType: 'supportUnread'
      },
      {
        id: 'pwa_diagnostic',
        label: 'Diagnostic PWA',
        icon: Smartphone,
        moduleId: 'pwa_diagnostic',
        requiresFounder: true
      },
      {
        id: 'founder_throne',
        label: 'Centre Fondateur',
        icon: Shield,
        moduleId: 'founder_throne',
        requiresFounder: true,
        badgeType: 'founderPending'
      }
    ]
  }
];
