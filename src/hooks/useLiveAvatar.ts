import { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { getSafePublicAvatar, isFounderOrCofounder, isSimplePublicAvatarUrl, DEFAULT_NEUTRAL_PUBLIC_AVATAR } from '../utils/publicIdentity';
import { UserRepository } from '../repositories/UserRepository';
import { PublicationRepository } from '../repositories/PublicationRepository';

export interface LiveAvatarData {
  avatar?: string;
  frameId?: string;
  auraId?: string;
  accessoryId?: string;
}

interface CacheEntry {
  data: LiveAvatarData;
  fetchedAt: number;
}

const avatarCache: Record<string, CacheEntry> = {};
const pendingRequests: Record<string, Promise<LiveAvatarData | null>> = {};
const TTL_MS = 15 * 60 * 1000; // 15 minutes TTL

// Mémoire persistante : au démarrage, le Fondateur/Cofondateur s'affiche tout de suite avec sa DERNIÈRE photo connue,
// au lieu de passer par l'ancienne photo Google le temps que le profil public arrive du serveur.
const PERSIST_KEY = 'afrisos_live_avatar_v1';
const PERSIST_MAX_AVATAR_CHARS = 30000; // jamais de grosse image base64 dans le stockage local
const PERSIST_MAX_ENTRIES = 30;

function readPersistedAvatar(authorId: string): LiveAvatarData | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(PERSIST_KEY);
    if (!raw) return null;
    const entry = JSON.parse(raw)?.[authorId];
    return entry?.data && typeof entry.data.avatar === 'string' ? (entry.data as LiveAvatarData) : null;
  } catch {
    return null;
  }
}

function writePersistedAvatar(authorId: string, data: LiveAvatarData): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (!data.avatar || data.avatar.includes('dicebear') || data.avatar.length > PERSIST_MAX_AVATAR_CHARS) return;
    const raw = localStorage.getItem(PERSIST_KEY);
    const map: Record<string, { data: LiveAvatarData; at: number }> = raw ? JSON.parse(raw) || {} : {};
    map[authorId] = { data, at: Date.now() };
    const keys = Object.keys(map);
    if (keys.length > PERSIST_MAX_ENTRIES) {
      keys.sort((a, b) => (map[a].at || 0) - (map[b].at || 0)).slice(0, keys.length - PERSIST_MAX_ENTRIES).forEach((k) => delete map[k]);
    }
    localStorage.setItem(PERSIST_KEY, JSON.stringify(map));
  } catch {
    /* stockage plein ou indisponible : on continue sans mémoire persistante */
  }
}

function isGooglePhoto(url?: string): boolean {
  return !!url && /googleusercontent\.com|ggpht\.com|lh3\.google/i.test(url);
}

export function invalidateLiveAvatarCache(authorId?: string): void {
  if (authorId) {
    delete avatarCache[authorId];
    delete pendingRequests[authorId];
  } else {
    Object.keys(avatarCache).forEach((k) => delete avatarCache[k]);
    Object.keys(pendingRequests).forEach((k) => delete pendingRequests[k]);
  }
}

