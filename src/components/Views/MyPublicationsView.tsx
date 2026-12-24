import React, { useState, useMemo, useEffect } from 'react';
import { useUnifiedFeed, VigilanceFeedItem } from '../../hooks/useUnifiedFeed';
import { Incident, Alert, CitizenPublication, CityPreset, SentinelleUser, CitizenPublicationLocation } from '../../types';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { PageHeader } from '../Navigation/PageHeader';
import { FeedCard } from '../shared/FeedCard';
import { DatePickerCalendar, formatDateToKey, formatKeyToHuman } from '../shared/DatePickerCalendar';
import { User, Bookmark, RefreshCw, Trash2, AlertCircle, Clock } from 'lucide-react';
import { groupFeedItemsByDate, FeedItemGroup } from './PublicationsView';
import { MediaJobQueue, MediaJob } from '../../services/MediaJobQueue';
import { PublicationService } from '../../services/PublicationService';
import { getSafePublicAvatar } from '../../utils/publicIdentity';
import { isIncidentExpired, isPublicationExpired } from '../../services/IncidentExpirationService';

interface MyPublicationsViewProps {
  user: SentinelleUser;
  firebaseUser?: any;
  selectedCity: CityPreset;
  incidents: Incident[];
  alerts: Alert[];
  publications: CitizenPublication[];
  onBack: () => void;
  onOpenMap?: (location: CitizenPublicationLocation, publicationId?: string) => void;
  onShare?: (pub: CitizenPublication) => void;
  onDelete?: (pubId: string) => void | Promise<void>;
  onEdit?: (pub: CitizenPublication) => void;
}

