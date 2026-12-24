import type React from 'react';
import {
  Home,
  Map,
  PlusCircle,
  SatelliteDish,
  Bell,
  User,
  MapPin,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
  X,
  UserSearch,
  Wrench,
  Compass,
  Newspaper,
  Users,
  Route,
  Briefcase,
  Crown
} from 'lucide-react';

/**
 * Module partagé des icônes et styles de navigation (BottomNav, TopTabBar, ReportSquareButton).
 * Garantit que les 4 onglets (Accueil, Carte, Sentinelles, Notifications, Profil) et le bouton Signaler
 * utilisent exactement les mêmes composants d'icônes, tailles, épaisseurs de trait, couleurs et badge rouge.
 */
export const NAV_TAB_ICONS = {
  home: Home,
  map: Map,
  report: PlusCircle,
  sentinel: SatelliteDish,
  alerts: Bell,
  profile: User,
} as const;

export const NAV_FOUNDER_MENU_ICONS = {
  report: PlusCircle,
  sovereign: ShieldCheck,
  territory: MapPin,
  close: X,
} as const;

export const NAV_COLLAPSE_ICONS = {
  down: ChevronDown,
  up: ChevronUp,
} as const;

export const NAV_TAB_ACTIVE_CLASS =
  'text-[#D4AF37] light:text-[#A98720]';

export const NAV_TAB_INACTIVE_CLASS =
  'text-gray-400 light:text-[#6B6661] hover:text-gray-200 light:hover:text-[#171513]';

export const getNavTabIconClass = (isActive: boolean): string =>
  `w-5 h-5 shrink-0 ${isActive ? 'stroke-[2.5]' : 'stroke-2'}`;

export const NAV_UNREAD_BADGE_CLASS =
  'absolute top-1 right-2 w-2 h-2 rounded-full bg-red-500 ring-2 ring-[#050505] light:ring-[#FBF9F4]';

/** Icônes de la « page favorite » (emplacement libre de la barre du bas) */
export const NAV_SLOT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  sentinel: SatelliteDish,
  profile: User,
  missing_persons: UserSearch,
  services: Wrench,
  explore: Compass,
  publications: Newspaper,
  family: Users,
  trip_protection: Route,
  pro_dashboard: Briefcase,
  monetization: Crown,
};
