import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  ArrowLeft, 
  Calendar, 
  Megaphone, 
  Bot, 
  CheckCircle2, 
  Share2, 
  ExternalLink, 
  AlertOctagon, 
  Clock, 
  Play, 
  ChevronRight,
  ShieldCheck
} from 'lucide-react';
import { PageHeader } from '../Navigation/PageHeader';
import { FounderAnnouncementService } from '../../services/FounderAnnouncementService';
import { FounderAnnouncement } from '../../types';
import { formatTimeAgo } from '../../utils/storage';
import { FounderNameBadge } from '../shared/FounderNameBadge';

interface AnnouncementDetailViewProps {
  announcementId: string;
  onBack: () => void;
  onNavigateRoute?: (route: string) => void;
}

export const AnnouncementDetailView: React.FC<AnnouncementDetailViewProps> = ({
  announcementId,
  onBack,
  onNavigateRoute
}) => {
  const [announcement, setAnnouncement] = useState<FounderAnnouncement | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    let isMounted = true;
    setIsLoading(true);

    FounderAnnouncementService.getAnnouncementById(announcementId).then((data) => {
      if (isMounted) {
        setAnnouncement(data);
        setIsLoading(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [announcementId]);

  const handleShare = () => {
    const url = `${window.location.origin}/?route=announcement&id=${announcementId}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    }
  };

  const getBadgeTypeInfo = (type: string, isPriority: boolean) => {
    if (isPriority) {
      return {
        label: '🚨 ANNONCE PRIORITAIRE DU FONDATEUR',
        bg: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30'
      };
    }
    switch (type) {
      case 'NOUVEAUTE':
        return {
          label: '✨ NOUVEAUTÉ DISPONIBLE',
          bg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
        };
      case 'MISE_A_JOUR_A_VENIR':
        return {
          label: '🚀 MISE À JOUR À VENIR',
          bg: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 border-cyan-500/30'
        };
      default:
        return {
          label: '📢 MESSAGE DU FONDATEUR',
          bg: 'bg-[var(--gold)]/15 text-[#8A6A12] dark:text-[var(--gold)] border-[var(--gold)]/30'
        };
    }
  };

  if (isLoading) {
    return (
      <div className="w-full pb-24 space-y-4 animate-fadeIn">
        <PageHeader icon={Megaphone} title="Annonce du Fondateur" subtitle="Message officiel du Fondateur" onBack={onBack} />
        <div className="p-8 text-center text-xs font-mono text-gray-400 space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--gold)] border-t-transparent animate-spin mx-auto" />
          <p>Chargement de la directive souveraine...</p>
        </div>
      </div>
    );
  }

  if (!announcement) {
    return (
      <div className="w-full pb-24 space-y-4 animate-fadeIn">
        <PageHeader icon={Megaphone} title="Annonce Introuvable" subtitle="Cette annonce n'est plus disponible" onBack={onBack} />
        <div className="p-8 rounded-3xl bg-[var(--afrisos-surface)] border border-gray-800 text-center space-y-4 max-w-lg mx-auto">
          <AlertOctagon className="w-12 h-12 text-amber-500 mx-auto" />
          <div>
            <h3 className="text-base font-black font-mono text-[#171513] dark:text-white uppercase">
              Annonce Introuvable ou Archivée
            </h3>
            <p className="text-xs text-[#57524D] dark:text-gray-400 mt-1">
              Cette annonce du Fondateur n'est plus disponible ou a été déplacée.
            </p>
          </div>
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-2xl bg-[var(--gold)] text-black text-xs font-mono font-bold uppercase tracking-wider cursor-pointer shadow-md"
          >
            Retourner à l'Accueil
          </button>
        </div>
      </div>
    );
  }

  const badgeInfo = getBadgeTypeInfo(announcement.type, announcement.priority);
  const isVideo = announcement.mediaUrl?.includes('/videos/') || announcement.mediaUrl?.endsWith('.mp4') || announcement.mediaUrl?.endsWith('.webm');

  return (
    <div className="w-full pb-24 space-y-5 animate-fadeIn text-[#171513] dark:text-white select-none max-w-3xl mx-auto">
      {/* EN-TÊTE DE PAGE AVEC RETOUR */}
      <PageHeader 
        icon={Megaphone}
        title="Annonce Officielle" 
        subtitle={`Promulguée le ${new Date(announcement.startAt || announcement.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`}
        onBack={onBack} 
      />

      {/* CARTE PRINCIPALE */}
      <div className="p-5 sm:p-7 rounded-3xl bg-[var(--afrisos-surface)] border border-gray-800/80 shadow-md space-y-5">
        
        {/* MEDIA SI PRÉSENT */}
        {announcement.mediaUrl && (
          <div className="w-full rounded-2xl overflow-hidden border border-gray-800 bg-black/40 relative" style={{ backgroundColor: '#09090b' }}>
            {isVideo ? (
              <video 
                src={announcement.mediaUrl} 
                controls 
                playsInline 
                controlsList="nodownload noremoteplayback"
                disablePictureInPicture
                onContextMenu={(e) => e.preventDefault()}
                className="w-full max-h-[360px] object-cover" 
              />
            ) : (
              <img 
                src={announcement.mediaUrl} 
                alt={announcement.title} 
                draggable={false}
                onContextMenu={(e) => e.preventDefault()}
                style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                className="w-full max-h-[360px] object-cover select-none" 
              />
            )}
          </div>
        )}

        {/* EN-TÊTE : BADGES ET DATES */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <FounderNameBadge />
            <span className={`px-3 py-1 rounded-full text-[10px] font-mono font-black uppercase tracking-wider border ${badgeInfo.bg}`}>
              {badgeInfo.label}
            </span>
            {announcement.versionTag && (
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20">
                {announcement.versionTag}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-[10px] font-mono text-[#57524D] dark:text-gray-400">
            <Clock className="w-3 h-3 text-[var(--gold)]" />
            <span>{formatTimeAgo(announcement.startAt || announcement.createdAt)}</span>
          </div>
        </div>

        {/* TITRE ET RÉSUMÉ */}
        <div className="space-y-2">
          <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white leading-tight">
            {announcement.title}
          </h1>
          <p className="text-xs sm:text-sm font-medium text-[var(--gold)] leading-relaxed italic">
            "{announcement.summary}"
          </p>
        </div>

        {/* CORPS DE L'ANNONCE */}
        <div className="text-xs sm:text-sm text-[#57524D] dark:text-gray-300 leading-relaxed font-sans whitespace-pre-line pt-2 border-t border-gray-200 dark:border-gray-800">
          {announcement.body}
        </div>

        {/* PROGRAMME / FONCTIONNALITÉS ANNONCÉES */}
        {announcement.features && announcement.features.length > 0 && (
          <div className="p-4 rounded-2xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 space-y-3 pt-3">
            <h3 className="text-xs font-mono font-black uppercase tracking-wider text-[#171513] dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--gold)]" />
              <span>AU PROGRAMME DE CETTE MISE À JOUR :</span>
            </h3>

            <div className="space-y-2.5">
              {announcement.features.map((feat, idx) => (
                <div key={idx} className="flex items-start gap-2.5 text-xs">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <span className="font-bold text-[#171513] dark:text-white">{feat.title}</span>
                    <p className="text-[11px] text-[#57524D] dark:text-gray-400 leading-normal">{feat.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* DATE PRÉVUE SI EN COURS */}
        {announcement.plannedDate && (
          <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-600 dark:text-cyan-400 text-xs font-mono font-bold flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <Calendar className="w-4 h-4" /> Date prévue de déploiement :
            </span>
            <span className="text-sm">{announcement.plannedDate}</span>
          </div>
        )}

        {/* PIED DE CARTE ET BOUTONS D'ACTION */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-gray-200 dark:border-gray-800">
          <button
            type="button"
            onClick={handleShare}
            className="px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-700 text-xs font-mono font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 flex items-center justify-center gap-2 cursor-pointer transition-all"
          >
            <Share2 className="w-4 h-4 text-[var(--gold)]" />
            <span>{copiedLink ? '✓ Lien copié !' : 'Partager l\'annonce'}</span>
          </button>

          {announcement.ctaLabel && (
            <button
              type="button"
              onClick={() => {
                if (announcement.ctaRoute && onNavigateRoute) {
                  onNavigateRoute(announcement.ctaRoute);
                } else {
                  onBack();
                }
              }}
              className="px-5 py-2.5 rounded-xl bg-[var(--gold)] text-black font-mono text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 hover:brightness-110 cursor-pointer shadow-md"
            >
              <span>{announcement.ctaLabel}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

      </div>
    </div>
  );
};