export function useLiveAvatar(
  authorId: string | undefined, 
  fallbackAvatar?: string,
  fallbackFrameId?: string,
  fallbackAuraId?: string,
  fallbackAccessoryId?: string
): LiveAvatarData {
  const resolveBestImmediateAvatar = (): string => {
    if (authorId && isFounderOrCofounder(authorId)) {
      // 1) valeur déjà obtenue pendant cette session, 2) dernière photo connue (mémoire persistante)
      const memAvatar = avatarCache[authorId]?.data?.avatar;
      if (memAvatar && !memAvatar.includes('dicebear')) return memAvatar;
      const persisted = readPersistedAvatar(authorId)?.avatar;
      if (persisted && !persisted.includes('dicebear')) return persisted;
    }
    const best = resolveBestImmediateAvatarRaw();
    // Fondateur/Cofondateur sans photo mémorisée : jamais l'ancienne photo Google en attendant la vraie
    if (authorId && isFounderOrCofounder(authorId) && isGooglePhoto(best)) return DEFAULT_NEUTRAL_PUBLIC_AVATAR;
    return best;
  };

  const resolveBestImmediateAvatarRaw = (): string => {
    if (authorId) {
      const localUser = UserRepository.get();
      if (localUser && localUser.id === authorId) {
        if (isFounderOrCofounder(localUser) && localUser.avatar && !localUser.avatar.includes('dicebear')) {
          return localUser.avatar;
        }
        return getSafePublicAvatar(localUser as any, fallbackAvatar);
      }
      const latestPubAvatar = PublicationRepository.getLatestAuthorAvatar(authorId);
      if (latestPubAvatar) {
        if (isFounderOrCofounder(authorId) && !latestPubAvatar.includes('dicebear')) {
          return latestPubAvatar;
        }
        if (!isFounderOrCofounder(authorId) && isSimplePublicAvatarUrl(latestPubAvatar)) {
          return latestPubAvatar;
        }
      }
    }
    return getSafePublicAvatar(authorId ? { id: authorId, authorId } : undefined, fallbackAvatar);
  };

  const [data, setData] = useState<LiveAvatarData>(() => ({ 
    avatar: resolveBestImmediateAvatar(), 
    frameId: fallbackFrameId, 
    auraId: fallbackAuraId,
    accessoryId: fallbackAccessoryId
  }));

  const setStableData = (next: LiveAvatarData) => {
    setData((prev) => {
      if (
        prev.avatar === next.avatar &&
        prev.frameId === next.frameId &&
        prev.auraId === next.auraId &&
        prev.accessoryId === next.accessoryId
      ) {
        return prev;
      }
      return next;
    });
  };

  useEffect(() => {
    let isMounted = true;

    const refreshAvatar = () => {
      const bestFallback = resolveBestImmediateAvatar();
      if (!authorId || authorId === 'founder' || authorId.length < 5) {
        if (isMounted) {
          setStableData({ avatar: bestFallback, frameId: fallbackFrameId, auraId: fallbackAuraId, accessoryId: fallbackAccessoryId });
        }
        return;
      }

      // Si l'utilisateur courant est l'auteur :
      // - Fondateur / Cofondateur : utiliser sa photo de profil locale à jour
      // - Citoyen : appliquer strictement getSafePublicAvatar (jamais de photo galerie ni Google)
      const localUser = UserRepository.get();
      if (localUser && localUser.id === authorId) {
        const resolvedLocalAvatar =
          isFounderOrCofounder(localUser) && localUser.avatar && !localUser.avatar.includes('dicebear')
            ? localUser.avatar
            : getSafePublicAvatar(localUser as any, fallbackAvatar);
        const selfLiveData: LiveAvatarData = {
          avatar: resolvedLocalAvatar,
          frameId: localUser.avatarFrameId || fallbackFrameId,
          auraId: localUser.avatarAuraId || fallbackAuraId,
          accessoryId: localUser.avatarAccessoryId || fallbackAccessoryId,
        };
        avatarCache[authorId] = { data: selfLiveData, fetchedAt: Date.now() };
        if (isFounderOrCofounder(localUser)) writePersistedAvatar(authorId, selfLiveData);
        if (isMounted) {
          setStableData(selfLiveData);
        }
        return;
      }

      const now = Date.now();
      const cached = avatarCache[authorId];

      if (cached && now - cached.fetchedAt < TTL_MS && cached.data.avatar) {
        if (isMounted) {
          setStableData({
            ...cached.data,
            avatar: cached.data.avatar
          });
        }
        return;
      }

      let fetchPromise = pendingRequests[authorId];

      if (!fetchPromise) {
        fetchPromise = (async () => {
          // Pour un profil tiers, ne jamais lire users/{authorId} (interdit par firestore.rules).
          // Pour le Fondateur, lire uniquement la source publique publicConfig/founderProfile.
          if (db && isFounderOrCofounder(authorId)) {
            try {
              const founderDocRef = doc(db, 'publicConfig', 'founderProfile');
              const snap = await getDoc(founderDocRef);
              if (snap.exists()) {
                const rawData = snap.data() || {};
                const enrichedFounderData = {
                  ...rawData,
                  id: authorId,
                  uid: authorId,
                  authorId,
                };
                const resolvedAvatar = getSafePublicAvatar(enrichedFounderData, bestFallback);
                const liveData: LiveAvatarData = {
                  avatar: resolvedAvatar,
                  frameId: rawData?.avatarFrameId || fallbackFrameId,
                  auraId: rawData?.avatarAuraId || fallbackAuraId,
                  accessoryId: rawData?.avatarAccessoryId || fallbackAccessoryId,
                };
                avatarCache[authorId] = {
                  data: liveData,
                  fetchedAt: Date.now()
                };
                writePersistedAvatar(authorId, liveData);
                return liveData;
              }
            } catch {
              // Repli sur les publications publiques si indisponible
            }
          }

          const latestFromPubs = PublicationRepository.getLatestAuthorAvatar(authorId);
          if (latestFromPubs) {
            const pubLiveData: LiveAvatarData = {
              avatar: latestFromPubs,
              frameId: fallbackFrameId,
              auraId: fallbackAuraId,
              accessoryId: fallbackAccessoryId,
            };
            avatarCache[authorId] = {
              data: pubLiveData,
              fetchedAt: Date.now()
            };
            return pubLiveData;
          }
          return null;
        })();
        pendingRequests[authorId] = fetchPromise;
      }

      fetchPromise.then((liveData) => {
        delete pendingRequests[authorId];
        if (isMounted) {
          if (liveData && liveData.avatar) {
            setStableData({
              avatar: liveData.avatar,
              frameId: liveData.frameId || fallbackFrameId,
              auraId: liveData.auraId || fallbackAuraId,
              accessoryId: liveData.accessoryId || fallbackAccessoryId
            });
          } else {
            setStableData({ avatar: bestFallback, frameId: fallbackFrameId, auraId: fallbackAuraId, accessoryId: fallbackAccessoryId });
          }
        }
      });
    };

    refreshAvatar();

    const handleUserUpdate = () => {
      if (authorId) {
        delete avatarCache[authorId];
      }
      refreshAvatar();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('afrisos_user_updated', handleUserUpdate);
    }

    return () => {
      isMounted = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('afrisos_user_updated', handleUserUpdate);
      }
    };
  }, [authorId, fallbackAvatar, fallbackFrameId, fallbackAuraId, fallbackAccessoryId]);

  return data;
}
