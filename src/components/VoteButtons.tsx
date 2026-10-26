import React, { useState, useRef } from 'react';
import { ThumbsUp, ThumbsDown } from 'lucide-react';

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
  serviceToggleLike: (itemId: string, uid: string) => Promise<void>;
  serviceToggleDislike?: (itemId: string, uid: string) => Promise<void>;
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
  const [isUpdating, setIsUpdating] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isIncidentItem = isDerivedFromIncident || itemType === 'incident';
  const userId = firebaseUser?.uid || currentUserId;
  const isLiked = Boolean(userId && userId !== 'guest_user_id' && likedBy.includes(userId));
  const isDisliked = Boolean(userId && userId !== 'guest_user_id' && dislikedBy.includes(userId));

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
    if (isUpdating || isVotePending) return;

    setIsUpdating(true);

    const alreadyLiked = likedBy.includes(userId);
    let newLikedBy: string[];
    let newDislikedBy = [...dislikedBy];

    if (alreadyLiked) {
      newLikedBy = likedBy.filter(id => id !== userId);
    } else {
      newLikedBy = [...likedBy.filter(id => id !== userId), userId];
      // Règle d'exclusivité stricte : un utilisateur ne peut pas avoir like ET dislike
      newDislikedBy = newDislikedBy.filter(id => id !== userId);
    }

    if (onVoteChange) {
      onVoteChange(newLikedBy.length, newLikedBy, newDislikedBy.length, newDislikedBy);
    }

    try {
      await serviceToggleLike(itemId, userId);
    } catch (err: any) {
      // Rollback en cas d'échec
      if (onVoteChange) {
        onVoteChange(likesCount, likedBy, dislikesCount, dislikedBy);
      }
      const errMsg = getVoteErrorMessage(err);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('afrisos:toast', { detail: { message: errMsg } }));
      }
    } finally {
      setIsUpdating(false);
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
    if (!serviceToggleDislike) return;
    if (isUpdating || isVotePending) return;

    setIsUpdating(true);

    const alreadyDisliked = dislikedBy.includes(userId);
    let newDislikedBy: string[];
    let newLikedBy = [...likedBy];

    if (alreadyDisliked) {
      newDislikedBy = dislikedBy.filter(id => id !== userId);
    } else {
      newDislikedBy = [...dislikedBy.filter(id => id !== userId), userId];
      // Règle d'exclusivité stricte : un utilisateur ne peut pas avoir like ET dislike
      newLikedBy = newLikedBy.filter(id => id !== userId);
    }

    if (onVoteChange) {
      onVoteChange(newLikedBy.length, newLikedBy, newDislikedBy.length, newDislikedBy);
    }

    try {
      await serviceToggleDislike(itemId, userId);
    } catch (err: any) {
      // Rollback en cas d'échec
      if (onVoteChange) {
        onVoteChange(likesCount, likedBy, dislikesCount, dislikedBy);
      }
      const errMsg = getVoteErrorMessage(err);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('afrisos:toast', { detail: { message: errMsg } }));
      }
    } finally {
      setIsUpdating(false);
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
        disabled={isUpdating || isVotePending}
        aria-label={isIncidentItem ? 'Confirmer' : "J'aime"}
        aria-pressed={isLiked}
        className={`h-9 min-h-[36px] min-w-[48px] px-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors select-none shrink-0 relative touch-manipulation cursor-pointer active:scale-95 before:absolute before:-inset-1 before:content-[''] ${
          isLiked
            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-400 shadow-xs'
            : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:border-emerald-500/50'
        }`}
        title={isIncidentItem ? 'Confirmer ce signalement' : "J'aime"}
      >
        <ThumbsUp
          className={`w-4 h-4 shrink-0 ${isLiked ? 'fill-current text-emerald-500' : ''}`}
        />
        <span
          data-testid={`like-count-${itemId}`}
          className="text-[11px] font-mono font-bold tabular-nums min-w-[1.25rem] text-center inline-block"
        >
          {likesCount}
        </span>
      </button>

      {/* 2. 👎 Pouce vers le bas : Je n'aime pas (ou Contester sur incident) */}
      {serviceToggleDislike && (
        <button
          type="button"
          id={`feed-dislike-btn-${itemId}`}
          data-testid={`vote-dislike-btn-${itemId}`}
          onClick={handleDislike}
          disabled={isUpdating || isVotePending}
          aria-label={isIncidentItem ? 'Contester' : "Je n'aime pas"}
          aria-pressed={isDisliked}
          className={`h-9 min-h-[36px] min-w-[48px] px-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1 transition-colors select-none shrink-0 relative touch-manipulation cursor-pointer active:scale-95 before:absolute before:-inset-1 before:content-[''] ${
            isDisliked
              ? 'bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-400 shadow-xs'
              : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:border-rose-500/50'
          }`}
          title={isIncidentItem ? 'Contester ce signalement' : "Je n'aime pas"}
        >
          <ThumbsDown
            className={`w-4 h-4 shrink-0 ${isDisliked ? 'fill-current text-rose-500' : ''}`}
          />
          <span
            data-testid={`dislike-count-${itemId}`}
            className="text-[11px] font-mono font-bold tabular-nums min-w-[1.25rem] text-center inline-block"
          >
            {dislikesCount}
          </span>
        </button>
      )}
    </div>
  );
});

VoteButtons.displayName = 'VoteButtons';
