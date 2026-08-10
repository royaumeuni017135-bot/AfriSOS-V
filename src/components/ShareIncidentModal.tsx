import React, { useState } from 'react';
import { X, Share2, Check, Copy, ShieldCheck, MapPin, Clock, AlertTriangle } from 'lucide-react';
import { Incident } from '../types';
import { formatTimeAgo } from '../utils/storage';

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

  const shareText = `🚨 AFRISOS - ALERTE SÉCURITÉ 🚨\n\n📌 Type: ${incident.title}\n📍 Lieu: ${incident.location.addressName} (${incident.location.city})\n🕒 Signalé: ${formatTimeAgo(incident.createdAt)}\n🛡️ Statut: ${incident.confidenceStatus === 'confirme' ? '🟢 Confirmé' : '🟡 En cours'}\n\n👉 Suivre en direct sur AfriSOS: https://afrisos.app/incident/${incident.id}`;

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
        url: 'https://afrisos.app'
      }).catch(() => {});
    } else {
      handleCopy();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in">
      <div 
        className="w-full max-w-sm bg-[#121212] text-white border border-[#D4AF37]/40 rounded-3xl p-5 shadow-2xl relative overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Gold Bar */}
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#D4AF37] via-[#F3C649] to-[#D4AF37]" />

        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-800 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
            <span className="font-extrabold text-sm tracking-wider uppercase text-transparent bg-clip-text bg-gradient-to-r from-[#D4AF37] to-[#F3C649]">
              Fiche de Partage AfriSOS
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full bg-gray-800 text-gray-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Elegant Share Card Visual */}
        <div className="p-4 rounded-2xl bg-[#1A1A1A] border border-gray-800 shadow-inner mb-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black tracking-widest text-[#D4AF37] uppercase font-serif">
              AFRISOS SÉCURITÉ
            </span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${confidenceBadge.bg}`}>
              {confidenceBadge.text}
            </span>
          </div>

          <h3 className="font-bold text-base text-white leading-snug">
            {incident.title}
          </h3>

          <div className="space-y-1.5 text-xs text-gray-300">
            <div className="flex items-start gap-2">
              <MapPin className="w-3.5 h-3.5 text-[#D4AF37] mt-0.5 shrink-0" />
              <span>{incident.location.addressName}, {incident.location.city}</span>
            </div>
            <div className="flex items-center gap-2 text-gray-400">
              <Clock className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <span>Signalé {formatTimeAgo(incident.createdAt)} par {incident.authorName}</span>
            </div>
          </div>

          <p className="text-xs text-gray-300 line-clamp-2 italic bg-black/30 p-2 rounded-xl">
            "{incident.description}"
          </p>

          <div className="pt-2 border-t border-gray-800 flex items-center justify-between text-[11px] font-semibold text-[#D4AF37]">
            <span>www.afrisos.app</span>
            <span className="underline">Voir sur AfriSOS →</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-2">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-all shadow-md active:scale-95"
          >
            <Share2 className="w-4 h-4" />
            <span>Partager sur WhatsApp</span>
          </a>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleNativeShare}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-xs transition-all"
            >
              <Share2 className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Autre App</span>
            </button>

            <button
              onClick={handleCopy}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-xs transition-all"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5 text-gray-400" />}
              <span>{copied ? 'Copié !' : 'Copier texte'}</span>
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
