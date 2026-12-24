import { normalizeQuickReplace } from '../config/quickPages';
import { ProTextScale, DEFAULT_PRO_TEXT_SCALE, normalizeProTextScale } from '../config/proTextScale';
import { NavSlotId, DEFAULT_NAV_SLOT, normalizeNavSlot } from '../config/navSlot';
import { Incident, SentinelleUser, FavoritePlace, NotificationItem, RiskLevel, CitizenPublication } from '../types';
import { getSosSendMode, setSosSendMode } from '../services/SosSendModeService';
import { IncidentRepository, isMockIncident } from '../repositories/IncidentRepository';
import { PublicationRepository } from '../repositories/PublicationRepository';
import { UserRepository } from '../repositories/UserRepository';
import { FavoriteRepository } from '../repositories/FavoriteRepository';
import { NotificationRepository } from '../repositories/NotificationRepository';
import { applyPointsToUser } from '../services/PointsService';
import { BadgeService, checkAndUnlockBadges } from '../services/BadgeService';
import { generateStablePublicPseudo, getSafePublicAvatar, isCitizenPublicPseudo } from './publicIdentity';
import { processAndFilterIncidents } from '../services/IncidentExpirationService';
import { calculateInitialExpiresAt, calculateExtendedExpiresAtOnConfirmation } from '../config/expirationConfig';
import { AlertEngine } from '../services/AlertCommandCenter';
import { db, auth } from '../config/firebase';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { SentinelService } from '../services/SentinelService';
import { NotificationService } from '../services/NotificationService';
import { PublicationService } from '../services/PublicationService';
import { AuthorReactionNotificationService } from '../services/AuthorReactionNotificationService';
import { reportVoteLocation } from '../services/VoteLocationService';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from './emailVerificationGuard';

export function getPersonalVotes(userId: string): Record<string, 'confirm' | 'contest'> {
  try {
    const raw = localStorage.getItem(`afrisos_user_votes_${userId}`);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function savePersonalVote(userId: string, incidentId: string, vote: 'confirm' | 'contest' | null): void {
  try {
    const votes = getPersonalVotes(userId);
    if (vote === null) {
      delete votes[incidentId];
    } else {
      votes[incidentId] = vote;
    }
    localStorage.setItem(`afrisos_user_votes_${userId}`, JSON.stringify(votes));
    
    // Écrit également le vote personnel de l'utilisateur sur son profil Firestore de façon isolée
    if (db && userId && userId !== 'guest_user_id') {
      const userRef = doc(db, 'users', userId);
      setDoc(userRef, { votedIncidents: votes }, { merge: true }).catch(err => {
        console.warn('[Storage] Impossible de synchroniser les votedIncidents sur Firestore:', err);
      });
    }
  } catch (e) {
    console.error('Erreur savePersonalVote:', e);
  }
}

export function getStoredIncidents(userId?: string): Incident[] {
  const incidents = IncidentRepository.getActive();
  const demoActive = IncidentRepository.isDemoMode();
  const filtered = demoActive ? incidents : incidents.filter(i => !isMockIncident(i));
  const effectiveUserId = userId || auth?.currentUser?.uid || getStoredUser()?.id;
  if (!effectiveUserId) return filtered;
  const votes = getPersonalVotes(effectiveUserId);
  return filtered.map(inc => {
    const hasExplicitLists = Array.isArray(inc.confirmerIds) || Array.isArray(inc.contesterIds) || (inc.confirmationsCount === 0 && inc.contestationsCount === 0);
    const derivedVote: 'confirm' | 'contest' | null = inc.confirmerIds?.includes(effectiveUserId)
      ? 'confirm'
      : inc.contesterIds?.includes(effectiveUserId)
        ? 'contest'
        : (hasExplicitLists ? null : (votes[inc.id] || null));
    return {
      ...inc,
      userVoted: derivedVote
    };
  });
}

export function saveIncidents(incidents: Incident[]): void {
  IncidentRepository.saveAll(incidents);
}

export function getStoredUser(): SentinelleUser {
  return UserRepository.get();
}

export function saveUser(user: SentinelleUser): void {
  UserRepository.save(user);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('afrisos_user_updated', { detail: user }));
  }
}

export function getStoredFavorites(): FavoritePlace[] {
  return FavoriteRepository.getAll();
}

export function saveFavorites(favs: FavoritePlace[]): void {
  FavoriteRepository.saveAll(favs);
}

export function getStoredNotifications(): NotificationItem[] {
  return NotificationRepository.getAll();
}

export function saveNotifications(notifs: NotificationItem[]): void {
  NotificationRepository.saveAll(notifs);
}

export function addNotification(notifData: Omit<NotificationItem, 'id' | 'timeAgo' | 'read'>): NotificationItem[] {
  return NotificationRepository.add(notifData);
}

export type ThemeMode = 'dark' | 'light' | 'system';

import {
  getInitialNavBarPosition,
  getInitialNavBarStyle,
  DEFAULT_NAV_BAR_STYLE,
  NavigationConfigService,
  NavBarPosition,
  NavBarStyle
} from '../services/NavigationConfigService';

export let cloudSettingsReady = false;
let isRestoringFromCloud = false;
let cloudSyncTimer: ReturnType<typeof setTimeout> | null = null;

export function getUserCloudPrefsCacheKey(uid: string): string {
  return `afrisos_user_cloud_prefs_${uid}`;
}

export function buildCurrentUserPreferences() {
  return JSON.parse(JSON.stringify({
    theme: getStoredTheme(),
    fontFamily: getStoredFontFamily(),
    textSize: getStoredTextSize(),
    navBarPosition: getInitialNavBarPosition(),
    navBarStyleV2: getInitialNavBarStyle(),
    appPrefs: getStoredPreferences(),
    notifPrefs: NotificationService.getPreferences(),
    sosSendMode: getSosSendMode(),
    updatedAt: new Date().toISOString()
  }));
}

