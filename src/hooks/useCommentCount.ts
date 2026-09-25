import { useState, useEffect } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../config/firebase';

/**
 * Hook temps réel pour écouter le nombre de documents de commentaires
 * dans la sous-collection Firestore /publications/{pubId}/comments.
 */
export const useCommentCount = (publicationId: string, initialCount = 0) => {
  const [count, setCount] = useState(initialCount);

  useEffect(() => {
    if (!db || !publicationId) return;

    try {
      const commentsRef = collection(db, 'publications', publicationId, 'comments');
      const unsubscribe = onSnapshot(commentsRef, (snapshot) => {
        setCount(snapshot.size);
      }, (err) => {
        console.warn('[useCommentCount] Realtime comment count listener warning:', err);
      });
      return () => unsubscribe();
    } catch (err) {
      console.warn('[useCommentCount] Error subscribing to comment count:', err);
    }
  }, [publicationId]);

  return count;
};
