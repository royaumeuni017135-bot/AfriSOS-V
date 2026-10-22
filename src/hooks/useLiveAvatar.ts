import { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { getSafePublicAvatar, isFounderOrCofounder } from '../utils/publicIdentity';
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
    if (authorId) {
      const localUser = UserRepository.get();
      if (localUser && localUser.id === authorId) {
        if (isFounderOrCofounder(localUser) && localUser.avatar && !localUser.avatar.includes('dicebear')) {
          return localUser.avatar;
        }
        return getSafePublicAvatar(localUser as any, fallbackAvatar);
      }
      const latestPubAvatar = PublicationRepository.getLatestAuthorAvatar(authorId);
      if (latestPubAvatar && !latestPubAvatar.includes('dicebear')) {
        return latestPubAvatar;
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

  useEffect(() => {
    let isMounted = true;

    const refreshAvatar = () => {
      const bestFallback = resolveBestImmediateAvatar();
      if (!authorId || authorId === 'founder' || authorId.length < 5) {
        if (isMounted) {
          setData({ avatar: bestFallback, frameId: fallbackFrameId, auraId: fallbackAuraId, accessoryId: fallbackAccessoryId });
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
        if (isMounted) {
          setData(selfLiveData);
        }
        return;
      }

      const now = Date.now();
      const cached = avatarCache[authorId];

      if (cached && now - cached.fetchedAt < TTL_MS && cached.data.avatar) {
        if (isMounted) {
          setData({
            ...cached.data,
            avatar: cached.data.avatar
          });
        }
        return;
      }

      let fetchPromise = pendingRequests[authorId];

      if (!fetchPromise) {
        fetchPromise = (async () => {
          if (!db) return null;
          try {
            const userDocRef = doc(db, 'users', authorId);
            const snap = await getDoc(userDocRef);
            if (snap.exists()) {
              const rawData = snap.data() || {};
              const enrichedUserData = {
                ...rawData,
                id: authorId,
                uid: authorId,
                authorId,
              };
              const resolvedAvatar = getSafePublicAvatar(enrichedUserData, bestFallback);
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
              return liveData;
            }
          } catch {
            // Si la lecture de users/{authorId} est restreinte par les règles Firestore pour un tiers,
            // utiliser l'avatar le plus récent trouvé dans les publications de cet auteur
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
            setData({
              avatar: liveData.avatar,
              frameId: liveData.frameId || fallbackFrameId,
              auraId: liveData.auraId || fallbackAuraId,
              accessoryId: liveData.accessoryId || fallbackAccessoryId
            });
          } else {
            setData({ avatar: bestFallback, frameId: fallbackFrameId, auraId: fallbackAuraId, accessoryId: fallbackAccessoryId });
          }
        }
      });
    };

    refreshAvatar();

    const handleUserOrPubsUpdate = () => {
      if (authorId) {
        delete avatarCache[authorId];
      }
      refreshAvatar();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('afrisos_user_updated', handleUserOrPubsUpdate);
      window.addEventListener('afrisos_publications_updated', handleUserOrPubsUpdate);
    }

    return () => {
      isMounted = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('afrisos_user_updated', handleUserOrPubsUpdate);
        window.removeEventListener('afrisos_publications_updated', handleUserOrPubsUpdate);
      }
    };
  }, [authorId, fallbackAvatar, fallbackFrameId, fallbackAuraId, fallbackAccessoryId]);

  return data;
}