/**
 * Sur l'adresse secrète du fondateur (FoundPort), les réglages restent propres à cet appareil/adresse :
 * rien n'est envoyé au compte et rien n'est repris du compte, donc l'appli normale n'est pas influencée.
 */
function isFounderPortalIsolated(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem('afrisos_is_founder_host') === '1';
  } catch {
    return false;
  }
}

export function setCloudSettingsReady(ready: boolean): void {
  cloudSettingsReady = ready;
  if (!ready && cloudSyncTimer) {
    clearTimeout(cloudSyncTimer);
    cloudSyncTimer = null;
  }
}

export async function flushCloudSettingsSync(explicitUid?: string): Promise<void> {
  if (cloudSyncTimer) {
    clearTimeout(cloudSyncTimer);
    cloudSyncTimer = null;
  }
  if (isRestoringFromCloud || isFounderPortalIsolated()) return;

  const currentUid = explicitUid || auth?.currentUser?.uid || UserRepository.get()?.id;
  if (!currentUid || currentUid === 'guest_user_id') return;

  const preferences = buildCurrentUserPreferences();
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getUserCloudPrefsCacheKey(currentUid), JSON.stringify(preferences));
    }
  } catch {
    // Ignore storage write errors
  }

  if (!db) return;
  try {
    await setDoc(doc(db, 'users', currentUid), { preferences }, { merge: true });
  } catch (err) {
    console.warn('[Storage] Cloud preferences sync warning (non-blocking):', err);
  }
}

export function scheduleCloudSettingsSync(): void {
  if (isRestoringFromCloud || isFounderPortalIsolated()) return;
  const uid = auth?.currentUser?.uid || UserRepository.get()?.id;
  if (!uid || uid === 'guest_user_id') return;

  // Sauvegarde locale immédiate indexée par UID pour garantir zéro perte même en cas de déconnexion immédiate
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(getUserCloudPrefsCacheKey(uid), JSON.stringify(buildCurrentUserPreferences()));
    }
  } catch {
    // Ignore storage errors
  }

  if (cloudSyncTimer) {
    clearTimeout(cloudSyncTimer);
  }
  cloudSyncTimer = setTimeout(() => {
    cloudSyncTimer = null;
    flushCloudSettingsSync(uid).catch(() => {});
  }, 150);
}

if (typeof window !== 'undefined' && !(window as any).__afrisosNotifPrefsListenerBound) {
  (window as any).__afrisosNotifPrefsListenerBound = true;
  window.addEventListener('afrisos_notif_prefs_updated', () => {
    scheduleCloudSettingsSync();
  });
  window.addEventListener('afrisos:nav-bar-position-changed', () => {
    scheduleCloudSettingsSync();
  });
  window.addEventListener('afrisos:nav-bar-style-changed', () => {
    scheduleCloudSettingsSync();
  });
  window.addEventListener('afrisos:sos-send-mode-changed', () => {
    scheduleCloudSettingsSync();
  });
}

export function restoreOrInitCloudSettings(uid: string, cloudPrefs: any): void {
  if (!uid || uid === 'guest_user_id' || isFounderPortalIsolated()) return;

  let effectivePrefs = (cloudPrefs && typeof cloudPrefs === 'object') ? cloudPrefs : null;
  if (!effectivePrefs && typeof localStorage !== 'undefined') {
    try {
      const cachedRaw = localStorage.getItem(getUserCloudPrefsCacheKey(uid));
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        if (parsed && typeof parsed === 'object') {
          effectivePrefs = parsed;
        }
      }
    } catch {
      // Ignore parse errors
    }
  }

  if (effectivePrefs && typeof effectivePrefs === 'object') {
    isRestoringFromCloud = true;
    try {
      if (effectivePrefs.theme === 'dark' || effectivePrefs.theme === 'light' || effectivePrefs.theme === 'system') {
        localStorage.setItem('afrisos_theme_v1', effectivePrefs.theme);
      }
      if (typeof effectivePrefs.fontFamily === 'string' && effectivePrefs.fontFamily) {
        localStorage.setItem('afrisos_font_family', effectivePrefs.fontFamily);
      }
      if (effectivePrefs.textSize === 'compact' || effectivePrefs.textSize === 'standard' || effectivePrefs.textSize === 'grand') {
        localStorage.setItem('afrisos_text_size', effectivePrefs.textSize);
      }
      const restoredNavPos: NavBarPosition =
        effectivePrefs.navBarPosition === 'top' || effectivePrefs.navBarPosition === 'bottom'
          ? effectivePrefs.navBarPosition
          : 'bottom';
      const restoredNavStyle: NavBarStyle =
        effectivePrefs.navBarStyleV2 === 'floating' || effectivePrefs.navBarStyleV2 === 'fixed'
          ? effectivePrefs.navBarStyleV2
          : DEFAULT_NAV_BAR_STYLE;
      NavigationConfigService.setUserBarPosition(restoredNavPos);
      NavigationConfigService.setUserBarStyle(restoredNavStyle);

      if (effectivePrefs.appPrefs && typeof effectivePrefs.appPrefs === 'object') {
        const currentApp = getStoredPreferences();
        const mergedApp: AppPreferences = {
          ...currentApp,
          ...effectivePrefs.appPrefs,
          quickActionsEnabled:
            typeof effectivePrefs.appPrefs.quickActionsEnabled === 'boolean'
              ? effectivePrefs.appPrefs.quickActionsEnabled
              : currentApp.quickActionsEnabled,
          quickActionsOrder: normalizeQuickActionsOrder(
            effectivePrefs.appPrefs.quickActionsOrder ?? currentApp.quickActionsOrder
          ),
          navSlotV2: normalizeNavSlot(effectivePrefs.appPrefs.navSlotV2 ?? currentApp.navSlotV2),
          proTextScale: normalizeProTextScale(effectivePrefs.appPrefs.proTextScale ?? currentApp.proTextScale),
          quickActionsReplace: normalizeQuickReplace(effectivePrefs.appPrefs.quickActionsReplace ?? currentApp.quickActionsReplace)
        };
        inMemoryPrefsFallback = mergedApp;
        localStorage.setItem('afrisos_preferences_v1', JSON.stringify(mergedApp));
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('afrisos_preferences_updated', { detail: mergedApp }));
        }
      }
      if (effectivePrefs.sosSendMode === 'auto' || effectivePrefs.sosSendMode === 'manual') {
        setSosSendMode(effectivePrefs.sosSendMode, { silent: true });
      }
      if (effectivePrefs.notifPrefs && typeof effectivePrefs.notifPrefs === 'object') {
        const currentNotif = NotificationService.getPreferences();
        const mergedNotif = { ...currentNotif, ...effectivePrefs.notifPrefs };
        NotificationService.savePreferences(mergedNotif);
      }

      const fullRestored = buildCurrentUserPreferences();
      try {
        localStorage.setItem(getUserCloudPrefsCacheKey(uid), JSON.stringify(fullRestored));
      } catch {}

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('afrisos_cloud_settings_restored', {
          detail: fullRestored
        }));
      }
    } catch (e) {
      console.warn('[Storage] Cloud preferences restore warning:', e);
    } finally {
      isRestoringFromCloud = false;
      cloudSettingsReady = true;
    }
  } else {
    isRestoringFromCloud = false;
    cloudSettingsReady = true;
    const preferences = buildCurrentUserPreferences();
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(getUserCloudPrefsCacheKey(uid), JSON.stringify(preferences));
      }
    } catch {}
    if (db) {
      setDoc(doc(db, 'users', uid), { preferences }, { merge: true }).catch((err) => {
        console.warn('[Storage] Initial cloud preferences sync warning (non-blocking):', err);
      });
    }
  }
}

