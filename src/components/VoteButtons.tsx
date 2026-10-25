import React, { useState, useRef, useEffect } from 'react';
import { ThumbsUp, ThumbsDown } from 'lucide-react';

export type PublicationReactionType = 'like' | 'dislike';

export interface ReactionOptionConfig {
  type: PublicationReactionType;
  label: string;
  incidentLabel: string;
  emoji: string;
}

/**
 * Structure extensible prête pour de futurs emojis de réaction,
 * sans les implémenter aujourd'hui.
 */
export const PUBLICATION_REACTION_OPTIONS: ReadonlyArray<ReactionOptionConfig> = [
  { type: 'like', label: "J'aime", incidentLabel: 'Confirmer', emoji: '👍' },
  { type: 'dislike', label: "Je n'aime pas", incidentLabel: 'Contester', emoji: '👎' }
];

const LONG_PRESS_DELAY_MS = 420;

interface VoteButtonsProps {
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

export const VoteButtons: React.FC<VoteButtonsProps> = ({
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
  const [isReactionMenuOpen, setIsReactionMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressTriggeredRef = useRef(false);

  const isIncidentItem = isDerivedFromIncident || itemType === 'incident';
  const userId = firebaseUser?.uid || currentUserId;
  const isLiked = Boolean(userId && userId !== 'guest_user_id' && likedBy.includes(userId));
  const isDisliked = Boolean(userId && userId !== 'guest_user_id' && dislikedBy.includes(userId));

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearLongPressTimer();
    };
  }, []);

  useEffect(() => {
    if (!isReactionMenuOpen) return;
    const handleOutside = (event: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsReactionMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsReactionMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isReactionMenuOpen]);

  const handleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isGuest || !userId || userId === 'guest_user_id') {
      triggerAuthRequiredModal("Pour voter ou soutenir cette publication, vous devez vous connecter avec votre compte Google.");
      return;
    }
    if (isUpdating || isVotePending) return;

    setIsUpdating(true);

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
    if (isGuest || !userId || userId === 'guest_user_id') {
      triggerAuthRequiredModal("Pour contester ou voter sur cette publication, vous devez vous connecter avec votre compte Google.");
      return;
    }
    if (!serviceToggleDislike) return;
    if (isUpdating || isVotePending) return;

    setIsUpdating(true);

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

