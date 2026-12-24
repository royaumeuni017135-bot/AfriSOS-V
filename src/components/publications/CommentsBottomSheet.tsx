import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CitizenPublication, CitizenPublicationComment } from '../../types';
import { PublicationService } from '../../services/PublicationService';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { useAuth } from '../../context/AuthContext';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { formatTimeAgo } from '../../utils/storage';
import { getPublicAuthorName, isFounderAuthor, getSafePublicAvatar } from '../../utils/publicIdentity';
import { db } from '../../config/firebase';
import { collection, onSnapshot, query, limit, doc, deleteDoc, getDoc, updateDoc } from 'firebase/firestore';
import { X, Send, MessageSquare, Heart, Trash2, RefreshCw, MoreHorizontal, Pin, PinOff } from 'lucide-react';
import { UserAvatar } from '../shared/UserAvatar';
import { FounderNameBadge } from '../shared/FounderNameBadge';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../../utils/emailVerificationGuard';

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
  const [draftsByPublication, setDraftsByPublication] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { keyboardInset } = useKeyboardInset();
  // Réponse en cours (commentaire auquel on répond) et menu d'actions (appui long / ⋯)
  const [replyTo, setReplyTo] = useState<CitizenPublicationComment | null>(null);
  const [menuComment, setMenuComment] = useState<CitizenPublicationComment | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      setReplyTo(null);
      setMenuComment(null);
      return;
    }

    const initialComments = Array.isArray(publication.comments) ? publication.comments : [];
    setComments(initialComments);

    if (!db) return;

    try {
      const commentsRef = collection(db, 'publications', publication.id, 'comments');
      const commentsQuery = query(commentsRef, limit(300)); // Pas d'orderBy ici pour ne pas exclure les docs sans createdAt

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

        // Tri côté client pour inclure les commentaires sans createdAt (placés à la fin ou au début selon besoin)
        const sortedComments = fetchedComments.sort((a, b) => {
          const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return timeA - timeB;
        });

        // Mise à jour de l'état avec dédoublonnement par ID
        setComments(prev => {
          const map = new Map<string, CitizenPublicationComment>();
          // On garde l'existant puis on écrase avec le snapshot frais (source de vérité)
          prev.forEach(c => map.set(c.id, c));
          sortedComments.forEach(c => map.set(c.id, c));
          
          return Array.from(map.values()).sort((a, b) => {
            const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return tA - tB;
          });
        });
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

  // Défilement automatique vers le dernier commentaire lorsque le clavier s'ouvre
  useEffect(() => {
    if (keyboardInset > 0) {
      setTimeout(() => {
        commentsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
    }
  }, [keyboardInset]);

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

  const currentPubId = publication.id;
  const currentDraft = draftsByPublication[currentPubId] ?? '';

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (publication.commentsDisabled || publication.allowComments === false) {
      setSubmitError("Les commentaires sont désactivés sur cette publication.");
      return;
    }

    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour commenter et participer aux échanges citoyens, connectez-vous avec votre compte Google.");
      return;
    }

    if (!assertEmailVerifiedForAction({ user: firebaseUser })) {
      setSubmitError(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      return;
    }

    const trimmed = currentDraft.trim();
    if (!trimmed) return;

    setIsSubmitting(true);

    try {
      const res = await PublicationService.addComment(
        currentPubId,
        {
          id: firebaseUser.uid,
          name: getPublicAuthorName(user),
          publicPseudo: user.publicPseudo,
          avatar: getSafePublicAvatar(user, user.publicAvatar),
          avatarFrameId: user.avatarFrameId,
          avatarAuraId: user.avatarAuraId,
          avatarAccessoryId: user.avatarAccessoryId,
          level: user.level
        },
        trimmed,
        replyTo?.id || null
      );

      if (res.success && res.comment) {
        setReplyTo(null);
        setDraftsByPublication(prev => ({ ...prev, [currentPubId]: '' }));
        // Dédoublonnement lors de l'ajout local
        setComments(prev => {
          const map = new Map<string, CitizenPublicationComment>();
          prev.forEach(c => map.set(c.id, c));
          map.set(res.comment!.id, res.comment!);
          return Array.from(map.values()).sort((a, b) => {
            const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return tA - tB;
          });
        });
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

  const isFounderUser = PublicationService.isFounder(firebaseUser?.email, user as any);

  // Supprime un commentaire (et ses réponses si on est fondateur) puis met à jour le compteur
  const handleDeleteComment = async (commentId: string) => {
    if (!publication || !db || !firebaseUser) return;
    if (!assertEmailVerifiedForAction({ user: firebaseUser })) {
      setSubmitError(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      return;
    }
    try {
      const ids = [commentId];
      if (isFounderUser) {
        comments.forEach(c => { if (c.parentId === commentId) ids.push(c.id); });
      }
      for (const id of ids) {
        await deleteDoc(doc(db, 'publications', publication.id, 'comments', id));
      }
      setComments(prev => prev.filter(c => !ids.includes(c.id)));

      const pubRef = doc(db, 'publications', publication.id);
      let currentCount = typeof publication.commentsCount === 'number' ? publication.commentsCount : comments.length;
      try {
        const parentSnap = await getDoc(pubRef);
        if (parentSnap && typeof parentSnap.exists === 'function' && parentSnap.exists()) {
          const parentData = typeof parentSnap.data === 'function' ? parentSnap.data() : undefined;
          if (typeof parentData?.commentsCount === 'number') {
            currentCount = parentData.commentsCount;
          }
        }
      } catch {
        // Repli sur le compteur local
      }
      const nextCommentsCount = Math.max(0, currentCount - ids.length);
      await updateDoc(pubRef, {
        commentsCount: nextCommentsCount,
        updatedAt: new Date().toISOString()
      });
    } catch (err) {
      console.warn('[CommentsBottomSheet] Error deleting comment:', err);
      setSubmitError("Impossible de supprimer ce commentaire.");
    }
  };

  // J'aime / retirer son j'aime sur un commentaire
  const handleLikeComment = async (comm: CitizenPublicationComment) => {
    if (!publication || !db) return;
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal("Pour aimer un commentaire, connectez-vous avec votre compte Google.");
      return;
    }
    if (!assertEmailVerifiedForAction({ user: firebaseUser })) {
      setSubmitError(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      return;
    }
    const uid = firebaseUser.uid;
    const current = Array.isArray(comm.likedBy) ? comm.likedBy : [];
    const next = current.includes(uid) ? current.filter(x => x !== uid) : [...current, uid];
    // Affichage immédiat, puis écriture serveur (retour arrière si refus)
    setComments(prev => prev.map(c => c.id === comm.id ? { ...c, likedBy: next, likesCount: next.length } : c));
    try {
      await updateDoc(doc(db, 'publications', publication.id, 'comments', comm.id), { likedBy: next, likesCount: next.length });
    } catch (err) {
      console.warn('[CommentsBottomSheet] like comment refused:', err);
      setComments(prev => prev.map(c => c.id === comm.id ? { ...c, likedBy: current, likesCount: current.length } : c));
    }
  };

  // Épingler / désépingler (fondateur uniquement ; une seule épingle à la fois)
  const handlePinComment = async (comm: CitizenPublicationComment) => {
    if (!publication || !db || !isFounderUser) return;
    const willPin = !comm.pinned;
    try {
      if (willPin) {
        for (const other of comments.filter(c => c.pinned && c.id !== comm.id)) {
          await updateDoc(doc(db, 'publications', publication.id, 'comments', other.id), { pinned: false, pinnedAt: null });
        }
      }
      await updateDoc(doc(db, 'publications', publication.id, 'comments', comm.id), {
        pinned: willPin,
        pinnedAt: willPin ? new Date().toISOString() : null
      });
      setComments(prev => prev.map(c => c.id === comm.id ? { ...c, pinned: willPin } : (willPin && c.pinned ? { ...c, pinned: false } : c)));
    } catch (err) {
      console.warn('[CommentsBottomSheet] pin comment error:', err);
      setSubmitError("Impossible d'épingler ce commentaire.");
    }
  };

  const startLongPress = (comm: CitizenPublicationComment) => {
    if (longPressTimer.current) clearTimeout(longPressTimer.current);
    longPressTimer.current = setTimeout(() => setMenuComment(comm), 500);
  };
  const cancelLongPress = () => {
    if (longPressTimer.current) { clearTimeout(longPressTimer.current); longPressTimer.current = null; }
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
      {/* Conteneur Bottom Sheet ancré en bas (Style TikTok - Hauteur 3/4 d'écran figée à 75dvh) */}
      <div 
        className="relative w-full max-w-lg bg-white dark:bg-[#121214] border-t sm:border border-gray-200/80 dark:border-gray-800 rounded-t-[28px] sm:rounded-t-[32px] flex flex-col shadow-[0_-12px_45px_rgba(0,0,0,0.5)] overflow-hidden transition-transform duration-200 ease-out"
        style={{
          transform: dragOffsetY > 0 ? `translateY(${dragOffsetY}px)` : 'none',
          height: '75dvh',
          maxHeight: '75dvh'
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
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5 bg-gray-50/40 dark:bg-[#121214] overscroll-contain">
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
            (() => {
              const ids = new Set(comments.map(c => c.id));
              // Commentaires principaux : épinglé d'abord, puis ordre d'arrivée (réponses orphelines = principales)
              const topLevel = comments
                .filter(c => !c.parentId || !ids.has(c.parentId))
                .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
              const renderOne = (comm: CitizenPublicationComment, isReply: boolean) => {
                const isCurrentUser = Boolean(firebaseUser && comm.authorId === firebaseUser.uid);
                const liked = Boolean(firebaseUser && Array.isArray(comm.likedBy) && comm.likedBy.includes(firebaseUser.uid));
                const likeN = Array.isArray(comm.likedBy) ? comm.likedBy.length : (comm.likesCount || 0);
                return (
                  <div
                    key={comm.id}
                    data-testid={isReply ? 'comment-reply' : 'comment-item'}
                    onTouchStart={() => startLongPress(comm)}
                    onTouchEnd={cancelLongPress}
                    onTouchMove={cancelLongPress}
                    onContextMenu={(e) => { e.preventDefault(); setMenuComment(comm); }}
                    className={`flex items-start gap-2.5 select-none ${isReply ? 'ml-9 mt-2' : ''}`}
                  >
                    <UserAvatar
                      src={getSafePublicAvatar(
                        isCurrentUser || (user && comm.authorId === user.id) ? user : (comm as any),
                        PublicationRepository.getLatestAuthorAvatar(comm.authorId) || comm.authorAvatar
                      )}
                      frameId={comm.authorAvatarFrameId}
                      auraId={comm.authorAvatarAuraId}
                      accessoryId={comm.authorAvatarAccessoryId}
                      size={isReply ? 26 : 32}
                    />
                    <div className="flex-1 min-w-0">
                      {comm.pinned && (
                        <div data-testid="comment-pinned-badge" className="flex items-center gap-1 text-[9px] font-black text-[#D4AF37] mb-0.5">
                          <Pin className="w-3 h-3" /> Épinglé par le fondateur
                        </div>
                      )}
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isFounderAuthor(comm) ? (
                          <FounderNameBadge />
                        ) : (
                          <span className="text-xs font-bold text-gray-950 dark:text-white truncate">{getPublicAuthorName(comm)}</span>
                        )}
                        {isCurrentUser && (
                          <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-[#D4AF37] text-black shrink-0">Vous</span>
                        )}
                        <span className="text-[10px] text-gray-500 dark:text-gray-400 shrink-0">{formatTimeAgo(comm.createdAt)}</span>
                      </div>
                      <p className="text-[13px] text-gray-800 dark:text-gray-200 leading-snug whitespace-pre-line break-words mt-0.5">{comm.content}</p>
                      <button
                        type="button"
                        data-testid="comment-reply-btn"
                        onClick={() => { setReplyTo(comm.parentId ? (comments.find(c => c.id === comm.parentId) || comm) : comm); inputRef.current?.focus(); }}
                        className="mt-1 text-[11px] font-bold text-gray-500 dark:text-gray-400 cursor-pointer active:opacity-60"
                      >
                        Répondre
                      </button>
                    </div>
                    <div className="flex flex-col items-center shrink-0 gap-0.5 pt-0.5">
                      <button
                        type="button"
                        data-testid="comment-like-btn"
                        onClick={() => handleLikeComment(comm)}
                        aria-label="Aimer ce commentaire"
                        className="p-1 cursor-pointer active:scale-90 transition-transform"
                      >
                        <Heart className={`w-4 h-4 ${liked ? 'fill-rose-500 text-rose-500' : 'text-gray-400'}`} />
                      </button>
                      {likeN > 0 && <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 -mt-1">{likeN}</span>}
                      {(isCurrentUser || isFounderUser) && (
                        <button
                          type="button"
                          data-testid="comment-more-btn"
                          onClick={() => setMenuComment(comm)}
                          aria-label="Plus d'actions"
                          className="p-1 text-gray-400 cursor-pointer"
                        >
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              };
              return topLevel.map(comm => (
                <div key={comm.id} className="py-1.5">
                  {renderOne(comm, false)}
                  {comments.filter(c => c.parentId === comm.id).map(r => renderOne(r, true))}
                </div>
              ));
            })()
          )}
          <div ref={commentsEndRef} />
        </div>

        {replyTo && (
          <div data-testid="comment-reply-banner" className="px-3 py-1.5 bg-gray-100 dark:bg-[#1C1C1E] border-t border-gray-200 dark:border-gray-800 flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] text-gray-600 dark:text-gray-300 truncate">
              Réponse à <b>{isFounderAuthor(replyTo) ? 'le fondateur' : getPublicAuthorName(replyTo)}</b>
            </span>
            <button type="button" onClick={() => setReplyTo(null)} aria-label="Annuler la réponse" data-testid="comment-reply-cancel" className="p-1 text-gray-500 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Barre de saisie fixée en bas : se place juste au-dessus du clavier sans redimensionner ni soulever le panneau */}
        <form 
          onSubmit={handlePostComment}
          className="p-2.5 pb-[max(10px,env(safe-area-inset-bottom))] border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-[#161616] flex items-center gap-2 shrink-0 shadow-lg z-10 afrisos-composer"
        >
          <input
            ref={inputRef}
            type="text"
            disabled={!commentsSub.active || publication.commentsDisabled}
            value={currentDraft}
            onChange={(e) => {
              const val = e.target.value;
              setDraftsByPublication(prev => ({ ...prev, [currentPubId]: val }));
            }}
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
            disabled={!commentsSub.active || publication.commentsDisabled || isSubmitting || !currentDraft.trim()}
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
        {menuComment && (
          <div
            data-testid="comment-action-menu"
            className="absolute inset-0 z-20 bg-black/50 flex items-end"
            onClick={() => setMenuComment(null)}
          >
            <div className="w-full bg-white dark:bg-[#1C1C1E] rounded-t-2xl p-3 pb-[max(12px,env(safe-area-inset-bottom))] space-y-1" onClick={e => e.stopPropagation()}>
              {isFounderUser && (
                <button
                  type="button"
                  data-testid="comment-pin-btn"
                  onClick={() => { const c = menuComment; setMenuComment(null); handlePinComment(c); }}
                  className="w-full flex items-center gap-3 p-3 rounded-xl text-sm font-bold text-gray-900 dark:text-white active:bg-gray-100 dark:active:bg-white/10 cursor-pointer"
                >
                  {menuComment.pinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                  {menuComment.pinned ? 'Désépingler' : 'Épingler'}
                </button>
              )}
              {(isFounderUser || (firebaseUser && menuComment.authorId === firebaseUser.uid)) && (
                <button
                  type="button"
                  data-testid="comment-delete-btn"
                  onClick={() => { const c = menuComment; setMenuComment(null); handleDeleteComment(c.id); }}
                  className="w-full flex items-center gap-3 p-3 rounded-xl text-sm font-bold text-red-600 active:bg-red-50 dark:active:bg-red-500/10 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" /> Supprimer
                </button>
              )}
              <button
                type="button"
                onClick={() => setMenuComment(null)}
                className="w-full p-3 rounded-xl text-sm font-bold text-gray-500 cursor-pointer"
              >
                Annuler
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