export function getStoredTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem('afrisos_theme_v1');
    if (raw === 'light' || raw === 'system' || raw === 'dark') {
      return raw as ThemeMode;
    }
    return 'light';
  } catch {
    return 'light';
  }
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem('afrisos_theme_v1', theme);
    scheduleCloudSettingsSync();
  } catch (e) {
    console.error('Failed to save theme', e);
  }
}

export type HomeQuickActionId = 'trip_protection' | 'family' | 'services' | 'raphael_ia';

export const DEFAULT_QUICK_ACTIONS_ORDER: HomeQuickActionId[] = [
  'trip_protection',
  'family',
  'services',
  'raphael_ia'
];

export function normalizeQuickActionsOrder(rawOrder: unknown): HomeQuickActionId[] {
  const validIds: HomeQuickActionId[] = ['trip_protection', 'family', 'services', 'raphael_ia'];
  const result: HomeQuickActionId[] = [];
  if (Array.isArray(rawOrder)) {
    for (const item of rawOrder) {
      if (
        typeof item === 'string' &&
        validIds.includes(item as HomeQuickActionId) &&
        !result.includes(item as HomeQuickActionId)
      ) {
        result.push(item as HomeQuickActionId);
      }
    }
  }
  for (const id of validIds) {
    if (!result.includes(id)) {
      result.push(id);
    }
  }
  return result;
}

export interface AppPreferences {
  soundAlerts: boolean;
  hapticFeedback: boolean;
  assistanceNotifs: boolean;
  emergencyAlerts: boolean;
  raphaelSummary: boolean;
  quickActionsEnabled: boolean;
  quickActionsOrder: HomeQuickActionId[];
  navSlotV2: NavSlotId;
  proTextScale: ProTextScale;
  quickActionsReplace: Record<string, string>;
}

let inMemoryPrefsFallback: AppPreferences | null = null;

export function getStoredPreferences(): AppPreferences {
  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem('afrisos_preferences_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          soundAlerts: parsed.soundAlerts ?? true,
          hapticFeedback: parsed.hapticFeedback ?? true,
          assistanceNotifs: parsed.assistanceNotifs ?? true,
          emergencyAlerts: parsed.emergencyAlerts ?? true,
          raphaelSummary: parsed.raphaelSummary ?? true,
          quickActionsEnabled: typeof parsed.quickActionsEnabled === 'boolean' ? parsed.quickActionsEnabled : false,
          quickActionsOrder: normalizeQuickActionsOrder(parsed.quickActionsOrder),
          navSlotV2: normalizeNavSlot(parsed.navSlotV2),
          proTextScale: normalizeProTextScale(parsed.proTextScale),
          quickActionsReplace: normalizeQuickReplace(parsed.quickActionsReplace)
        };
      }
      inMemoryPrefsFallback = null;
      return {
        soundAlerts: true,
        hapticFeedback: true,
        assistanceNotifs: true,
        emergencyAlerts: true,
        raphaelSummary: true,
        quickActionsEnabled: false,
        quickActionsOrder: [...DEFAULT_QUICK_ACTIONS_ORDER],
        navSlotV2: DEFAULT_NAV_SLOT,
        proTextScale: DEFAULT_PRO_TEXT_SCALE,
        quickActionsReplace: {}
      };
    }
  } catch {
    if (inMemoryPrefsFallback) {
      return {
        ...inMemoryPrefsFallback,
        quickActionsOrder: normalizeQuickActionsOrder(inMemoryPrefsFallback.quickActionsOrder),
        navSlotV2: normalizeNavSlot(inMemoryPrefsFallback.navSlotV2),
        proTextScale: normalizeProTextScale(inMemoryPrefsFallback.proTextScale),
        quickActionsReplace: normalizeQuickReplace(inMemoryPrefsFallback.quickActionsReplace)
      };
    }
  }
  if (inMemoryPrefsFallback) {
    return {
      ...inMemoryPrefsFallback,
      quickActionsOrder: normalizeQuickActionsOrder(inMemoryPrefsFallback.quickActionsOrder),
        navSlotV2: normalizeNavSlot(inMemoryPrefsFallback.navSlotV2),
        proTextScale: normalizeProTextScale(inMemoryPrefsFallback.proTextScale),
        quickActionsReplace: normalizeQuickReplace(inMemoryPrefsFallback.quickActionsReplace)
    };
  }
  return {
    soundAlerts: true,
    hapticFeedback: true,
    assistanceNotifs: true,
    emergencyAlerts: true,
    raphaelSummary: true,
    quickActionsEnabled: false,
    quickActionsOrder: [...DEFAULT_QUICK_ACTIONS_ORDER],
        navSlotV2: DEFAULT_NAV_SLOT,
        proTextScale: DEFAULT_PRO_TEXT_SCALE,
        quickActionsReplace: {}
  };
}

