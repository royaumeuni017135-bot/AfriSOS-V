import { Incident } from '../../types';

export type FounderTab = 
  | 'overview' 
  | 'command'
  | 'engine'
  | 'emergency' 
  | 'sentinels' 
  | 'users' 
  | 'administrators'
  | 'moderation' 
  | 'support'
  | 'finance'
  | 'intelligence' 
  | 'map' 
  | 'business' 
  | 'system' 
  | 'alerts' 
  | 'broadcast'
  | 'mobility'
  | 'deployment'
  | 'languages'
  | 'maintenance'
  | 'territory'
  | 'feedback'
  | 'raphael-logs'
  | 'poles'
  | 'gods-eye'
  | 'trends'
  | 'services'
  | 'family'
  | 'faq-questions'
  | 'legal-texts'
  | 'about-page'
  | 'receipts'
  | 'account-trash'
  | 'home-studio'
  | 'missing-persons'
  | 'lost-found'
  | 'community-trust'
  | 'founder-publications'
  | 'audio-studio'
  | 'engagement-notifs';

export interface AuditLog {
  id: string;
  timestamp: string;
  action: string;
  category: 'moderation' | 'broadcast' | 'system' | 'security';
}

export interface SentinelItem {
  id: string;
  name: string;
  city: string;
  points: number;
  rank: string;
  badgeGranted: boolean;
  status?: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
}

export type CityVigilanceStatus = 'normal' | 'vigilance' | 'crise';

export type CityStatusMap = Record<string, CityVigilanceStatus>;

export interface ModuleConfig {
  id: FounderTab;
  label: string;
  iconName: string;
  description: string;
  badgeKey?: 'criticalIncidents' | 'pendingModeration' | 'pendingSentinels';
}
