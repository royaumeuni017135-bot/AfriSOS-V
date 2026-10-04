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
      className="flex items-center justify-center gap-1.5 text-xs font-bold px-2.5 py-1.5 rounded-xl transition-all min-h-[44px] min-w-[44px] bg-gray-100 hover:bg-gray-200 dark:bg-white/5 dark:hover:bg-white/10 border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300"
      title="Commenter"
      aria-label="Commenter"
    >
      <MessageSquare className="w-4 h-4 text-[#A98720] dark:text-[#D4AF37] shrink-0" />
      <span className="text-[11px] font-mono font-black px-2 py-0.5 rounded-full bg-[#D4AF37]/20 dark:bg-[#D4AF37]/30 text-[#8C6B10] dark:text-[#FFE58F] min-w-[20px] text-center">
        {count}
      </span>
    </button>
  );
};