export function savePreferences(prefs: Partial<AppPreferences>): AppPreferences {
  const current = getStoredPreferences();
  const updated: AppPreferences = {
    ...current,
    ...prefs,
    quickActionsOrder: normalizeQuickActionsOrder(
      prefs.quickActionsOrder !== undefined ? prefs.quickActionsOrder : current.quickActionsOrder
    ),
    navSlotV2: normalizeNavSlot(prefs.navSlotV2 !== undefined ? prefs.navSlotV2 : current.navSlotV2),
    proTextScale: normalizeProTextScale(prefs.proTextScale !== undefined ? prefs.proTextScale : current.proTextScale),
    quickActionsReplace: normalizeQuickReplace(prefs.quickActionsReplace !== undefined ? prefs.quickActionsReplace : current.quickActionsReplace)
  };
  inMemoryPrefsFallback = updated;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('afrisos_preferences_v1', JSON.stringify(updated));
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('afrisos_preferences_updated', { detail: updated }));
    }
    scheduleCloudSettingsSync();
  } catch (e) {
    // Fallback silencieux
  }
  return updated;
}

export type TextSize = 'compact' | 'standard' | 'grand';

export function getStoredTextSize(): TextSize {
  try {
    const raw = localStorage.getItem('afrisos_text_size');
    if (raw === 'compact' || raw === 'standard' || raw === 'grand') {
      return raw as TextSize;
    }
    return 'standard';
  } catch {
    return 'standard';
  }
}

export function saveTextSize(size: TextSize): void {
  try {
    localStorage.setItem('afrisos_text_size', size);
    scheduleCloudSettingsSync();
    window.dispatchEvent(new CustomEvent('afrisos_text_size_updated', { detail: size }));
  } catch (e) {
    console.error('Failed to save text size', e);
  }
}

export type FontFamily = 
  | 'inter' 
  | 'roboto' 
  | 'jakarta' 
  | 'caveat' 
  | 'dancing' 
  | 'marck' 
  | 'pacifico'
  | 'satisfy'
  | 'greatvibes'
  | 'kalam'
  | 'sacramento'
  | 'playfair' 
  | 'barlow' 
  | 'system';

export function getStoredFontFamily(): FontFamily {
  try {
    const raw = localStorage.getItem('afrisos_font_family');
    const validFonts: FontFamily[] = [
      'inter', 
      'roboto', 
      'jakarta', 
      'caveat', 
      'dancing', 
      'marck', 
      'pacifico',
      'satisfy',
      'greatvibes',
      'kalam',
      'sacramento',
      'playfair', 
      'barlow', 
      'system'
    ];
    if (raw && validFonts.includes(raw as FontFamily)) {
      return raw as FontFamily;
    }
    return 'system';
  } catch {
    return 'system';
  }
}

export function saveFontFamily(font: FontFamily): void {
  try {
    localStorage.setItem('afrisos_font_family', font);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('afrisos_font_family_updated', { detail: font }));
      window.dispatchEvent(new CustomEvent('afrisos_preferences_updated'));
    }
    scheduleCloudSettingsSync();
  } catch (e) {
    console.error('Failed to save font family', e);
  }
}

export interface AddIncidentResult {
  newIncident: Incident;
  pointsEarned: number;
  hasLeveledUp: boolean;
  newLevel?: string;
  unlockedBadges: string[];
}

