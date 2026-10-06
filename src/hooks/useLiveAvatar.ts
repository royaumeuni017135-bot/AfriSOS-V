import { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../config/firebase';

// Global memory cache of user avatars with fetched timestamp to respect TTL
interface CacheEntry {
  avatarUrl: string | null;
  fetchedAt: number;
}

const avatarCache: Record<string, CacheEntry> = {};
const pendingRequests: Record<string, Promise<string | null>> = {};
const TTL_MS = 15 * 60 * 1000; // 15 minutes TTL (900,000ms)

export function useLiveAvatar(authorId: string | undefined, fallbackAvatar?: string): string | undefined {
  const [avatar, setAvatar] = useState<string | undefined>(fallbackAvatar);

  useEffect(() => {
    if (!authorId) {
      setAvatar(fallbackAvatar);
      return;
    }

    // Ignore placeholder values like 'founder' or default IDs if they are not real UIDs
    if (authorId === 'founder' || authorId.length < 5) {
      setAvatar(fallbackAvatar);
      return;
    }

    const now = Date.now();
    const cached = avatarCache[authorId];

    if (cached && now - cached.fetchedAt < TTL_MS) {
      if (cached.avatarUrl) {
        setAvatar(cached.avatarUrl);
      } else {
        setAvatar(fallbackAvatar);
      }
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
            const data = snap.data();
            // Priority: user.avatar (app chosen) then user.photoURL
            const liveAvatar = data?.avatar || data?.photoURL || null;
            avatarCache[authorId] = {
              avatarUrl: liveAvatar,
              fetchedAt: Date.now()
            };
            return liveAvatar;
          }
        } catch (err) {
          console.warn(`[useLiveAvatar] Error fetching user ${authorId}:`, err);
        }
        // Cache null/fallback as a protective measure to avoid spamming Firestore on subsequent renders
        avatarCache[authorId] = {
          avatarUrl: null,
          fetchedAt: Date.now()
        };
        return null;
      })();

      pendingRequests[authorId] = fetchPromise;
    }

    fetchPromise.then((liveAvatar) => {
      // Cleanup pending promise
      delete pendingRequests[authorId];
      if (isMounted) {
        if (liveAvatar) {
          setAvatar(liveAvatar);
        } else {
          setAvatar(fallbackAvatar);
        }
      }
    });

    return () => {
      isMounted = false;
    };
  }, [authorId, fallbackAvatar]);

  return avatar;
}
