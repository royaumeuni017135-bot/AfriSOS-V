import React, { useState, useEffect, useRef } from 'react';
import { CitizenPublication, CitizenPublicationComment } from '../../types';
import { PublicationService } from '../../services/PublicationService';
import { useAuth } from '../../context/AuthContext';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { formatTimeAgo } from '../../utils/storage';
import { getPublicAuthorName } from '../../utils/publicIdentity';
import { db } from '../../config/firebase';
import { collection, onSnapshot, query, orderBy, doc } from 'firebase/firestore';
import { X, Send, MessageSquare, ShieldCheck, Heart, Play, Maximize2, Camera, Video } from 'lucide-react';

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

  // Synchronisation temps réel des commentaires depuis la sous-collection Firestore (Source Unique de Vérité)
  useEffect(() => {
    if (!isOpen || !publication) {
      setComments([]);
      setSubmitError(null);
      return;
    }

    // Initialiser avec le cache local de la publication si disponible (fallback rétrocompatible)
    const initialComments = Array.isArray(publication.comments) ? publication.comments : [];
    setComments(initialComments);

    if (!db) return;

    // Écouter exclusivement la sous-collection Firestore /publications/{pubId}/comments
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

        // Si la sous-collection contient des documents, l'utiliser comme source unique absolue
        if (fetchedComments.length > 0) {
          setComments(fetchedComments);
        } else if (snapshot.empty && initialComments.length > 0) {
          // Si la sous-collection est vide mais que des anciens commentaires existaient dans le document parent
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
          id: firebaseUser.uid, // Utiliser strictement l'UID Firebase Auth réel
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

  const isLiked = Boolean(
    publication.likedBy && Array.isArray(publication.likedBy) && (
      (firebaseUser?.uid && publication.likedBy.includes(firebaseUser.uid)) ||
      (user?.id && user.id !== 'guest_user_id' && publication.likedBy.includes(user.id))
    )
  );
  const likesCount = Array.isArray(publication.likedBy) ? publication.likedBy.length : (publication.likesCount || 0);

  return (
    <div 
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-lg bg-white dark:bg-[#121212] border-t sm:border border-gray-200 dark:border-gray-800 rounded-t-3xl sm:rounded-3xl flex flex-col max-h-[85vh] h-[80vh] shadow-2xl animate-in slide-in-from-bottom-6 duration-300 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Poignée tactile mobile (Drag handle) */}
        <div className="w-12 h-1.5 rounded-full bg-gray-300 dark:bg-gray-700 mx-auto mt-3 mb-1 shrink-0" />

        {/* En-tête de la Bottom Sheet */}
        <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-800/80 flex items-center justify-between gap-3 shrink-0 bg-white dark:bg-[#121212]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-amber-500/10 text-[#D4AF37]">
              <MessageSquare className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-gray-950 dark:text-white uppercase tracking-wider font-serif">
                Commentaires ({comments.length})
              </h3>
              <p className="text-[11px] text-gray-600 dark:text-gray-400 truncate">
                Publication de <span className="font-semibold text-gray-900 dark:text-gray-200">{publication.authorName}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-gray-500 hover:text-gray-900 dark:hover:text-white bg-gray-100 dark:bg-white/10 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
            title="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Média (Carrousel si plusieurs, Image/Vidéo si une seule) */}
        {(() => {
          const mediaList = publication.media || [];
          if (mediaList.length === 0 && !publication.mediaUrl) return null;
          
          const items = mediaList.length > 0 ? mediaList : [{ type: publication.mediaType, url: publication.mediaUrl, posterUrl: publication.posterUrl }];

          return (
            <div className="bg-black/5 dark:bg-black/40 border-b border-gray-200 dark:border-gray-800/70">
              <div className="flex gap-2 overflow-x-auto snap-x snap-mandatory no-scrollbar p-3">
                {items.map((m, idx) => {
                  const isVideo = m.type === 'VIDEO';
                  return (
                    <div 
                      key={idx} 
                      className="relative flex-shrink-0 w-64 aspect-video rounded-xl overflow-hidden bg-black snap-center border border-gray-200/50 dark:border-white/5 shadow-sm"
                      style={{ backgroundColor: '#09090b' }}
                    >
                      {isVideo ? (
                        <>
                          {m.posterUrl ? (
                            <img 
                              src={m.posterUrl} 
                              className="w-full h-full object-cover select-none" 
                              alt="Poster" 
                              draggable={false}
                              onContextMenu={(e) => e.preventDefault()}
                              style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                            />
                          ) : (
                            <video 
                              src={m.url} 
                              preload="metadata"
                              className="w-full h-full object-cover bg-black" 
                              style={{ backgroundColor: '#09090b' }}
                              muted 
                              playsInline 
                              controlsList="nodownload noremoteplayback"
                              disablePictureInPicture
                              onContextMenu={(e) => e.preventDefault()}
                              onLoadedMetadata={(e) => {
                                try { e.currentTarget.currentTime = 0.5; } catch {}
                              }}
                            />
                          )}
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ backgroundColor: 'rgba(0, 0, 0, 0.25)' }}>
                             <div className="w-10 h-10 rounded-full bg-black/60 border border-white/20 flex items-center justify-center">
                                <Play className="w-5 h-5 fill-white text-white ml-0.5" />
                             </div>
                          </div>
                        </>
                      ) : (
                        <img 
                          src={m.url} 
                          className="w-full h-full object-cover select-none" 
                          alt={`Media ${idx + 1}`} 
                          draggable={false}
                          onContextMenu={(e) => e.preventDefault()}
                          style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                        />
                      )}
                      
                      <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/60 backdrop-blur-md text-[9px] text-white font-bold uppercase tracking-wider flex items-center gap-1 border border-white/10">
                        {isVideo ? <Video className="w-2.5 h-2.5" /> : <Camera className="w-2.5 h-2.5" />}
                        <span>{idx + 1} / {items.length}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Extrait de la publication */}
        <div className="px-4 py-2.5 bg-gray-50 dark:bg-[#1A1A1A] border-b border-gray-200 dark:border-gray-800/70 text-xs text-gray-700 dark:text-gray-300 italic shrink-0 line-clamp-2 flex items-center justify-between gap-3">
          <span className="truncate">
            "{publication.caption || (publication.mediaType === 'PHOTO' ? '📷 Photo citoyenne partagée' : '🎥 Vidéo citoyenne partagée')}"
          </span>
          {onLikeToggle && (
            <button
              type="button"
              onClick={() => onLikeToggle(publication.id)}
              className={`px-2 py-1 rounded-lg text-xs font-bold flex items-center gap-1 shrink-0 transition-all ${
                isLiked 
                  ? 'bg-rose-500/20 text-rose-600 dark:text-rose-400 font-extrabold' 
                  : 'bg-white dark:bg-black/40 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-800'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current text-rose-500' : ''}`} />
              <span>{likesCount}</span>
            </button>
          )}
        </div>

        {/* Liste scrollable des commentaires en direct */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50/50 dark:bg-[#121212]">
          {comments.length === 0 ? (
            <div className="py-14 text-center space-y-2.5 px-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-[#D4AF37] flex items-center justify-center mx-auto text-xl">
                💬
              </div>
              <p className="text-sm font-bold text-gray-900 dark:text-white">
                Aucun commentaire pour le moment
              </p>
              <p className="text-xs text-gray-600 dark:text-gray-400 max-w-xs mx-auto leading-relaxed">
                Soyez le premier citoyen à réagir, poser une question ou apporter une précision sur le terrain !
              </p>
            </div>
          ) : (
            comments.map((comm) => {
              const isCurrentUser = Boolean(firebaseUser && comm.authorId === firebaseUser.uid);
              return (
                <div 
                  key={comm.id}
                  className={`p-3.5 rounded-2xl border transition-all ${
                    isCurrentUser 
                      ? 'bg-amber-500/10 dark:bg-[#D4AF37]/10 border-[#D4AF37]/40 shadow-xs' 
                      : 'bg-white dark:bg-[#1C1C1E] border-gray-200 dark:border-gray-800/90 shadow-xs'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2 min-w-0">
                      {comm.authorAvatar ? (
                        <img
                          src={comm.authorAvatar}
                          alt={getPublicAuthorName(comm)}
                          draggable={false}
                          onContextMenu={(e) => e.preventDefault()}
                          style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                          className="w-6 h-6 rounded-full object-cover border border-[#D4AF37]/60 shrink-0 select-none"
                        />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] text-[10px] font-black flex items-center justify-center shrink-0">
                          {getPublicAuthorName(comm).charAt(0).toUpperCase()}
                        </div>
                      )}
                      <span className="text-xs font-bold text-gray-950 dark:text-white truncate">
                        {getPublicAuthorName(comm)}
                      </span>
                      {isCurrentUser && (
                        <span className="text-[9px] font-black px-1.5 py-0.5 rounded-md bg-[#D4AF37] text-black shrink-0">
                          Vous
                        </span>
                      )}
                      {comm.authorLevel && (
                        <span className="hidden sm:inline-flex text-[9px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300 truncate">
                          {comm.authorLevel}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] font-medium text-gray-500 dark:text-gray-400 shrink-0">
                      {formatTimeAgo(comm.createdAt)}
                    </span>
                  </div>

                  <p className="text-xs text-gray-900 dark:text-gray-100 leading-relaxed pl-8 whitespace-pre-line font-medium">
                    {comm.content}
                  </p>
                </div>
              );
            })
          )}
          <div ref={commentsEndRef} />
        </div>

        {/* Barre de saisie sticky en bas de la Bottom Sheet */}
        <form 
          onSubmit={handlePostComment}
          className="p-3 border-t border-gray-200 dark:border-gray-800 bg-white dark:bg-[#161616] flex items-center gap-2 shrink-0 shadow-lg"
        >
          <input
            ref={inputRef}
            type="text"
            disabled={!commentsSub.active}
            value={newCommentText}
            onChange={(e) => setNewCommentText(e.target.value)}
            placeholder={commentsSub.active ? "Ajouter une observation citoyenne..." : "Commentaires désactivés par le Fondateur."}
            maxLength={300}
            className="flex-1 p-3 rounded-2xl bg-gray-100 dark:bg-black/60 border border-gray-300 dark:border-gray-700 text-xs text-gray-950 dark:text-white placeholder-gray-500 dark:placeholder-gray-400 focus:border-[#D4AF37] focus:ring-1 focus:ring-[#D4AF37] outline-none min-h-[46px] font-medium disabled:opacity-50 disabled:cursor-not-allowed"
          />
          <button
            type="submit"
            disabled={!commentsSub.active || isSubmitting || !newCommentText.trim()}
            className="py-3 px-4 rounded-2xl bg-[#D4AF37] hover:bg-[#b5952f] text-black font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md disabled:opacity-40 disabled:pointer-events-none active:scale-95 transition-all min-h-[46px] min-w-[46px]"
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
