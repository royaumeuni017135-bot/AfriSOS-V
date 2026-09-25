import React from 'react';
import { MessageSquare } from 'lucide-react';
import { useCommentCount } from '../../hooks/useCommentCount';

interface CommentButtonProps {
  pubId: string;
  onClick: () => void;
  initialCount?: number;
  id?: string;
}

export const CommentButton: React.FC<CommentButtonProps> = ({
  pubId,
  onClick,
  initialCount = 0,
  id
}) => {
  const count = useCommentCount(pubId, initialCount);

  return (
    <button
      type="button"
      id={id || `comment-btn-${pubId}`}
      onClick={onClick}
      className="px-3 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 dark:bg-amber-500/15 border border-amber-500/30 text-gray-950 dark:text-white text-xs font-extrabold flex items-center gap-1.5 transition-all active:scale-95 min-h-[44px] shadow-2xs"
      title="Ouvrir les commentaires"
    >
      <MessageSquare className="w-4 h-4 text-[#A98720] dark:text-[#D4AF37] shrink-0" />
      <span>Commentaires</span>
      <span className="text-[11px] font-mono font-black px-2 py-0.5 rounded-full bg-[#D4AF37]/20 dark:bg-[#D4AF37]/30 text-[#8C6B10] dark:text-[#FFE58F] min-w-[20px] text-center">
        {count}
      </span>
    </button>
  );
};
