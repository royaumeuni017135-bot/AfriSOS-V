import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CitizenPublication, CitizenPublicationComment } from '../../types';
import { PublicationService } from '../../services/PublicationService';
import { useAuth } from '../../context/AuthContext';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { formatTimeAgo } from '../../utils/storage';
import { getPublicAuthorName, isFounderAuthor, getSafePublicAvatar } from '../../utils/publicIdentity';
import { db } from '../../config/firebase';
import { collection, onSnapshot, query, orderBy, doc, deleteDoc } from 'firebase/firestore';
import { X, Send, MessageSquare, Heart, Trash2, RefreshCw } from 'lucide-react';
import { UserAvatar } from '../shared/UserAvatar';
import { FounderNameBadge } from '../shared/FounderNameBadge';

interface CommentsBottomSheetProps {
  isOpen: boolean;
  onClose: () => void;
  publication: CitizenPublication | null;
  onLikeToggle?: (pubId: string) => void;
}

export const CommentsBottomSheet: React.FC<CommentsBottomSheetProps> = ({
  isOpen,
  onClose,
  publication,
  onLikeToggle
}) => {
  const { user, firebaseUser, isGuest, triggerAuthRequiredModal } = useAuth();
  const commentsSub = useSubFeature('publications_comments');
  const [comments, setComments] = useState<CitizenPublicationComment[]>([]);
  const [newCommentText, setNewCommentText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [keyboardHeight, setKeyboardHeight] = useState<number>(0);

  // Geste de glissement tactile vers le bas pour fermer (Swipe-down to close)
  const [dragStartY, setDragStartY] = useState<number | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState<number>(0);

  const commentsEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Synchronisation temps réel des commentaires depuis la sous-collection Firestore
  useEffect(() => {
    if (!isOpen || !publication) {
      setComments([]);
      setSubmitError(null);
      return;
    }

    const initialComments = Array.isArray(publication.comments) ? publication.comments : [];
    setComments(initialComments);

    if (!db) return;

    try {
      const commentsRef = collection(db, 'publications', publication.id, 'comments');
      const commentsQuery = query(commentsRef, orderBy('createdAt', 'asc'));

      const unsubscribeSubcollection = onSnapshot(commentsQuery, (snapshot) => {
        const fetchedComments: CitizenPublicationComment[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as any;
          const textVal = data.content || data.text;
          if (data && textVal) {
            fetchedComments.push({
              ...data,
              content: textVal,
              authorName: data.authorName || data.author || 'Citoyen AfriSOS',
              id: docSnap.id || data.id
            });
          }
        });

        if (fetchedComments.length > 0) {
          setComments(fetchedComments);
        } else if (snapshot.empty && initialComments.length > 0) {
          setComments(initialComments);
        } else if (snapshot.empty) {
          setComments([]);
        }
      }, (err) => {
        console.warn('[CommentsBottomSheet] Firestore subcollection realtime warning:', err);
      });

      return () => {
        unsubscribeSubcollection();
      };
    } catch (e) {
      console.warn('[CommentsBottomSheet] Error subscribing to comments:', e);
    }
  }, [isOpen, publication?.id]);

  // Ajustement dynamique avec le clavier virtuel mobile (visualViewport)
  useEffect(() => {
    if (!isOpen) {
      setKeyboardHeight(0);
      return;
    }

    const handleViewportChange = () => {
      if (typeof window !== 'undefined' && window.visualViewport) {
        const vv = window.visualViewport;
        const windowHeight = window.innerHeight;
        // Différence entre la hauteur de fenêtre et le viewport visuel actif
        const diff = windowHeight - vv.height - vv.offsetTop;
        if (diff > 80) {
          setKeyboardHeight(Math.max(0, Math.round(diff)));
        } else {
          setKeyboardHeight(0);
        }
      }
    };

    if (typeof window !== 'undefined' && window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleViewportChange);
      window.visualViewport.addEventListener('scroll', handleViewportChange);
    }
    window.addEventListener('resize', handleViewportChange);

    return () => {
      if (typeof window !== 'undefined' && window.visualViewport) {
        window.visualViewport.removeEventListener('resize', handleViewportChange);
        window.visualViewport.removeEventListener('scroll', handleViewportChange);
      }
      window.removeEventListener('resize', handleViewportChange);
    };
  }, [isOpen]);

  // Gestion du glissement tactile
  const handleTouchStart = (e: React.TouchEvent) => {
    setDragStartY(e.touches[0].clientY);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (dragStartY === null) return;
    const currentY = e.touches[0].clientY;
    const diff = currentY - dragStartY;
    if (diff > 0) {
      setDragOffsetY(diff);
    }
  };

  const handleTouchEnd = () => {
    if (dragOffsetY > 110) {
      onClose();
    }
    setDragStartY(null);
    setDragOffsetY(0);
  };

  if (!isOpen || !publication || !commentsSub.visible) return null;

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour commenter et participer aux échanges citoyens, connectez-vous avec votre compte Google.");
      return;
    }

    const trimmed = newCommentText.trim();
    if (!trimmed) return;

    setIsSubmitting(true);

    try {
      const res = await PublicationService.addComment(
        publication.id,
        {
          id: firebaseUser.uid,
          name: user.name || 'Citoyen AfriSOS',
          avatar: getSafePublicAvatar(user, user.avatar),
          avatarFrameId: user.avatarFrameId,
          avatarAuraId: user.avatarAuraId,
          avatarAccessoryId: user.avatarAccessoryId,
          level: user.level
        },
        trimmed
      );

      if (res.success && res.comment) {
        setNewCommentText('');
        setComments(prev => [...prev, res.comment!]);
        setTimeout(() => {
          commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 100);
      } else {
        setSubmitError(res.error || 'Erreur lors de l\'enregistrement du commentaire.');
      }
    } catch (err: any) {
      setSubmitError(err?.message || 'Une erreur inattendue est survenue.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!publication || !db || !firebaseUser) return;
    try {
      const commentRef = doc(db, 'publications', publication.id, 'comments', commentId);
      await deleteDoc(commentRef);
      setComments(prev => prev.filter(c => c.id !== commentId));
    } catch (err) {
      console.warn('[CommentsBottomSheet] Error deleting comment:', err);
    }
  };

  const isLiked = Boolean(
    publication.likedBy && Array.isArray(publication.likedBy) && (
      (firebaseUser?.uid && publication.likedBy.includes(firebaseUser.uid)) ||
      (user?.id && user.id !== 'guest_user_id' && publication.likedBy.includes(user.id))
    )
  );
  const likesCount = Array.isArray(publication.likedBy) ? publication.likedBy.length : (publication.likesCount || 0);

  return createPortal(
    <div 
      data-desktop-overlay="true"
      className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex flex-col justify-end items-center animate-in fade-in duration-200"
      onClick={onClose}
    >
      {/* Conteneur Bottom Sheet ancré en bas (Style TikTok) */}
      <div 
        className="w-full max-w-lg bg-white dark:bg-[#121214] border-t sm:border border-gray-200/80 dark:border-gray-800 rounded-t-[28px] sm:rounded-t-[32px] flex flex-col shadow-[0_-12px_45px_rgba(0,0,0,0.5)] overflow-hidden transition-transform duration-200 ease-out"
        style={{
          transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : 'none',
          marginBottom: `${keyboardHeight}px`,
          height: keyboardHeight > 0 ? `calc(100dvh - ${keyboardHeight}px - 30px)` : '65dvh',
          maxHeight: keyboardHeight > 0 ? `calc(100dvh - ${keyboardHeight}px - 30px)` : '72dvh'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Poignée tactile de glissement en haut */}
        <div 
          className="w-full pt-3 pb-1 cursor-grab active:cursor-grabbing shrink-0 flex flex-col items-center"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div className="w-12 h-1.5 rounded-full bg-gray-300 dark:bg-gray-700 mx-auto" />
        </div>

        {/* En-tête : Titre "Commentaires (N)" + Bouton de fermeture (X) */}
        <div 
          className="px-4 py-2.5 border-b border-gray-100 dark:border-gray-800/80 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-[#121214]"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          <div className="flex items-center gap-2 min-w-0">
            <MessageSquare className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <h3 className="text-xs sm:text-sm font-black text-gray-950 dark:text-white uppercase tracking-wider">
              Commentaires ({comments.length})
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-white bg-gray-100 dark:bg-white/10 transition-all flex items-center justify-center cursor-pointer active:scale-90"
            title="Fermer"
            aria-label="Fermer les commentaires"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Aperçu compact de l'auteur et de la publication */}
        <div className="px-4 py-2 bg-gray-50/80 dark:bg-black/30 border-b border-gray-100 dark:border-gray-800/60 flex items-center justify-between gap-2.5 shrink-0">
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className={`text-[11px] font-extrabold truncate ${
              publication.isOfficial ? 'text-[#D4AF37]' : 'text-gray-900 dark:text-white'
            }`}>
              {getPublicAuthorName(publication)}
            </p>
            <p className="text-[11px] text-gray-600 dark:text-gray-400 truncate">
              "{publication.caption || (publication.mediaType === 'PHOTO' ? 'Photo citoyenne partagée' : 'Vidéo citoyenne partagée')}"
            </p>
          </div>

          {onLikeToggle && !publication.likesDisabled && (
            <button
              type="button"
              onClick={() => onLikeToggle(publication.id)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-all cursor-pointer active:scale-95 ${
                isLiked 
                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 font-extrabold border border-rose-500/30' 
                  : 'bg-white dark:bg-white/5 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-800'
              }`}
              title="Aimer cette publication"
            >
              <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current text-rose-500' : ''}`} />
              <span>{likesCount}</span>
            </button>
          )}
        </div>

        {/* Message d'erreur d'envoi si présent */}
        {submitError && (
          <div className="px-3 py-1.5 bg-red-500/10 text-red-600 dark:text-red-400 text-[11px] border-b border-red-500/20 flex items-center justify-between shrink-0">
            <span>{submitError}</span>
            <button type="button" onClick={() => setSubmitError(null)} className="font-bold underline ml-2">Ignorer</button>
          </div>
        )}

        {/* Liste défilante des commentaires (au-dessus du champ de saisie) */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-gray-50/40 dark:bg-[#121214] overscroll-contain">
          {comments.length === 0 ? (
            <div className="py-10 text-center space-y-1.5 px-4 my-auto">
              <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/10 text-[#D4AF37] flex items-center justify-center mx-auto text-xl shadow-inner">
                💬
              </div>
              <p className="text-xs font-extrabold text-gray-900 dark:text-white">
                Aucun commentaire pour le moment
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-xs mx-auto">
                Soyez le premier citoyen à apporter une précision ou un témoignage !
              </p>
            </div>
          ) : (
            comments.map((comm) => {
              const isCurrentUser = Boolean(firebaseUser && comm.authorId === firebaseUser.uid);
              return (
                <div 
                  key={comm.id}
                  className={`p-2.5 sm:p-3 rounded-2xl border transition-all ${
                    isCurrentUser 
                      ? 'bg-amber-500/10 dark:bg-[#D4AF37]/10 border-[#D4AF37]/40 shadow-xs' 
                      : 'bg-white dark:bg-[#1C1C1E] border-gray-200/80 dark:border-gray-800/90 shadow-xs'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {/* Avatar rond 32px */}
                    <UserAvatar 
                      src={getSafePublicAvatar(comm as any, comm.authorAvatar)} 
                      frameId={comm.authorAvatarFrameId}
                      auraId={comm.authorAvatarAuraId}
                      accessoryId={comm.authorAvatarAccessoryId}
                      size={32}
                    />

                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0 truncate">
                          {isFounderAuthor(comm) ? (
                            <FounderNameBadge />
                          ) : (
                            <span className="text-xs font-bold text-gray-950 dark:text-white truncate">
                              {getPublicAuthorName(comm)}
                            </span>
                          )}
                          {isCurrentUser && (
                            <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-[#D4AF37] text-black shrink-0">
                              Vous
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400">
                            {formatTimeAgo(comm.createdAt)}
                          </span>
                          {isCurrentUser && (
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(comm.id)}
                              className="text-gray-400 hover:text-red-500 transition-colors p-0.5 cursor-pointer"
                              title="Supprimer mon commentaire"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-gray-800 dark:text-gray-200 leading-relaxed whitespace-pre-line font-normal">
                        {comm.content}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={commentsEndRef} />
        </div>

        {/* Barre de saisie fixée en bas de la Bottom Sheet */}
        <form 
          onSubmit={handlePostComment}
          className="p-2.5 pb-[max(10px,env(safe-area-inset-bottom))] border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-[#161616] flex items-center gap-2 shrink-0 shadow-lg"
        >
          <input
            ref={inputRef}
            type="text"
            disabled={!commentsSub.active || publication.commentsDisabled}
            value={newCommentText}
            onChange={(e) => setNewCommentText(e.target.value)}
            placeholder={
              publication.commentsDisabled 
                ? "Commentaires désactivés sur cette publication." 
                : commentsSub.active 
                ? "Ajouter une observation citoyenne..." 
                : "Commentaires désactivés par le Fondateur."
            }
            maxLength={300}
            className="flex-1 p-2.5 px-3.5 rounded-2xl bg-gray-100 dark:bg-black/60 border border-gray-300 dark:border-gray-700 text-xs text-gray-950 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37] outline-none min-h-[42px] font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!commentsSub.active || publication.commentsDisabled || isSubmitting || !newCommentText.trim()}
            className="py-2.5 px-3.5 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md disabled:opacity-40 disabled:pointer-events-none active:scale-95 transition-all min-h-[42px] min-w-[42px] cursor-pointer"
            title={publication.commentsDisabled ? "Commentaires désactivés" : "Publier le commentaire"}
          >
            {isSubmitting ? (
              <RefreshCw className="w-4 h-4 animate-spin shrink-0 text-black" />
            ) : (
              <Send className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden sm:inline">{isSubmitting ? 'Envoi…' : 'Publier'}</span>
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
};