export function addIncident(newIncidentData: Omit<Incident, 'id' | 'createdAt' | 'updatedAt' | 'confidenceStatus' | 'confirmationsCount' | 'contestationsCount' | 'authorName' | 'authorAvatar' | 'authorLevel'>): AddIncidentResult {
  if (!assertEmailVerifiedForAction()) {
    throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
  }
  const currentUser = getStoredUser();
  const currentAuthUid = auth?.currentUser?.uid;
  const effectiveAuthorId = currentAuthUid || newIncidentData.authorId || currentUser?.id || 'sentinel_guest';

  // 1. Create Incident
  const nowIso = new Date().toISOString();
  const initialExpiresAt = calculateInitialExpiresAt(nowIso, newIncidentData.type);

  const isFounderUser = currentUser ? PublicationService.isFounder(currentUser.email, currentUser) : false;
  const authorPseudo =
    currentUser?.publicPseudo && isCitizenPublicPseudo(currentUser.publicPseudo.trim())
      ? currentUser.publicPseudo.trim()
      : generateStablePublicPseudo(effectiveAuthorId, currentUser?.role, currentUser?.name, currentUser?.email);
  const publicAuthorName = isFounderUser ? (currentUser?.name || 'AfriSOS officiel') : authorPseudo;

  const rawMedia = (newIncidentData as any).media;
  const rawPhotos = (newIncidentData as any).photos;
  const normalizedMedia = (Array.isArray(rawMedia) && rawMedia.length > 0)
    ? rawMedia
    : (Array.isArray(rawPhotos) && rawPhotos.length > 0)
      ? rawPhotos.map((p: any) => typeof p === 'string' ? { type: 'PHOTO' as const, url: p } : { type: (p.type || 'PHOTO') as any, url: p.url || p.src, posterUrl: p.posterUrl })
      : (newIncidentData.mediaUrl ? [{ type: (newIncidentData.mediaType || 'PHOTO') as any, url: newIncidentData.mediaUrl, posterUrl: newIncidentData.posterUrl }] : []);

  const mediaUrl = newIncidentData.mediaUrl || (normalizedMedia[0] ? normalizedMedia[0].url : undefined);
  const mediaType = newIncidentData.mediaType || (normalizedMedia[0] ? normalizedMedia[0].type : (mediaUrl ? 'PHOTO' : 'TEXT'));

  // Enforce valid non-zero lat/lng mirroring latitude/longitude
  const rawLoc = newIncidentData.location;
  if (rawLoc) {
    const rawLat = (typeof rawLoc.lat === 'number' && rawLoc.lat !== 0)
      ? rawLoc.lat
      : (typeof (rawLoc as any).latitude === 'number' && (rawLoc as any).latitude !== 0)
        ? (rawLoc as any).latitude
        : 0;
    const rawLng = (typeof rawLoc.lng === 'number' && rawLoc.lng !== 0)
      ? rawLoc.lng
      : (typeof (rawLoc as any).longitude === 'number' && (rawLoc as any).longitude !== 0)
        ? (rawLoc as any).longitude
        : 0;
    rawLoc.lat = rawLat;
    rawLoc.lng = rawLng;
    (rawLoc as any).latitude = rawLat;
    (rawLoc as any).longitude = rawLng;
  }

  const newIncident: Incident = {
    ...newIncidentData,
    id: `inc_${Date.now()}`,
    createdAt: nowIso,
    updatedAt: nowIso,
    expiresAt: initialExpiresAt,
    confidenceStatus: 'en_verification',
    confirmationsCount: 0,
    contestationsCount: 0,
    confirmerIds: [],
    contesterIds: [],
    sentinelConfirmerIds: [],
    authorId: effectiveAuthorId,
    authorName: publicAuthorName,
    authorPseudo: authorPseudo,
    authorAvatar: currentUser ? getSafePublicAvatar(currentUser, currentUser.publicAvatar) : undefined,
    authorLevel: currentUser?.level || 'Nouveau',
    allowLikes: newIncidentData.allowLikes !== false && !(newIncidentData as any).likesDisabled,
    allowComments: newIncidentData.allowComments !== false && !(newIncidentData as any).commentsDisabled,
    likesDisabled: Boolean((newIncidentData as any).likesDisabled || newIncidentData.allowLikes === false),
    commentsDisabled: Boolean((newIncidentData as any).commentsDisabled || newIncidentData.allowComments === false),
    ...(mediaUrl ? { mediaUrl } : {}),
    mediaType: mediaType as any,
    ...(normalizedMedia.length > 0 ? { media: normalizedMedia } : {})
  };

  console.log('[INCIDENT_CREATE] Création incident :', {
    id: newIncident.id,
    mediaUrl: newIncident.mediaUrl,
    mediaType: newIncident.mediaType
  });

  const updatedIncidents = IncidentRepository.add(newIncident);

  // Trigger C6 Central Alert evaluation pipeline
  try {
    AlertEngine.processNewIncident(newIncident, updatedIncidents);
  } catch (e) {
    console.error('Failed to process incident in AlertEngine', e);
  }

  // 3. Apply points & calculate level up (si un utilisateur est connecté)
  let pointsEarned = 0;
  let levelUpResult: { updatedUser: SentinelleUser; hasLeveledUp: boolean; newLevel: any } = {
    updatedUser: currentUser || ({} as any),
    hasLeveledUp: false,
    newLevel: currentUser?.level || 'sentinelle_bronze'
  };
  let badgeResult: { updatedBadges: any[]; newlyUnlocked: any[] } = {
    updatedBadges: currentUser?.badges || [],
    newlyUnlocked: []
  };

  if (currentUser) {
    levelUpResult = applyPointsToUser(currentUser, 0);

    // 4. Update user total reports
    let updatedUser: SentinelleUser = {
      ...levelUpResult.updatedUser,
      totalReports: currentUser.totalReports + 1,
      trustScore: Math.min(100, currentUser.trustScore + 1) // Petit bonus de confiance mais pas de XP
    };

    // 5. Evaluate Badges (supporte à la fois UID Firebase et ancien id local)
    const isUserAuthor = (i: Incident) => (
      (i.authorId && (i.authorId === effectiveAuthorId || i.authorId === currentUser.id || (currentAuthUid && i.authorId === currentAuthUid))) || 
      (!i.authorId && i.authorName === currentUser.name)
    );
    const userIncidents = updatedIncidents.filter(isUserAuthor);
    badgeResult = checkAndUnlockBadges(updatedUser, userIncidents);
    updatedUser.badges = badgeResult.updatedBadges;

    saveUser(updatedUser);
    BadgeService.checkServerBadges().catch(() => {});
  }

  // 6. Notifications
  NotificationRepository.add({
    title: `Signalement publié`,
    message: `Votre signalement "${newIncident.title}" est en ligne. Il sera validé par la communauté.`,
    type: 'community',
    incidentId: newIncident.id,
    iconName: 'PlusCircle'
  });

  if (levelUpResult.hasLeveledUp) {
    NotificationRepository.add({
      title: `🚀 FÉLICITATIONS ! Niveau ${levelUpResult.newLevel}`,
      message: `Votre engagement sur AfriSOS vous propulse au rang de ${levelUpResult.newLevel}.`,
      type: 'system',
      iconName: 'Award'
    });
  }

  badgeResult.newlyUnlocked.forEach((b) => {
    NotificationRepository.add({
      title: `🏆 BADGE DÉBLOQUÉ : ${b.name}`,
      message: b.description,
      type: 'system',
      iconName: 'Trophy'
    });
  });

  return {
    newIncident,
    pointsEarned,
    hasLeveledUp: levelUpResult.hasLeveledUp,
    newLevel: levelUpResult.newLevel,
    unlockedBadges: badgeResult.newlyUnlocked.map(b => b.name)
  };
}

