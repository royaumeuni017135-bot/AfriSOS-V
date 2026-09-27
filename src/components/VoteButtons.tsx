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
  triggerAuthRequiredModal: (msg?: string) => void;
  onVoteChange: (updatedLikesCount: number, updatedLikedBy: string[], updatedDislikesCount?: number, updatedDislikedBy?: string[]) => void;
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
  triggerAuthRequiredModal,
  onVoteChange,
  serviceToggleLike,
  serviceToggleDislike
}) => {
  const [isUpdating, setIsUpdating] = useState(false);

  const userId = firebaseUser?.uid;
  const isLiked = userId ? likedBy.includes(userId) : false;
  const isDisliked = userId ? dislikedBy.includes(userId) : false;

  const handleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isGuest || !userId) {
      triggerAuthRequiredModal("Pour voter ou soutenir cette publication, vous devez vous connecter avec votre compte Google.");
      return;
    }
    if (isUpdating) return;

    setIsUpdating(true);
    const prevLikedBy = [...likedBy];
    const prevLikesCount = likesCount;

    // Optimistic update
    const alreadyLiked = prevLikedBy.includes(userId);
    let newLikedBy = alreadyLiked 
      ? prevLikedBy.filter(id => id !== userId)
      : [...prevLikedBy.filter(id => id !== userId), userId];
    let newLikesCount = newLikedBy.length;

    onVoteChange(newLikesCount, newLikedBy, dislikesCount, dislikedBy);

    try {
      await serviceToggleLike(itemId, userId);
    } catch (err) {
      // Rollback
      onVoteChange(prevLikesCount, prevLikedBy, dislikesCount, dislikedBy);
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDislike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isGuest || !userId) {
      triggerAuthRequiredModal("Pour contester ou voter sur cette publication, vous devez vous connecter avec votre compte Google.");
      return;
    }
    if (!serviceToggleDislike) return;
    if (isUpdating) return;

    setIsUpdating(true);
    const prevDislikedBy = [...dislikedBy];
    const prevDislikesCount = dislikesCount;

    const alreadyDisliked = prevDislikedBy.includes(userId);
    let newDislikedBy = alreadyDisliked
      ? prevDislikedBy.filter(id => id !== userId)
      : [...prevDislikedBy.filter(id => id !== userId), userId];
    let newDislikesCount = newDislikedBy.length;

    onVoteChange(likesCount, likedBy, newDislikesCount, newDislikedBy);

    try {
      await serviceToggleDislike(itemId, userId);
    } catch (err) {
      onVoteChange(likesCount, likedBy, prevDislikesCount, prevDislikedBy);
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
        disabled={isUpdating}
        className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 min-h-[40px] cursor-pointer ${
          isLiked
            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-400 font-extrabold shadow-xs'
            : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:border-emerald-500/50'
        }`}
        title={isLiked ? "Retirer mon soutien" : "Soutenir avec un pouce 👍"}
      >
        <ThumbsUp className={`w-4 h-4 ${isLiked ? 'fill-current text-emerald-500' : ''}`} />
        <span>{likesCount}</span>
      </button>

      {/* Thumbs Down / Dislike (if supported) */}
      {serviceToggleDislike && (
        <button
          type="button"
          onClick={handleDislike}
          disabled={isUpdating}
          className={`px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all active:scale-95 min-h-[40px] cursor-pointer ${
            isDisliked
              ? 'bg-rose-500/20 border-rose-500 text-rose-700 dark:text-rose-400 font-extrabold shadow-xs'
              : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:border-rose-500/50'
          }`}
          title={isDisliked ? "Retirer ma contestation" : "Contester avec un pouce bas 👎"}
        >
          <ThumbsDown className={`w-4 h-4 ${isDisliked ? 'fill-current text-rose-500' : ''}`} />
          <span>{dislikesCount}</span>
        </button>
      )}
    </div>
  );
};
