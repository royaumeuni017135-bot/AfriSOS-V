import React, { useState } from 'react';
import { X, Share2, Check, Copy, ShieldCheck, MapPin, Clock, AlertTriangle } from 'lucide-react';
import { Incident } from '../types';
import { formatTimeAgo } from '../utils/storage';
import { getPublicAuthorName } from '../utils/publicIdentity';

interface ShareIncidentModalProps {
  incident: Incident | null;
  onClose: () => void;
}

export const ShareIncidentModal: React.FC<ShareIncidentModalProps> = ({ incident, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!incident) return null;

  const confidenceBadge = {
    confirme: { text: '🟢 Confirmé par la communauté', bg: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40' },
    en_verification: { text: '🟡 En cours de vérification', bg: 'bg-amber-500/20 text-amber-400 border-amber-500/40' },
    peu_fiable: { text: '🔴 Signalement contesté', bg: 'bg-red-500/20 text-red-400 border-red-500/40' }
  }[incident.confidenceStatus];

  const appOrigin = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_APP_ORIGIN)
    ? String(import.meta.env.VITE_APP_ORIGIN).split(',')[0].trim().replace(/\/+$/, '')
    : 'https://afrisos.online';

  const shareText = `🚨 AFRISOS - ALERTE SÉCURITÉ 🚨\n\n📌 Type: ${incident.title}\n📍 Lieu: ${incident.location.addressName} (${incident.location.city})\n🕒 Signalé: ${formatTimeAgo(incident.createdAt)}\n🛡️ Statut: ${incident.confidenceStatus === 'confirme' ? '🟢 Confirmé' : '🟡 En cours'}\n\n👉 Suivre en direct sur AfriSOS: ${appOrigin}/incident/${incident.id}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(shareText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleNativeShare = () => {
    if (navigator.share) {
      navigator.share({
        title: `AfriSOS: ${incident.title}`,
        text: shareText,
        url: appOrigin
      }).catch(() => {});
    } else {
      handleCopy();
    }
  };

  return (
    <div data-desktop-overlay="true" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 light:bg-black/45 backdrop-blur-md p-0 sm:p-4 animate-in fade-in duration-200">
      <div 
        className="w-full max-w-sm bg-[#0A0A0A] light:bg-[#FFFDF8] text-[#171513] dark:text-white border border-[#D4AF37]/40 light:border-[#E5E0D5] rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-2xl relative overflow-hidden animate-bottom-sheet afrisos-desktop-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Gold Bar */}
        <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#D4AF37]" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 light:border-[#E5E0D5] pb-3 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#D4AF37] light:text-[#A98720] flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <span className="font-black text-xs sm:text-sm tracking-wider uppercase text-[#D4AF37] light:text-[#A98720] font-serif">
              Fiche de Partage AfriSOS
            </span>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/5 light:bg-[#F7F4EC] text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513] border border-white/10 light:border-[#E5E0D5] flex items-center justify-center active:scale-95 transition-all cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Elegant Share Card Visual */}
        <div className="p-4 rounded-2xl bg-[#141414] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] shadow-inner mb-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black tracking-widest text-[#D4AF37] light:text-[#A98720] uppercase font-serif">
              AFRISOS SÉCURITÉ
            </span>
            <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${confidenceBadge.bg}`}>
              {confidenceBadge.text}
            </span>
          </div>

          <h3 className="font-serif font-black text-base text-[#171513] dark:text-white leading-snug">
            {incident.title}
          </h3>

          <div className="space-y-1.5 text-xs text-gray-300 light:text-[#57524D]">
            <div className="flex items-start gap-2">
              <MapPin className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] mt-0.5 shrink-0" />
              <span className="font-medium text-gray-200 light:text-[#171513]">{incident.location.addressName}, {incident.location.city}</span>
            </div>
            <div className="flex items-center gap-2 text-gray-400 light:text-[#57524D]">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Signalé {formatTimeAgo(incident.createdAt)} par {getPublicAuthorName(incident)}</span>
            </div>
          </div>

          <p className="text-xs text-gray-300 light:text-[#57524D] line-clamp-2 italic bg-black/40 light:bg-white/80 p-2.5 rounded-xl border border-white/5 light:border-[#E5E0D5]">
            "{incident.description}"
          </p>

          <div className="pt-2 border-t border-white/10 light:border-[#E5E0D5] flex items-center justify-between text-xs font-bold text-[#D4AF37] light:text-[#A98720]">
            <span>www.afrisos.online</span>
            <span className="underline">Voir sur AfriSOS →</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2.5">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[44px] flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition-all shadow-md active:scale-[0.98] cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>Partager sur WhatsApp</span>
          </a>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={handleNativeShare}
              className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#141414] light:bg-[#F7F4EC] hover:bg-[#1A1A1A] light:hover:bg-[#EFECE3] text-gray-200 light:text-[#171513] font-bold text-xs border border-white/10 light:border-[#E5E0D5] active:scale-[0.98] transition-all cursor-pointer"
            >
              <Share2 className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
              <span>Autre App</span>
            </button>

            <button
              onClick={handleCopy}
              className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#141414] light:bg-[#F7F4EC] hover:bg-[#1A1A1A] light:hover:bg-[#EFECE3] text-gray-200 light:text-[#171513] font-bold text-xs border border-white/10 light:border-[#E5E0D5] active:scale-[0.98] transition-all cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-gray-400 light:text-[#57524D]" />}
              <span>{copied ? 'Copié !' : 'Copier texte'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