export const MyPublicationsView: React.FC<MyPublicationsViewProps> = ({
  user,
  firebaseUser,
  selectedCity,
  incidents,
  alerts,
  publications,
  onBack,
  onOpenMap,
  onShare,
  onDelete,
  onEdit
}) => {
  const currentUid = firebaseUser?.uid || user.id;
  const { feedItems } = useUnifiedFeed(alerts, incidents, publications, selectedCity, currentUid, { includeExpired: true });
  const [calendarSelectedDate, setCalendarSelectedDate] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'DONE' | 'EXPIRED'>('ALL');
  const [queuedJobs, setQueuedJobs] = useState<MediaJob[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const handleDeletePublication = async (pubId: string) => {
    if (onDelete) {
      await Promise.resolve(onDelete(pubId));
      return;
    }
    const res = await PublicationService.deletePublication(pubId, user.id, user.email);
    if (res.success) {
      showToast('Publication supprimée');
    } else {
      showToast(res.error || 'Suppression refusée');
    }
  };

  useEffect(() => {
    return MediaJobQueue.subscribe((jobs) => {
      setQueuedJobs(jobs.filter(j => j.state !== 'publié'));
    });
  }, []);

  // Filtrer uniquement les publications et incidents de l'utilisateur connecté
  const myItems = useMemo(() => {
    return feedItems.filter(i => {
      const authorId = i.publicationData?.authorId || i.incidentData?.authorId;
      return Boolean(authorId && (authorId === currentUid || authorId === user.id || (firebaseUser?.uid && authorId === firebaseUser.uid)));
    });
  }, [feedItems, currentUid, user.id, firebaseUser?.uid]);

  // Répartition des dates pour le calendrier
  const myPublicationsDates = useMemo<Record<string, number>>(() => {
    const countsMap: Record<string, number> = {};
    myItems.forEach(i => {
      const d = new Date(i.timestamp);
      if (!isNaN(d.getTime())) {
        const key = formatDateToKey(d);
        countsMap[key] = (countsMap[key] || 0) + 1;
      }
    });
    return countsMap;
  }, [myItems]);

  // Statut d'un élément : terminé (résolu), expiré, ou en cours
  const statusOf = (i: VigilanceFeedItem): 'ACTIVE' | 'DONE' | 'EXPIRED' => {
    const inc: any = i.incidentData;
    const pub: any = i.publicationData;
    const x: any = inc || pub || {};
    if (x.currentStatus === 'termine' || x.status === 'RESOLVED' || x.confidenceStatus === 'resolu' || i.status === 'RESOLVED') return 'DONE';
    if (inc && isIncidentExpired(inc)) return 'EXPIRED';
    if (pub && isPublicationExpired(pub, incidents)) return 'EXPIRED';
    return 'ACTIVE';
  };

  const statusCounts = useMemo(() => {
    const c = { ALL: myItems.length, ACTIVE: 0, DONE: 0, EXPIRED: 0 };
    myItems.forEach(i => { c[statusOf(i)]++; });
    return c;
  }, [myItems, incidents]);

  const filteredItems = useMemo(() => {
    return myItems.filter(i => {
      if (statusFilter !== 'ALL' && statusOf(i) !== statusFilter) return false;
      if (!calendarSelectedDate) return true;
      const d = new Date(i.timestamp);
      if (isNaN(d.getTime())) return false;
      return formatDateToKey(d) === calendarSelectedDate;
    });
  }, [myItems, calendarSelectedDate, statusFilter, incidents]);

  const groupedGroups = useMemo(() => {
    return groupFeedItemsByDate(filteredItems);
  }, [filteredItems]);

  const savedIds = useMemo(() => {
    try {
      const raw = localStorage.getItem('afrisos_favorites_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }, []);

  // Les barres de date se collent exactement sous l'en-tête de page (hauteur réelle, zone sûre incluse)
  const [dateBarTop, setDateBarTop] = useState<number>(56);
  useEffect(() => {
    const root = document.getElementById('my-publications-view-root');
    const header = root?.querySelector('header, [class*="afrisos-safe-header"]') as HTMLElement | null;
    if (!header) return;
    const measure = () => {
      const topOffset = parseFloat(getComputedStyle(header).top) || 0;
      setDateBarTop(Math.max(0, Math.round(header.offsetHeight + topOffset)));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(header);
    return () => ro.disconnect();
  }, []);

  return (
    <div className="w-full pb-28 space-y-4 animate-in fade-in duration-150" id="my-publications-view-root">
      {/* 1. Header dédié unifié */}
      <PageHeader
        icon={Bookmark}
        title="Mes Publications & Signalements"
        subtitle={`Historique personnel de vos contributions terrain (${myItems.length})`}
        onBack={onBack}
      />

      {/* 2. File d'attente des envois en arrière-plan */}
      {queuedJobs.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-black uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#D4AF37]" /> Envois en cours ({queuedJobs.length})
            </span>
          </div>

          <div className="space-y-2">
            {queuedJobs.map(job => {
              const isFailed = job.state === 'échec';
              const isCompressing = job.state === 'compression';
              const isUploading = job.state === 'envoi';
              const title = job.payload.title || job.payload.caption || 'Publication vidéo';

              return (
                <div
                  key={job.id}
                  className={`p-3.5 rounded-2xl border transition-all ${
                    isFailed
                      ? 'bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300'
                      : 'bg-white dark:bg-[#121214] border-[#D4AF37]/30 text-gray-900 dark:text-white shadow-sm'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {isFailed ? (
                        <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                      ) : (
                        <RefreshCw className="w-4 h-4 text-[#D4AF37] animate-spin shrink-0" />
                      )}
                      <h4 className="text-xs font-bold truncate">
                        {title}
                      </h4>
                    </div>
                    <span className={`text-[11px] font-black font-mono shrink-0 ${isFailed ? 'text-red-400' : 'text-[#D4AF37]'}`}>
                      {isFailed ? 'ÉCHEC' : `${job.progress}%`}
                    </span>
                  </div>

                  {/* Barre de progression */}
                  {!isFailed && (
                    <div className="w-full h-1.5 bg-gray-200 dark:bg-gray-800 rounded-full overflow-hidden mb-2">
                      <div
                        className="h-full bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] transition-all duration-300"
                        style={{ width: `${Math.max(5, job.progress)}%` }}
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-gray-500 dark:text-gray-400">
                      {isFailed 
                        ? (job.errorMessage || 'Traitement impossible')
                        : isCompressing 
                          ? 'Optimisation vidéo...' 
                          : isUploading 
                            ? 'Envoi vers le réseau...' 
                            : 'En attente...'}
                    </span>

                    {isFailed && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => MediaJobQueue.retry(job.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#D4AF37] text-black text-[10px] font-bold flex items-center gap-1 active:scale-95 transition-all"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Réessayer
                        </button>
                        <button
                          type="button"
                          onClick={() => MediaJobQueue.remove(job.id)}
                          className="px-2.5 py-1 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-300 border border-red-200 dark:border-red-800/50 text-[10px] font-bold flex items-center gap-1 active:scale-95 transition-all"
                        >
                          <Trash2 className="w-3 h-3" />
                          Supprimer
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Filtres de statut : Toutes · En cours · Terminées · Expirées */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-[11px] font-bold select-none" id="my-publications-status-filter">
        {([
          ['ALL', 'Toutes'],
          ['ACTIVE', 'En cours'],
          ['DONE', 'Terminées'],
          ['EXPIRED', 'Expirées']
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setStatusFilter(key)}
            className={`px-3 py-2 rounded-full whitespace-nowrap border min-h-[40px] cursor-pointer transition-all ${
              statusFilter === key
                ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                : 'bg-white dark:bg-[#0A0A0A] text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-800'
            }`}
          >
            {label} ({statusCounts[key]})
          </button>
        ))}
      </div>

      {/* Calendrier de filtrage personnel */}
      <DatePickerCalendar
        selectedDate={calendarSelectedDate}
        onSelectDate={setCalendarSelectedDate}
        highlightedDates={myPublicationsDates}
        title="Calendrier de mes contributions"
        collapsible={true}
        defaultExpanded={false}
        subtitle={
          calendarSelectedDate
            ? `Filtre actif : ${formatKeyToHuman(calendarSelectedDate)}`
            : "Sélectionnez un jour pour consulter vos archives"
        }
      />

      {filteredItems.length === 0 ? (
        <div className="p-8 text-center rounded-3xl bg-white dark:bg-[#0A0A0A] border border-gray-200 dark:border-gray-800/80 space-y-3">
          <span className="text-3xl block">📂</span>
          <h3 className="text-sm font-bold text-gray-900 dark:text-white">
            {calendarSelectedDate
              ? `Aucune publication le ${formatKeyToHuman(calendarSelectedDate)}`
              : statusFilter !== 'ALL' && myItems.length > 0
                ? 'Rien dans cette catégorie.'
                : 'Vous n\'avez encore partagé aucune publication.'}
          </h3>
          <p className="text-xs text-gray-600 dark:text-gray-400 max-w-sm mx-auto leading-relaxed">
            {calendarSelectedDate
              ? 'Aucune de vos publications n\'a été enregistrée à cette date dans les archives.'
              : 'Prenez une photo ou vidéo sur le terrain via le bouton central pour alerter et informer votre communauté.'}
          </p>
          {calendarSelectedDate && (
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setCalendarSelectedDate(null)}
                className="px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-[#C29F30] text-black font-black text-xs transition-all active:scale-95 cursor-pointer min-h-[40px]"
              >
                Voir toutes mes publications
              </button>
            </div>
          )}
        </div>
      ) : (
        groupedGroups.map((group: FeedItemGroup) => (
          <section key={group.id} className="space-y-3">
            <div style={{ top: dateBarTop }} className="sticky z-30 py-1 px-3 rounded-xl bg-gray-200 dark:bg-[#18181b] border border-gray-300 dark:border-gray-800 flex items-center justify-between text-xs font-bold text-gray-700 dark:text-gray-300">
              <span>📅 {group.label}</span>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-black/10 dark:bg-white/10">
                {group.items.length} contribution{group.items.length > 1 ? 's' : ''}
              </span>
            </div>

            <div className="space-y-3">
              {group.items.map((item) => {
                const fallbackLat = item.incidentData?.location?.lat || (item.incidentData?.location as any)?.latitude || selectedCity.lat;
                const fallbackLng = item.incidentData?.location?.lng || (item.incidentData?.location as any)?.longitude || selectedCity.lng;

                const pub: CitizenPublication = item.publicationData || {
                  id: item.id,
                  caption: item.content,
                  title: item.incidentData?.title,
                  details: item.incidentData?.details,
                  mediaType: item.mediaType || 'PHOTO',
                  mediaUrl: item.mediaUrl || '',
                  location: { lat: fallbackLat, lng: fallbackLng, latitude: fallbackLat, longitude: fallbackLng, addressName: item.locationName, city: selectedCity.name, district: selectedCity.name },
                  status: item.status === 'RESOLVED' ? 'HIDDEN' : 'PUBLISHED',
                  authorId: currentUid,
                  authorName: user.name,
                  authorAvatar: getSafePublicAvatar(user, user.publicAvatar),
                  authorLevel: user.level,
                  createdAt: item.timestamp,
                  visibility: 'PUBLIC',
                  reportCount: 0,
                  likesCount: item.likesCount || 0,
                  likedBy: item.likedBy || [],
                  dislikesCount: item.dislikesCount || 0,
                  dislikedBy: item.dislikedBy || [],
                  confirmationsCount: item.likesCount || 0,
                  contestationsCount: item.dislikesCount || 0,
                  confirmerIds: item.likedBy || [],
                  contesterIds: item.dislikedBy || [],
                  isDerivedFromIncident: item.itemType === 'INCIDENT',
                  incidentId: item.incidentData?.id,
                  commentsCount: item.commentsCount || 0,
                  comments: item.comments || []
                } as CitizenPublication;

                return (
                  <FeedCard
                    key={item.id}
                    publication={pub}
                    currentUser={user}
                    firebaseUser={firebaseUser}
                    isSaved={savedIds.includes(pub.id)}
                    onOpenComments={() => {}}
                    onShare={() => onShare && onShare(pub)}
                    onToggleSave={() => {}}
                    onOpenMap={onOpenMap}
                    onDelete={handleDeletePublication}
                    onEdit={onEdit}
                  />
                );
              })}
            </div>
          </section>
        ))
      )}

      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-2xl bg-gray-900 dark:bg-white text-white dark:text-black text-xs font-bold shadow-xl"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};