export async function voteIncident(incidentId: string, voteType: 'confirm' | 'contest', userId: string): Promise<{ incidents: Incident[]; pointsEarned: number }> {
  const incidents = IncidentRepository.getAll();
  if (!assertEmailVerifiedForAction()) {
    return { incidents, pointsEarned: 0 };
  }
  const targetInc = incidents.find(i => i.id === incidentId);
  if (targetInc && (targetInc.likesDisabled || targetInc.allowLikes === false)) {
    console.warn('[voteIncident] Votes désactivés sur cet incident:', incidentId);
    return { incidents, pointsEarned: 0 };
  }

  const currentUser = getStoredUser();
  let pointsEarned = 0;

  // Récupère les votes personnels de l'utilisateur
  const userVotes = getPersonalVotes(userId);
  const currentVote = userVotes[incidentId] || null;
  let newUserVote: 'confirm' | 'contest' | null = voteType;

  // Déterminer si l'utilisateur qui vote a réellement le rôle de Sentinelle actif au moment du vote
  const activeProfiles = SentinelService.getStoredProfiles();
  const dbSentinel = activeProfiles.find(p => p.userId === userId);
  const isUserSentinel = (dbSentinel && dbSentinel.status === 'ACTIVE') || (
    currentUser && currentUser.id === userId && (
      currentUser.role === 'SENTINEL' ||
      currentUser.role === 'SENIOR_SENTINEL' ||
      currentUser.role === 'LEAD_SENTINEL' ||
      currentUser.role === 'FOUNDER'
    )
  );

  const updated = incidents.map((inc) => {
    if (inc.id !== incidentId) return inc;

    let confirmerIds = [...(inc.confirmerIds || [])];
    let sentinelConfirmerIds = [...(inc.sentinelConfirmerIds || [])];
    let contesterIds = [...(inc.contesterIds || [])];

    const hasExplicitVoterLists = Array.isArray(inc.confirmerIds) || Array.isArray(inc.contesterIds) || (inc.confirmationsCount === 0 && inc.contestationsCount === 0);
    const effectiveCurrentVote: 'confirm' | 'contest' | null = confirmerIds.includes(userId)
      ? 'confirm'
      : contesterIds.includes(userId)
        ? 'contest'
        : (hasExplicitVoterLists ? null : currentVote);

    let newConfirms = inc.confirmationsCount;
    let newContests = inc.contestationsCount;

    if (effectiveCurrentVote === voteType) {
      // Annulation du vote (Toggle off)
      newUserVote = null;
      if (voteType === 'confirm') {
        confirmerIds = confirmerIds.filter(id => id !== userId);
        sentinelConfirmerIds = sentinelConfirmerIds.filter(id => id !== userId);
        newConfirms = hasExplicitVoterLists ? confirmerIds.length : Math.max(0, newConfirms - 1);
      } else {
        contesterIds = contesterIds.filter(id => id !== userId);
        newContests = hasExplicitVoterLists ? contesterIds.length : Math.max(0, newContests - 1);
      }
    } else {
      // Changement de vote ou premier vote
      newUserVote = voteType;
      if (effectiveCurrentVote === 'confirm') {
        confirmerIds = confirmerIds.filter(id => id !== userId);
        sentinelConfirmerIds = sentinelConfirmerIds.filter(id => id !== userId);
        newConfirms = hasExplicitVoterLists ? confirmerIds.length : Math.max(0, newConfirms - 1);
      }
      if (effectiveCurrentVote === 'contest') {
        contesterIds = contesterIds.filter(id => id !== userId);
        newContests = hasExplicitVoterLists ? contesterIds.length : Math.max(0, newContests - 1);
      }

      if (voteType === 'confirm') {
        pointsEarned = 0; 
        if (!confirmerIds.includes(userId)) {
          confirmerIds.push(userId);
        }
        if (isUserSentinel && !sentinelConfirmerIds.includes(userId)) {
          sentinelConfirmerIds.push(userId);
        }
        newConfirms = hasExplicitVoterLists ? confirmerIds.length : newConfirms + 1;
      } else {
        if (!contesterIds.includes(userId)) {
          contesterIds.push(userId);
        }
        newContests = hasExplicitVoterLists ? contesterIds.length : newContests + 1;
      }
    }

    // Détermination de l'activation de la règle stricte communautaire (mode transitoire bêta)
    const config = SentinelService.getCachedConfig();
    const activeSentinelsInZone = SentinelService.getStoredProfiles().filter(
      p => p.status === 'ACTIVE' && 
      (p.primaryZone || '').toLowerCase().includes(inc.location.district?.toLowerCase() || '')
    ).length;

    // Règle stricte active si non désactivée globalement, et soit forcée, soit seuil de Sentinelles atteint
    const isStrictRuleActive = !config.disableStrictRule && (
      config.forceStrictRule || 
      activeSentinelsInZone >= (config.betaSentinelsThreshold ?? 5)
    );

    // Calcul du statut de confiance
    let confidence: Incident['confidenceStatus'] = 'en_verification';
    if (newConfirms >= 3 && newConfirms >= newContests * 2) {
      const isFounderVote = currentUser?.role === 'FOUNDER';
      const isTestOrSimulation = inc.simulation === true || inc.isDemo === true;

      if (isStrictRuleActive && !isFounderVote && !isTestOrSimulation) {
        // Au moins la moitié des confirmations doivent être émises par des Sentinelles réelles
        if (sentinelConfirmerIds.length * 2 >= confirmerIds.length) {
          confidence = 'confirme';
        } else {
          confidence = 'en_verification'; // Reste en cours de validation par manque de Sentinelles
        }
      } else {
        confidence = 'confirme';
      }
    } else if (newContests >= 3 && newContests > newConfirms) {
      confidence = 'peu_fiable';
    }

    // Règle de vie : chaque confirmation communautaire repousse expiresAt de 2h (plafonné à 2x durée de base)
    let newExpiresAt = inc.expiresAt || calculateInitialExpiresAt(inc.createdAt, inc.type);
    if (voteType === 'confirm' && effectiveCurrentVote !== 'confirm') {
      newExpiresAt = calculateExtendedExpiresAtOnConfirmation(newExpiresAt, inc.createdAt, inc.type);
    }

    return {
      ...inc,
      confirmationsCount: newConfirms,
      contestationsCount: newContests,
      confidenceStatus: confidence,
      expiresAt: newExpiresAt,
      confirmerIds,
      sentinelConfirmerIds,
      contesterIds,
      updatedAt: new Date().toISOString()
    };
  });

  // 1. Enregistre le vote personnel de l'utilisateur (localStorage et Firestore /users/{id})
  savePersonalVote(userId, incidentId, newUserVote);

  // 2. Écrit le résultat de la mise à jour globale dans Firestore via IncidentRepository
  const targetIncident = updated.find(i => i.id === incidentId);
  if (targetIncident) {
    try {
      await IncidentRepository.update(incidentId, {
        confirmationsCount: targetIncident.confirmationsCount,
        contestationsCount: targetIncident.contestationsCount,
        confidenceStatus: targetIncident.confidenceStatus,
        expiresAt: targetIncident.expiresAt,
        confirmerIds: targetIncident.confirmerIds || [],
        sentinelConfirmerIds: targetIncident.sentinelConfirmerIds || [],
        contesterIds: targetIncident.contesterIds || []
      }, { strict: true });
    } catch (err) {
      // Rollback vote personnel en local en cas d'échec
      savePersonalVote(userId, incidentId, currentVote);
      throw err;
    }
  }

  if (pointsEarned > 0) {
    const levelResult = applyPointsToUser(currentUser, pointsEarned);
    let updatedUser: SentinelleUser = {
      ...levelResult.updatedUser,
      totalConfirmations: currentUser.totalConfirmations + 1,
      trustScore: Math.min(100, currentUser.trustScore + 1)
    };

    const isUserAuthor = (i: Incident) => (
      (i.authorId && (i.authorId === currentUser.id || (auth?.currentUser?.uid && i.authorId === auth.currentUser.uid))) ||
      (!i.authorId && i.authorName === currentUser.name)
    );
    const userIncidents = updated.filter(isUserAuthor);
    const badgeResult = checkAndUnlockBadges(updatedUser, userIncidents);
    updatedUser.badges = badgeResult.updatedBadges;

    saveUser(updatedUser);
    BadgeService.checkServerBadges().catch(() => {});

    NotificationRepository.add({
      title: `👍 +${pointsEarned} XP ! Confirmation enregistrée`,
      message: `Votre vote renforce la véracité des informations sur la carte.`,
      type: 'community',
      incidentId
    });
  }

  // Confirmation d'un signalement physique : vérification discrète de la présence sur place (pour l'XP de l'auteur).
  if (targetIncident && newUserVote === voteType) {
    reportVoteLocation(incidentId).then((onSite) => {
      if (onSite === false) {
        NotificationRepository.add({
          title: voteType === 'confirm' ? 'ℹ️ Confirmation enregistrée, sans XP' : 'ℹ️ Contestation enregistrée, sans effet',
          message: "Pour que ton vote compte (XP et taux de confiance), tu dois être sur place (à moins de 500 m du signalement).",
          type: 'system',
          incidentId
        });
      }
    }).catch(() => {});
  }

  // Update author stats if vote is confirm
  if (targetIncident && voteType === 'confirm' && newUserVote === 'confirm') {
    const authorId = targetIncident.authorId;
    const config = SentinelService.getCachedConfig();
    const threshold = config.minValidationThreshold || 15;
    const isTargetAuthor = Boolean(
      authorId && (
        authorId === userId || 
        (currentUser && authorId === currentUser.id) || 
        (auth?.currentUser?.uid && authorId === auth.currentUser.uid)
      )
    );

    // Only increment author's usefulIncidentsCount if ANOTHER user confirmed it (community validation)
    if (authorId && !isTargetAuthor) {
      const storedUser = UserRepository.get();
      if (storedUser && (storedUser.id === authorId || (auth?.currentUser?.uid && authorId === auth.currentUser.uid))) {
        storedUser.usefulIncidentsCount = (storedUser.usefulIncidentsCount || 0) + 1;
        saveUser(storedUser);
      }
      try {
        const profilesRaw = localStorage.getItem('afrisos_sentinel_profiles_v1');
        if (profilesRaw) {
          const profiles = JSON.parse(profilesRaw);
          const sp = profiles.find((p: any) => p.userId === authorId);
          if (sp) {
            sp.confirmedReports = (sp.confirmedReports || 0) + 1;
            localStorage.setItem('afrisos_sentinel_profiles_v1', JSON.stringify(profiles));
          }
        }
      } catch {}
    }
    // Only increment voter's totalConfirmations if voter confirmed someone else's report
    if (!isTargetAuthor && currentUser) {
      currentUser.totalConfirmations = (currentUser.totalConfirmations || 0) + 1;
      saveUser(currentUser);
    }
  }

  // Notification anonyme à l'auteur du signalement (uniquement si ajout de confirmation 👍 ou contestation 👎 par un AUTRE utilisateur)
  if (targetIncident && (newUserVote === 'confirm' || newUserVote === 'contest')) {
    try {
      AuthorReactionNotificationService.notifyAuthorOfReaction({
        targetId: targetIncident.id,
        targetKind: 'incident',
        authorId: targetIncident.authorId,
        reactorId: userId,
        altReactorIds: [currentUser?.id, auth?.currentUser?.uid],
        reactionType: newUserVote === 'confirm' ? 'like' : 'dislike',
        type: targetIncident.type,
        title: targetIncident.title,
        location: targetIncident.location
      });
    } catch (e) {
      console.warn('[Storage] Author reaction notification warning:', e);
    }
  }

  // Retourne la liste avec le vote dynamique appliqué pour le rafraîchissement d'état
  const mappedIncidents = updated.map(inc => ({
    ...inc,
    userVoted: inc.id === incidentId ? newUserVote : (userVotes[inc.id] || null)
  }));

  return { incidents: mappedIncidents, pointsEarned };
}

