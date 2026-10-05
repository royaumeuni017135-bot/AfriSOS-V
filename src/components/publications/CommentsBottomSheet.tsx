import React, { useState, useEffect, useRef } from 'react';
import { CitizenPublication, CitizenPublicationComment } from '../../types';
import { PublicationService } from '../../services/PublicationService';
import { useAuth } from '../../context/AuthContext';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { formatTimeAgo } from '../../utils/storage';
import { getPublicAuthorName } from '../../utils/publicIdentity';
import { db } from '../../config/firebase';
import { collection, onSnapshot, query, orderBy, doc, deleteDoc } from 'firebase/firestore';
import { X, Send, MessageSquare, Heart, Trash2 } from 'lucide-react';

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

  // Auto-focus sur le champ de saisie à l'ouverture
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        inputRef.current?.focus();
        commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 250);
    }
  }, [isOpen]);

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
          avatar: user.avatar,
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

  const thumbUrl = publication.posterUrl || publication.mediaUrl || publication.media?.[0]?.posterUrl || publication.media?.[0]?.url;

  return (
    <div 
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-lg bg-white dark:bg-[#121212] border-t sm:border border-gray-200 dark:border-gray-800 rounded-t-3xl sm:rounded-3xl flex flex-col h-[65dvh] max-h-[65dvh] shadow-2xl animate-in slide-in-from-bottom-6 duration-300 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Poignée tactile mobile */}
        <div className="w-10 h-1 rounded-full bg-gray-300 dark:bg-gray-700 mx-auto mt-2.5 mb-1 shrink-0" />

        {/* En-tête de la Bottom Sheet */}
        <div className="px-4 py-2 border-b border-gray-200 dark:border-gray-800/80 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-[#121212]">
          <div className="flex items-center gap-2 min-w-0">
            <MessageSquare className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <h3 className="text-xs font-black text-gray-950 dark:text-white uppercase tracking-wider">
              Commentaires ({comments.length})
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-white bg-gray-100 dark:bg-white/10 transition-colors flex items-center justify-center cursor-pointer"
            title="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* En-tête compact Style TikTok (Pas de grand lecteur vidéo) */}
        <div className="px-3 py-2 bg-gray-50 dark:bg-[#1A1A1A] border-b border-gray-200 dark:border-gray-800/70 flex items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {thumbUrl ? (
              <img 
                src={thumbUrl} 
                alt="Aperçu" 
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                className="w-12 h-12 rounded-xl object-cover overflow-hidden shrink-0 border border-gray-200 dark:border-gray-800"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/30 flex items-center justify-center text-base shrink-0 font-bold">
                💬
              </div>
            )}
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="text-[11px] font-bold text-gray-900 dark:text-white truncate">
                {getPublicAuthorName(publication)}
              </p>
              <p className="text-[11px] text-gray-600 dark:text-gray-400 truncate">
                "{publication.caption || (publication.mediaType === 'PHOTO' ? 'Photo citoyenne partagée' : 'Vidéo citoyenne partagée')}"
              </p>
            </div>
          </div>

          {onLikeToggle && (
            <button
              type="button"
              onClick={() => onLikeToggle(publication.id)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 shrink-0 transition-all cursor-pointer ${
                isLiked 
                  ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400 font-extrabold' 
                  : 'bg-white dark:bg-black/40 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-800'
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

        {/* Liste défilante des commentaires */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-gray-50/50 dark:bg-[#121212]">
          {comments.length === 0 ? (
            <div className="py-8 text-center space-y-1.5 px-4 my-auto">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-[#D4AF37] flex items-center justify-center mx-auto text-lg">
                💬
              </div>
              <p className="text-xs font-extrabold text-gray-900 dark:text-white">
                Aucun commentaire pour le moment
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Soyez le premier citoyen à réagir ou apporter une précision !
              </p>
            </div>
          ) : (
            comments.map((comm) => {
              const isCurrentUser = Boolean(firebaseUser && comm.authorId === firebaseUser.uid);
              return (
                <div 
                  key={comm.id}
                  className={`p-2.5 rounded-2xl border transition-all ${
                    isCurrentUser 
                      ? 'bg-amber-500/10 dark:bg-[#D4AF37]/10 border-[#D4AF37]/40 shadow-xs' 
                      : 'bg-white dark:bg-[#1C1C1E] border-gray-200 dark:border-gray-800/90 shadow-xs'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {/* Avatar rond 32px */}
                    {comm.authorAvatar ? (
                      <img
                        src={comm.authorAvatar}
                        alt={getPublicAuthorName(comm)}
                        draggable={false}
                        onContextMenu={(e) => e.preventDefault()}
                        style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                        className="w-8 h-8 rounded-full object-cover border border-[#D4AF37]/60 shrink-0 select-none"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] text-xs font-black flex items-center justify-center shrink-0">
                        {getPublicAuthorName(comm).charAt(0).toUpperCase()}
                      </div>
                    )}

                    <div className="flex-1 min-w-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0 truncate">
                          <span className="text-xs font-bold text-gray-950 dark:text-white truncate">
                            {getPublicAuthorName(comm)}
                          </span>
                          {isCurrentUser && (
                            <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-[#D4AF37] text-black shrink-0">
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

        {/* Barre de saisie fixe en bas de la Bottom Sheet */}
        <form 
          onSubmit={handlePostComment}
          className="p-2.5 border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-[#161616] flex items-center gap-2 shrink-0 shadow-lg"
        >
          <input
            ref={inputRef}
            type="text"
            disabled={!commentsSub.active}
            value={newCommentText}
            onChange={(e) => setNewCommentText(e.target.value)}
            placeholder={commentsSub.active ? "Ajouter une observation citoyenne..." : "Commentaires désactivés par le Fondateur."}
            maxLength={300}
            className="flex-1 p-2.5 px-3.5 rounded-2xl bg-gray-100 dark:bg-black/60 border border-gray-300 dark:border-gray-700 text-xs text-gray-950 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37] outline-none min-h-[42px] font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!commentsSub.active || isSubmitting || !newCommentText.trim()}
            className="py-2.5 px-3.5 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md disabled:opacity-40 disabled:pointer-events-none active:scale-95 transition-all min-h-[42px] min-w-[42px] cursor-pointer"
            title="Publier le commentaire"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">Publier</span>
          </button>
        </form>
      </div>
    </div>
  );
};
