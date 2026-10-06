import React, { useState } from 'react';
import { ThumbsUp, ThumbsDown } from 'lucide-react';

interface VoteButtonsProps {
  itemId: string;
  itemType: 'publication' | 'incident';
  likesCount: number;
  likedBy: string[];
  dislikesCount?: number;
  dislikedBy?: string[];
  firebaseUser: any;
  isGuest: boolean;
  isDerivedFromIncident?: boolean;
  isVotePending?: boolean;
  triggerAuthRequiredModal: (msg?: string) => void;
  onVoteChange?: (updatedLikesCount: number, updatedLikedBy: string[], updatedDislikesCount?: number, updatedDislikedBy?: string[]) => void;
  serviceToggleLike: (itemId: string, uid: string) => Promise<void>;
  serviceToggleDislike?: (itemId: string, uid: string) => Promise<void>;
}

export const VoteButtons: React.FC<VoteButtonsProps> = ({
  itemId,
  itemType,
  likesCount,
  likedBy,
  dislikesCount = 0,
  dislikedBy = [],
  firebaseUser,
  isGuest,
  isDerivedFromIncident = false,
  isVotePending = false,
  triggerAuthRequiredModal,
  onVoteChange,
  serviceToggleLike,
  serviceToggleDislike
}) => {
  const [isUpdating, setIsUpdating] = useState(false);

  const userId = firebaseUser?.uid;
  const isLiked = userId ? likedBy.includes(userId) : false;
  const isDisliked = userId ? dislikedBy.includes(userId) : false;
  const isDisabled = isUpdating || isVotePending || isDerivedFromIncident;

  const handleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDerivedFromIncident) return;
    if (isGuest || !userId) {
      triggerAuthRequiredModal("Pour voter ou soutenir cette publication, vous devez vous connecter avec votre compte Google.");
      return;
    }
    if (isUpdating || isVotePending) return;

    setIsUpdating(true);
    const prevLikedBy = [...likedBy];

    // Optimistic update si le callback est fourni
    if (onVoteChange) {
      const alreadyLiked = likedBy.includes(userId);
      let newLikedBy: string[];
      let newDislikedBy = [...dislikedBy];

      if (alreadyLiked) {
        newLikedBy = likedBy.filter(id => id !== userId);
      } else {
        newLikedBy = [...likedBy.filter(id => id !== userId), userId];
        // Retrait automatique du dislike opposé
        newDislikedBy = newDislikedBy.filter(id => id !== userId);
      }
      
      onVoteChange(newLikedBy.length, newLikedBy, newDislikedBy.length, newDislikedBy);
    }

    try {
      await serviceToggleLike(itemId, userId);
    } catch (err) {
      // Suppression de l'annulation redondante : le composant parent applique l'unique rollback
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDislike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDerivedFromIncident) return;
    if (isGuest || !userId) {
      triggerAuthRequiredModal("Pour contester ou voter sur cette publication, vous devez vous connecter avec votre compte Google.");
      return;
    }
    if (!serviceToggleDislike) return;
    if (isUpdating || isVotePending) return;

    setIsUpdating(true);
    const prevDislikedBy = [...dislikedBy];

    if (onVoteChange) {
      const alreadyDisliked = dislikedBy.includes(userId);
      let newDislikedBy: string[];
      let newLikedBy = [...likedBy];

      if (alreadyDisliked) {
        newDislikedBy = dislikedBy.filter(id => id !== userId);
      } else {
        newDislikedBy = [...dislikedBy.filter(id => id !== userId), userId];
        // Retrait automatique du like opposé
        newLikedBy = newLikedBy.filter(id => id !== userId);
      }

      onVoteChange(newLikedBy.length, newLikedBy, newDislikedBy.length, newDislikedBy);
    }

    try {
      await serviceToggleDislike(itemId, userId);
    } catch (err) {
      // Suppression de l'annulation redondante : gérée par le composant parent
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      {/* Thumbs Up / Like */}
      <button
        type="button"
        onClick={handleLike}
        disabled={isDisabled}
        className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all min-h-[40px] ${
          isDerivedFromIncident
            ? 'bg-gray-100/50 dark:bg-white/[0.02] border-gray-200/50 dark:border-white/5 text-gray-400 dark:text-gray-600 opacity-60 cursor-not-allowed'
            : isLiked
            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-400 font-extrabold shadow-xs active:scale-95 cursor-pointer'
            : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:border-emerald-500/50 active:scale-95 cursor-pointer'
        }`}
        title={
          isDerivedFromIncident
            ? "Signalement issu d'un incident de terrain (vote non applicable)"
            : isLiked
            ? "Retirer mon soutien"
            : "Soutenir avec un pouce 👍"
        }
      >
        <ThumbsUp className={`w-4 h-4 ${isLiked && !isDerivedFromIncident ? 'fill-current text-emerald-500' : ''}`} />
        <span>{likesCount}</span>
      </button>

      {/* Thumbs Down / Dislike (if supported) */}
      {serviceToggleDislike && (
        <button
          type="button"
          onClick={handleDislike}
          disabled={isDisabled}
          className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all min-h-[40px] ${
            isDerivedFromIncident
              ? 'bg-gray-100/50 dark:bg-white/[0.02] border-gray-200/50 dark:border-white/5 text-gray-400 dark:text-gray-600 opacity-60 cursor-not-allowed'
              : isDisliked
              ? 'bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-400 font-extrabold shadow-xs active:scale-95 cursor-pointer'
              : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:border-rose-500/50 active:scale-95 cursor-pointer'
          }`}
          title={
            isDerivedFromIncident
              ? "Signalement issu d'un incident de terrain (vote non applicable)"
              : isDisliked
              ? "Retirer ma contestation"
              : "Contester avec un pouce bas 👎"
          }
        >
          <ThumbsDown className={`w-4 h-4 ${isDisliked && !isDerivedFromIncident ? 'fill-current text-rose-500' : ''}`} />
          <span>{dislikesCount}</span>
        </button>
      )}
    </div>
  );
};
