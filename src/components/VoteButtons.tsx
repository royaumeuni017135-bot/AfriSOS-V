import React, { useState, useRef } from 'react';
import { ThumbsUp, ThumbsDown } from 'lucide-react';
import { assertEmailVerifiedForAction } from '../utils/emailVerificationGuard';

export type PublicationReactionType = 'like' | 'dislike';

export interface ReactionOptionConfig {
  type: PublicationReactionType;
  label: string;
  incidentLabel: string;
  emoji: string;
}

export const PUBLICATION_REACTION_OPTIONS: ReadonlyArray<ReactionOptionConfig> = [
  { type: 'like', label: "J'aime", incidentLabel: 'Confirmer', emoji: '👍' },
  { type: 'dislike', label: "Je n'aime pas", incidentLabel: 'Contester', emoji: '👎' }
];

export function getVoteErrorMessage(err: any): string {
  const msg = (err?.message || String(err || '')).toLowerCase();
  const code = (err?.code || '').toLowerCase();
  if (
    msg.includes("could not reach backend") ||
    msg.includes("backend") ||
    msg.includes("offline") ||
    msg.includes("network") ||
    msg.includes("failed to fetch") ||
    code === "unavailable" ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
  ) {
    return "Pas de connexion, réessaie";
  }
  return "Le vote n'a pas pu être enregistré, réessayez.";
}

export interface VoteButtonsProps {
  itemId: string;
  itemType: 'publication' | 'incident';
  likesCount: number;
  likedBy: string[];
  dislikesCount?: number;
  dislikedBy?: string[];
  firebaseUser: any;
  currentUserId?: string;
  isGuest: boolean;
  isDerivedFromIncident?: boolean;
  isVotePending?: boolean;
  triggerAuthRequiredModal: (msg?: string) => void;
  onVoteChange?: (updatedLikesCount: number, updatedLikedBy: string[], updatedDislikesCount?: number, updatedDislikedBy?: string[]) => void;
  serviceToggleLike: (itemId: string, uid: string) => Promise<any>;
  serviceToggleDislike?: (itemId: string, uid: string) => Promise<any>;
}