export function resetAllDemoData(): { incidents: Incident[]; user: SentinelleUser; favorites: FavoritePlace[]; notifications: NotificationItem[] } {
  const incidents = IncidentRepository.resetDemoData();
  const user = UserRepository.resetDemoData();
  const favorites = FavoriteRepository.resetDemoData();
  const notifications = NotificationRepository.resetDemoData();

  return { incidents, user, favorites, notifications };
}

import { calculateGeneralRisk as calculateGeneralRiskEngine } from '../services/IntelligenceService';

export const calculateGeneralRisk = calculateGeneralRiskEngine;

export function getDisabledFonts(): string[] {
  try {
    const raw = localStorage.getItem('afrisos_disabled_fonts');
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function setDisabledFonts(fonts: string[]): void {
  try {
    localStorage.setItem('afrisos_disabled_fonts', JSON.stringify(fonts));
  } catch {}
}

export { parseTimestampToMs, formatTimeAgo, getNotificationTimeAgo } from './timeAgo';

/**
 * Règle de vie : Marquer un incident comme 'Résolu' (par l'auteur, une Sentinelle ou Fondateur)
 * L'élément expire immédiatement (expiresAt = now, confidenceStatus = 'resolu', intelligenceStatus = 'RESOLVED').
 */
export async function resolveIncident(incidentId: string, resolvedByUserId?: string): Promise<Incident[]> {
  const incidents = IncidentRepository.getAll();
  if (!assertEmailVerifiedForAction()) {
    return incidents;
  }
  const nowIso = new Date().toISOString();
  let target: Incident | undefined;

  const updated = incidents.map((inc) => {
    if (inc.id === incidentId) {
      target = {
        ...inc,
        confidenceStatus: 'resolu' as const,
        intelligenceStatus: 'RESOLVED' as const,
        updatedAt: nowIso
      };
      return target;
    }
    return inc;
  });

  IncidentRepository.saveAll(updated);

  if (target) {
    try {
      await IncidentRepository.update(incidentId, {
        confidenceStatus: 'resolu',
        intelligenceStatus: 'RESOLVED',
        updatedAt: nowIso
      }, { strict: true });
    } catch (e) {
      console.warn('[storage] Firestore resolution sync failed (saved in local store):', e);
    }
  }

  return updated;
}

/**
 * Mettre à jour la situation d'un incident après publication (En cours / En amélioration / Terminé)
 * Si 'termine', applique l'expiration immédiate (cohérence avec 'Résolu').
 * Journalise la date et l'auteur de la mise à jour.
 */
export async function updateIncidentSituationStatus(
  incidentId: string, 
  newStatus: 'en_cours' | 'en_amelioration' | 'termine',
  updatedBy: string
): Promise<Incident[]> {
  if (!assertEmailVerifiedForAction()) {
    return IncidentRepository.getAll();
  }
  const isFinished = newStatus === 'termine';
  const nowIso = new Date().toISOString();
  
  const updates: Partial<Incident> = {
    currentStatus: newStatus,
    statusUpdatedAt: nowIso,
    statusUpdatedBy: updatedBy,
    updatedAt: nowIso
  };

  if (isFinished) {
    updates.confidenceStatus = 'resolu';
    updates.intelligenceStatus = 'RESOLVED';
  }

  // Également mettre à jour la publication citoyenne associée dans PublicationRepository
  try {
    const pubs = PublicationRepository.getAll();
    const targetPub = pubs.find(p => p.id === incidentId || p.incidentId === incidentId || p.emergencyEventId === incidentId);
    if (targetPub) {
      const updatedPub: CitizenPublication = {
        ...targetPub,
        currentStatus: newStatus,
        statusUpdatedAt: nowIso,
        statusUpdatedBy: updatedBy,
        expiresAt: isFinished ? nowIso : targetPub.expiresAt,
        updatedAt: nowIso
      };
      PublicationRepository.update(updatedPub);
    }
  } catch (e) {
    console.warn('[Storage] Publication sync warning:', e);
  }

  // Seul le Fondateur peut écrire intelligenceStatus côté serveur : pour l'auteur, on n'envoie que confidenceStatus « résolu »
  // + currentStatus « terminé » (suffisants pour que les autres utilisateurs voient l'incident terminé).
  const callerRole = String(UserRepository.get()?.role || '');
  const isFounderCaller = callerRole === 'FOUNDER' || callerRole === 'SUPER_FOUNDER';
  return await IncidentRepository.update(incidentId, updates, isFounderCaller ? undefined : { firestoreOmit: ['intelligenceStatus'] });
}