  const startLongPress = () => {
    if (!serviceToggleDislike) return;
    longPressTriggeredRef.current = false;
    clearLongPressTimer();
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTriggeredRef.current = true;
      setIsReactionMenuOpen(true);
    }, LONG_PRESS_DELAY_MS);
  };

  const endLongPress = () => {
    clearLongPressTimer();
  };

  const handlePrimaryButtonClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (longPressTriggeredRef.current) {
      longPressTriggeredRef.current = false;
      return;
    }
    setIsReactionMenuOpen(false);
    await handleLike(e);
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    if (!serviceToggleDislike) return;
    e.preventDefault();
    e.stopPropagation();
    clearLongPressTimer();
    setIsReactionMenuOpen(prev => !prev);
  };

  const handleSelectReaction = async (e: React.MouseEvent, type: PublicationReactionType) => {
    e.stopPropagation();
    setIsReactionMenuOpen(false);
    if (type === 'like') {
      await handleLike(e);
    } else if (type === 'dislike') {
      await handleDislike(e);
    }
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center shrink-0">
      {/* Bouton pouce unique en icône seule (sans le mot « J'aime ») :
          Appui court = J'aime (ou Confirmer), Appui long = menu flottant « Je n'aime pas » (ou Contester) */}
      <button
        type="button"
        id={`feed-like-btn-${itemId}`}
        data-testid={`vote-like-btn-${itemId}`}
        onClick={handlePrimaryButtonClick}
        onContextMenu={handleContextMenu}
        onPointerDown={startLongPress}
        onPointerUp={endLongPress}
        onPointerLeave={endLongPress}
        onPointerCancel={endLongPress}
        aria-label={isIncidentItem ? 'Confirmer' : "J'aime"}
        aria-haspopup={Boolean(serviceToggleDislike)}
        aria-expanded={isReactionMenuOpen}
        className={`h-9 min-h-[36px] px-2.5 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors select-none shrink-0 relative before:absolute before:-inset-1.5 before:content-[''] ${
          isLiked
            ? 'bg-emerald-500/20 border-emerald-500 text-emerald-700 dark:text-emerald-400 shadow-xs active:scale-95 cursor-pointer'
            : isDisliked
            ? 'bg-rose-500/15 border-rose-500/60 text-rose-700 dark:text-rose-400 shadow-xs active:scale-95 cursor-pointer'
            : 'bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:border-emerald-500/50 active:scale-95 cursor-pointer'
        }`}
        title={
          isIncidentItem
            ? 'Appui court : Confirmer • Appui long : Contester'
            : "Appui court : J'aime • Appui long : Je n'aime pas"
        }
      >
        <ThumbsUp
          className={`w-4 h-4 shrink-0 ${
            isLiked ? 'fill-current text-emerald-500' : ''
          }`}
        />
        <span
          data-testid={`like-count-${itemId}`}
          className="text-[11px] font-mono font-bold tabular-nums min-w-[1rem] text-center inline-block"
        >
          {likesCount}
        </span>

        {/* Compteur de dislikes discret à largeur réservée (aucun décalage de mise en page) */}
        {serviceToggleDislike && (
          <span
            data-testid={`dislike-count-${itemId}`}
            className={`inline-flex items-center gap-0.5 pl-1.5 ml-0.5 border-l border-gray-300/60 dark:border-white/10 text-[10px] font-mono font-medium tabular-nums min-w-[1.4rem] justify-center ${
              isDisliked
                ? 'text-rose-600 dark:text-rose-400 font-bold'
                : 'text-gray-400 dark:text-gray-500'
            }`}
            title={`${isIncidentItem ? 'Contestations' : "Je n'aime pas"} : ${dislikesCount}`}
          >
            <ThumbsDown
              className={`w-3 h-3 shrink-0 ${
                isDisliked ? 'fill-current text-rose-500' : ''
              }`}
            />
            <span className="tabular-nums min-w-[0.6rem] text-center inline-block">{dislikesCount}</span>
          </span>
        )}
      </button>

      {/* Petit menu flottant juste au-dessus (position: absolute -> aucun décalage de mise en page) */}
      {isReactionMenuOpen && serviceToggleDislike && (
        <div
          role="menu"
          data-testid={`reaction-menu-${itemId}`}
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-full left-0 mb-1.5 z-50 flex items-center gap-1 p-1 rounded-2xl bg-white dark:bg-[#1A1A1A] border border-gray-200 dark:border-gray-800 shadow-xl whitespace-nowrap"
        >
          {PUBLICATION_REACTION_OPTIONS.map((option) => {
            const isOptionActive =
              (option.type === 'like' && isLiked) ||
              (option.type === 'dislike' && isDisliked);
            const displayLabel = isIncidentItem ? option.incidentLabel : option.label;
            return (
              <button
                key={option.type}
                type="button"
                role="menuitem"
                data-testid={`reaction-option-${option.type}-${itemId}`}
                onClick={(e) => handleSelectReaction(e, option.type)}
                className={`px-2.5 py-1.5 min-h-[36px] rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer active:scale-95 ${
                  option.type === 'dislike'
                    ? isOptionActive
                      ? 'bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-500/50'
                      : 'hover:bg-rose-500/10 text-gray-700 dark:text-gray-200'
                    : isOptionActive
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/50'
                    : 'hover:bg-emerald-500/10 text-gray-700 dark:text-gray-200'
                }`}
              >
                {option.type === 'like' ? (
                  <ThumbsUp className={`w-3.5 h-3.5 shrink-0 ${isOptionActive ? 'fill-current text-emerald-500' : 'text-emerald-500'}`} />
                ) : (
                  <ThumbsDown className={`w-3.5 h-3.5 shrink-0 ${isOptionActive ? 'fill-current text-rose-500' : 'text-rose-500'}`} />
                )}
                <span>{displayLabel}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