export const VoteButtons: React.FC<VoteButtonsProps> = React.memo(({
  itemId,
  itemType,
  likesCount,
  likedBy,
  dislikesCount = 0,
  dislikedBy = [],
  firebaseUser,
  currentUserId,
  isGuest,
  isDerivedFromIncident = false,
  isVotePending = false,
  triggerAuthRequiredModal,
  onVoteChange,
  serviceToggleLike,
  serviceToggleDislike
}) => {
  const updatingRef = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isIncidentItem = isDerivedFromIncident || itemType === 'incident';
  const userId = firebaseUser?.uid || currentUserId;
  const propIsLiked = Boolean(userId && userId !== 'guest_user_id' && likedBy.includes(userId));
  const propIsDisliked = Boolean(userId && userId !== 'guest_user_id' && dislikedBy.includes(userId));

  // État local optimiste instantané pour éviter tout clignotement pendant la requête réseau
  const [optimisticState, setOptimisticState] = useState<{
    likesCount: number;
    dislikesCount: number;
    isLiked: boolean;
    isDisliked: boolean;
    likedBy: string[];
    dislikedBy: string[];
  } | null>(null);

  // Dès que les props parentes reflètent le nouvel état et qu'aucun clic n'est en vol, nettoyer l'état optimiste
  React.useEffect(() => {
    if (!updatingRef.current) {
      setOptimisticState(null);
    }
  }, [likesCount, dislikesCount, propIsLiked, propIsDisliked]);

  const effectiveLikesCount = optimisticState ? optimisticState.likesCount : likesCount;
  const effectiveDislikesCount = optimisticState ? optimisticState.dislikesCount : dislikesCount;
  const effectiveIsLiked = optimisticState ? optimisticState.isLiked : propIsLiked;
  const effectiveIsDisliked = optimisticState ? optimisticState.isDisliked : propIsDisliked;
  const effectiveLikedBy = optimisticState ? optimisticState.likedBy : likedBy;
  const effectiveDislikedBy = optimisticState ? optimisticState.dislikedBy : dislikedBy;

  // Pouce vers le haut (J'aime / Confirmer)
  const handleLike = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isGuest || !userId || userId === 'guest_user_id') {
      triggerAuthRequiredModal(
        isIncidentItem
          ? "Pour confirmer ce signalement, vous devez vous connecter avec votre compte Google."
          : "Pour voter ou soutenir cette publication, vous devez vous connecter avec votre compte Google."
      );
      return;
    }

    if (!assertEmailVerifiedForAction()) {
      return;
    }

    if (updatingRef.current) return;
    updatingRef.current = true;

    const prevSnapshot = {
      likesCount: effectiveLikesCount,
      dislikesCount: effectiveDislikesCount,
      isLiked: effectiveIsLiked,
      isDisliked: effectiveIsDisliked,
      likedBy: effectiveLikedBy,
      dislikedBy: effectiveDislikedBy
    };

    let newLikedBy: string[];
    let newDislikedBy = [...effectiveDislikedBy];

    if (effectiveIsLiked) {
      newLikedBy = effectiveLikedBy.filter(id => id !== userId);
    } else {
      newLikedBy = [...effectiveLikedBy.filter(id => id !== userId), userId];
      newDislikedBy = newDislikedBy.filter(id => id !== userId);
    }

    const nextLikesCount = newLikedBy.length;
    const nextDislikesCount = newDislikedBy.length;

    setOptimisticState({
      likesCount: nextLikesCount,
      dislikesCount: nextDislikesCount,
      isLiked: !effectiveIsLiked,
      isDisliked: false,
      likedBy: newLikedBy,
      dislikedBy: newDislikedBy
    });

    if (onVoteChange) {
      onVoteChange(nextLikesCount, newLikedBy, nextDislikesCount, newDislikedBy);
    }

    try {
      const res: any = await serviceToggleLike(itemId, userId);
      if (res && (res.success === false || (typeof res.pointsEarned === 'number' && res.pointsEarned === 0 && (!res.incidents || res.incidents.length === 0)))) {
        setOptimisticState(prevSnapshot);
        if (onVoteChange) {
          onVoteChange(prevSnapshot.likesCount, prevSnapshot.likedBy, prevSnapshot.dislikesCount, prevSnapshot.dislikedBy);
        }
      }
    } catch (err: any) {
      setOptimisticState(prevSnapshot);
      if (onVoteChange) {
        onVoteChange(prevSnapshot.likesCount, prevSnapshot.likedBy, prevSnapshot.dislikesCount, prevSnapshot.dislikedBy);
      }
      const errMsg = getVoteErrorMessage(err);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('afrisos:toast', { detail: { message: errMsg } }));
      }
    } finally {
      updatingRef.current = false;
      if (!isIncidentItem) setOptimisticState(null);
    }
  };

  // Pouce vers le bas (Je n'aime pas / Contester)
  const handleDislike = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isGuest || !userId || userId === 'guest_user_id') {
      triggerAuthRequiredModal(
        isIncidentItem
          ? "Pour contester ce signalement, vous devez vous connecter avec votre compte Google."
          : "Pour contester ou voter sur cette publication, vous devez vous connecter avec votre compte Google."
      );
      return;
    }

    if (!assertEmailVerifiedForAction()) {
      return;
    }

    if (!serviceToggleDislike) return;
    if (updatingRef.current) return;
    updatingRef.current = true;

    const prevSnapshot = {
      likesCount: effectiveLikesCount,
      dislikesCount: effectiveDislikesCount,
      isLiked: effectiveIsLiked,
      isDisliked: effectiveIsDisliked,
      likedBy: effectiveLikedBy,
      dislikedBy: effectiveDislikedBy
    };

    let newDislikedBy: string[];
    let newLikedBy = [...effectiveLikedBy];

    if (effectiveIsDisliked) {
      newDislikedBy = effectiveDislikedBy.filter(id => id !== userId);
    } else {
      newDislikedBy = [...effectiveDislikedBy.filter(id => id !== userId), userId];
      newLikedBy = newLikedBy.filter(id => id !== userId);
    }

    const nextLikesCount = newLikedBy.length;
    const nextDislikesCount = newDislikedBy.length;

    setOptimisticState({
      likesCount: nextLikesCount,
      dislikesCount: nextDislikesCount,
      isLiked: false,
      isDisliked: !effectiveIsDisliked,
      likedBy: newLikedBy,
      dislikedBy: newDislikedBy
    });

    if (onVoteChange) {
      onVoteChange(nextLikesCount, newLikedBy, nextDislikesCount, newDislikedBy);
    }

    try {
      const res: any = await serviceToggleDislike(itemId, userId);
      if (res && (res.success === false || (typeof res.pointsEarned === 'number' && res.pointsEarned === 0 && (!res.incidents || res.incidents.length === 0)))) {
        setOptimisticState(prevSnapshot);
        if (onVoteChange) {
          onVoteChange(prevSnapshot.likesCount, prevSnapshot.likedBy, prevSnapshot.dislikesCount, prevSnapshot.dislikedBy);
        }
      }
    } catch (err: any) {
      setOptimisticState(prevSnapshot);
      if (onVoteChange) {
        onVoteChange(prevSnapshot.likesCount, prevSnapshot.likedBy, prevSnapshot.dislikesCount, prevSnapshot.dislikedBy);
      }
      const errMsg = getVoteErrorMessage(err);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('afrisos:toast', { detail: { message: errMsg } }));
      }
    } finally {
      updatingRef.current = false;
      if (!isIncidentItem) setOptimisticState(null);
    }
  };

  return (
    <div
      ref={containerRef}
      data-testid={`feed-vote-group-${itemId}`}
      className="inline-flex items-center gap-1.5 shrink-0 select-none touch-manipulation"
    >
      {/* 1. 👍 Pouce vers le haut : J'aime (ou Confirmer sur incident) */}
      <button
        type="button"
        id={`feed-like-btn-${itemId}`}
        data-testid={`vote-like-btn-${itemId}`}
        onClick={handleLike}
        aria-label={isIncidentItem ? 'Confirmer' : "J'aime"}
        aria-pressed={effectiveIsLiked}
        className={`h-9 min-h-[36px] min-w-[48px] px-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors select-none shrink-0 relative touch-manipulation cursor-pointer active:scale-95 before:absolute before:-inset-1 before:content-[''] ${
          effectiveIsLiked
            ? 'bg-emerald-500/20 border-emerald-500 text-[#0B5D3B] dark:text-emerald-300 shadow-xs'
            : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:border-emerald-500/50'
        }`}
        title={isIncidentItem ? 'Confirmer ce signalement' : "J'aime"}
      >
        <ThumbsUp
          className={`w-4 h-4 shrink-0 ${effectiveIsLiked ? 'fill-current text-[#0B5D3B] dark:text-emerald-400' : ''}`}
        />
        <span
          data-testid={`like-count-${itemId}`}
          className={`text-[11px] font-mono font-extrabold tabular-nums min-w-[1.25rem] text-center inline-block ${
            effectiveIsLiked ? 'text-[#0B5D3B] dark:text-emerald-300' : 'text-gray-900 dark:text-gray-100'
          }`}
        >
          {effectiveLikesCount}
        </span>
      </button>

      {/* 2. 👎 Pouce vers le bas : Je n'aime pas (ou Contester sur incident) */}
      {serviceToggleDislike && (
        <button
          type="button"
          id={`feed-dislike-btn-${itemId}`}
          data-testid={`vote-dislike-btn-${itemId}`}
          onClick={handleDislike}
          aria-label={isIncidentItem ? 'Contester' : "Je n'aime pas"}
          aria-pressed={effectiveIsDisliked}
          className={`h-9 min-h-[36px] min-w-[48px] px-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors select-none shrink-0 relative touch-manipulation cursor-pointer active:scale-95 before:absolute before:-inset-1 before:content-[''] ${
            effectiveIsDisliked
              ? 'bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-400 shadow-xs'
              : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:border-rose-500/50'
          }`}
          title={isIncidentItem ? 'Contester ce signalement' : "Je n'aime pas"}
        >
          <ThumbsDown
            className={`w-4 h-4 shrink-0 ${effectiveIsDisliked ? 'fill-current text-rose-500' : ''}`}
          />
          <span
            data-testid={`dislike-count-${itemId}`}
            className="text-[11px] font-mono font-bold tabular-nums min-w-[1.25rem] text-center inline-block"
          >
            {effectiveDislikesCount}
          </span>
        </button>
      )}
    </div>
  );
}, (prev, next) => {
  const uid = next.firebaseUser?.uid || next.currentUserId || '';
  const prevLiked = Boolean(uid && Array.isArray(prev.likedBy) && prev.likedBy.includes(uid));
  const nextLiked = Boolean(uid && Array.isArray(next.likedBy) && next.likedBy.includes(uid));
  const prevDisliked = Boolean(uid && Array.isArray(prev.dislikedBy) && prev.dislikedBy.includes(uid));
  const nextDisliked = Boolean(uid && Array.isArray(next.dislikedBy) && next.dislikedBy.includes(uid));

  return (
    prev.itemId === next.itemId &&
    prev.itemType === next.itemType &&
    prev.likesCount === next.likesCount &&
    prev.dislikesCount === next.dislikesCount &&
    prevLiked === nextLiked &&
    prevDisliked === nextDisliked &&
    prev.isGuest === next.isGuest &&
    prev.isDerivedFromIncident === next.isDerivedFromIncident &&
    (prev.firebaseUser?.uid || prev.currentUserId) === (next.firebaseUser?.uid || next.currentUserId) &&
    Boolean(prev.serviceToggleDislike) === Boolean(next.serviceToggleDislike)
  );
});

VoteButtons.displayName = 'VoteButtons';
