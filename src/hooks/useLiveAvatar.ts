import { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { getSafePublicAvatar } from '../utils/publicIdentity';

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

export function useLiveAvatar(
  authorId: string | undefined, 
  fallbackAvatar?: string,
  fallbackFrameId?: string,
  fallbackAuraId?: string,
  fallbackAccessoryId?: string
): LiveAvatarData {
  const safeFallback = getSafePublicAvatar(fallbackAvatar);
  const [data, setData] = useState<LiveAvatarData>({ 
    avatar: safeFallback, 
    frameId: fallbackFrameId, 
    auraId: fallbackAuraId,
    accessoryId: fallbackAccessoryId
  });

  useEffect(() => {
    const resolvedFallback = getSafePublicAvatar(fallbackAvatar);
    if (!authorId) {
      setData({ avatar: resolvedFallback, frameId: fallbackFrameId, auraId: fallbackAuraId, accessoryId: fallbackAccessoryId });
      return;
    }

    if (authorId === 'founder' || authorId.length < 5) {
      setData({ avatar: resolvedFallback, frameId: fallbackFrameId, auraId: fallbackAuraId, accessoryId: fallbackAccessoryId });
      return;
    }

    const now = Date.now();
    const cached = avatarCache[authorId];

    if (cached && now - cached.fetchedAt < TTL_MS) {
      setData({
        ...cached.data,
        avatar: getSafePublicAvatar(cached.data.avatar, resolvedFallback)
      });
      return;
    }

    let isMounted = true;
    let fetchPromise = pendingRequests[authorId];

    if (!fetchPromise) {
      fetchPromise = (async () => {
        if (!db) return null;
        try {
          const userDocRef = doc(db, 'users', authorId);
          const snap = await getDoc(userDocRef);
          if (snap.exists()) {
            const userData = snap.data();
            const liveData: LiveAvatarData = {
              avatar: getSafePublicAvatar(userData, resolvedFallback),
              frameId: userData?.avatarFrameId || fallbackFrameId,
              auraId: userData?.avatarAuraId || fallbackAuraId,
              accessoryId: userData?.avatarAccessoryId || fallbackAccessoryId,
            };
            avatarCache[authorId] = {
              data: liveData,
              fetchedAt: Date.now()
            };
            return liveData;
          }
        } catch {
          // Lecture de users/{authorId} refusée pour un tiers : repli silencieux sur l'avatar public sûr
        }
        return null;
      })();
      pendingRequests[authorId] = fetchPromise;
    }

    fetchPromise.then((liveData) => {
      delete pendingRequests[authorId];
      if (isMounted) {
        if (liveData) {
          setData({
            avatar: getSafePublicAvatar(liveData.avatar, resolvedFallback),
            frameId: liveData.frameId || fallbackFrameId,
            auraId: liveData.auraId || fallbackAuraId,
            accessoryId: liveData.accessoryId || fallbackAccessoryId
          });
        } else {
          setData({ avatar: resolvedFallback, frameId: fallbackFrameId, auraId: fallbackAuraId, accessoryId: fallbackAccessoryId });
        }
      }
    });

    return () => {
      isMounted = false;
    };
  }, [authorId, fallbackAvatar, fallbackFrameId, fallbackAuraId, fallbackAccessoryId]);

  return data;
}

