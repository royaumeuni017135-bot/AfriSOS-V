import React, { useState, useEffect } from 'react';
import { ShieldCheck, User, Award, Activity, MapPin, CheckCircle2, Calendar, X, Zap } from 'lucide-react';
import { getPublicAuthorName, isSentinelOrFounder } from '../utils/publicIdentity';
import { PublicBadgeService, PublicBadge } from '../services/PublicBadgeService';

export interface PublicProfileAuthor {
  authorId?: string;
  authorName?: string;
  authorPseudo?: string;
  publicPseudo?: string;
  authorAvatar?: string;
  authorLevel?: string;
  role?: string;
  userEmail?: string;
  authorEmail?: string;
  isOfficialNeighborhoodSentinelle?: boolean;
  city?: string;
  district?: string;
  createdAt?: string;
  totalReports?: number;
  trustScore?: number;
}

interface PublicProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  author: PublicProfileAuthor | null;
}

export const PublicProfileModal: React.FC<PublicProfileModalProps> = ({ isOpen, onClose, author }) => {
  const [badge, setBadge] = useState<PublicBadge | null>(null);

  useEffect(() => {
    if (!author?.authorId) return;
    const unsub = PublicBadgeService.subscribeBadge(author.authorId, (b) => {
      setBadge(b);
    });
    return () => unsub();
  }, [author?.authorId]);

  if (!isOpen || !author) return null;


  const isSentinel = isSentinelOrFounder(author);
  const displayName = getPublicAuthorName(author);
  const initial = displayName.charAt(0).toUpperCase();

  const totalReports = author.totalReports ?? 1;
  const trustScore = author.trustScore ?? (isSentinel ? 92 : 85);
  const generalZone = author.district 
    ? `${author.city || 'Abidjan'} - ${author.district}` 
    : (author.city || 'Secteur urbain AfriSOS');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0D0D0D] border border-gray-200 dark:border-gray-800 p-5 shadow-2xl relative space-y-4 animate-in zoom-in-95 duration-200 text-gray-950 dark:text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:text-black dark:hover:text-white transition-all"
          title="Fermer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Profile Header */}
        <div className="flex flex-col items-center text-center space-y-2 pt-2">
          {author.authorAvatar ? (
            <img 
              src={author.authorAvatar} 
              alt={displayName} 
              className={`w-16 h-16 rounded-full object-cover border-2 shadow-md ${
                isSentinel ? 'border-[#D4AF37]' : 'border-gray-300 dark:border-gray-700'
              }`}
            />
          ) : (
            <div className={`w-16 h-16 rounded-full border-2 flex items-center justify-center text-xl font-bold font-mono shadow-md ${
              isSentinel ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#D4AF37]' : 'bg-gray-100 dark:bg-gray-800 border-gray-300 dark:border-gray-700 text-gray-700 dark:text-gray-300'
            }`}>
              {initial}
            </div>
          )}

          <div>
            <div className="flex items-center justify-center gap-1.5">
              <h3 className="text-base font-black font-serif text-gray-950 dark:text-white">
                {displayName}
              </h3>
              {isSentinel && (
                <span title="Sentinelle Officielle">
                  <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
                </span>
              )}
            </div>

            <span className={`inline-block text-[10px] font-mono font-bold px-2 py-0.5 rounded-full mt-1 border ${
              isSentinel 
                ? 'bg-[#D4AF37]/20 text-[#A98720] dark:text-[#D4AF37] border-[#D4AF37]/50' 
                : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-700'
            }`}>
              {isSentinel ? (author.authorLevel || '🛡️ Sentinelle Officielle') : (author.authorLevel || '🌱 Citoyen Vigilant')}
            </span>

            {badge && badge.verified && (
              <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 text-xs font-black shadow-xs">
                <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>🏢 {badge.companyName ? `Compte Pro : ${badge.companyName}` : 'Compte Pro Vérifié'}</span>
              </div>
            )}
          </div>
        </div>


        {/* Anonymity Banner Notice */}
        {!isSentinel && (
          <div className="p-2.5 rounded-2xl bg-amber-500/10 dark:bg-amber-500/5 border border-amber-500/20 text-center text-[10px] text-amber-800 dark:text-amber-300 font-medium">
            🔒 <strong>Protection de la vie privée :</strong> Identité masquée sous un pseudonyme permanent.
          </div>
        )}

        {/* Key Metrics Grid */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-3 rounded-2xl bg-gray-50 dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800 space-y-1">
            <span className="text-[10px] text-gray-500 dark:text-gray-400 font-mono uppercase block flex items-center gap-1">
              <Activity className="w-3 h-3 text-[#D4AF37]" />
              <span>Signalements</span>
            </span>
            <span className="text-sm font-black font-mono text-gray-950 dark:text-white block">
              {totalReports}
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-gray-50 dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800 space-y-1">
            <span className="text-[10px] text-gray-500 dark:text-gray-400 font-mono uppercase block flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
              <span>Fiabilité</span>
            </span>
            <span className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400 block">
              {trustScore} %
            </span>
          </div>
        </div>

        {/* General Metadata */}
        <div className="p-3 rounded-2xl bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-800/80 space-y-2 text-xs text-gray-600 dark:text-gray-400">
          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            <span className="truncate">Secteur d'action : <strong className="text-gray-900 dark:text-gray-200">{generalZone}</strong></span>
          </div>

          <div className="flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span>Membre actif de la communauté de sécurité civique AfriSOS</span>
          </div>
        </div>

        {/* Footer info */}
        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-2xl bg-[#D4AF37] hover:bg-[#F5D061] text-black font-black text-xs transition-all active:scale-98"
        >
          Fermer le profil
        </button>
      </div>
    </div>
  );
};
