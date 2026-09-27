import React from 'react';
import { ShieldCheck, CheckCircle2, AlertTriangle, Clock, Camera, UserCheck, Award } from 'lucide-react';
import { Incident } from '../types';
import { calculateIncidentTrust } from '../services/IncidentTrustService';
import { formatTimeAgo } from '../utils/storage';
import { getPublicAuthorName } from '../utils/publicIdentity';

interface IncidentTrustCardProps {
  incident: Incident;
  onConfirm?: () => void;
  onContest?: () => void;
}

export const IncidentTrustCard: React.FC<IncidentTrustCardProps> = ({ incident, onConfirm, onContest }) => {
  const trust = calculateIncidentTrust(incident);

  return (
    <div className="p-4 sm:p-5 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFDF8] border border-[#D4AF37]/30 light:border-[#E5E0D5] space-y-3.5 shadow-xl text-[#171513] dark:text-white">
      {/* Header & Status Badge */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#D4AF37] light:text-[#A98720] flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] font-serif">
            Fiabilité & Confiance AfriSOS
          </span>
        </div>
        <span className={`text-[10px] font-mono font-extrabold px-2.5 py-1 rounded-full border ${trust.color}`}>
          {trust.statusLabel}
        </span>
      </div>

      {/* Confidence Score Bar */}
      <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-400 light:text-[#57524D] font-medium">Score de confiance global</span>
          <span className="font-black text-[#171513] dark:text-white font-mono text-sm">
            {trust.score} <span className="text-[10px] text-gray-500 light:text-[#857F76]">/ 100</span>
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-gray-800 light:bg-gray-200 overflow-hidden">
          <div 
            className={`h-full transition-all duration-500 ${
              trust.score >= 75 ? 'bg-emerald-500' :
              trust.score >= 50 ? 'bg-orange-500' : 'bg-amber-500'
            }`}
            style={{ width: `${trust.score}%` }}
          />
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="p-2.5 rounded-xl bg-[#141414] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5]">
          <span className="text-gray-400 light:text-[#57524D] block text-[10px]">Confirmations</span>
          <strong className="text-emerald-400 light:text-emerald-600 font-mono text-sm font-black">{incident.confirmationsCount}</strong>
        </div>
        <div className="p-2.5 rounded-xl bg-[#141414] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5]">
          <span className="text-gray-400 light:text-[#57524D] block text-[10px]">Preuve Photo</span>
          <strong className={incident.mediaUrl ? 'text-[#D4AF37] light:text-[#A98720] font-black' : 'text-gray-500 light:text-[#857F76]'}>
            {incident.mediaUrl ? 'Présente ✓' : 'Aucune'}
          </strong>
        </div>
        <div className="p-2.5 rounded-xl bg-[#141414] light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5]">
          <span className="text-gray-400 light:text-[#57524D] block text-[10px]">Observé</span>
          <strong className="text-[#171513] dark:text-white text-xs font-mono font-bold">{formatTimeAgo(incident.createdAt)}</strong>
        </div>
      </div>

      {/* Author & Factors breakdown */}
      <div className="text-xs text-gray-300 light:text-[#57524D] space-y-1 px-1">
        <p className="flex items-center gap-1.5">
          <UserCheck className="w-3.5 h-3.5 text-[#D4AF37] light:text-[#A98720] shrink-0" />
          <span>Auteur : <strong className="text-[#171513] dark:text-white">{getPublicAuthorName(incident)}</strong> ({incident.authorLevel})</span>
        </p>
        <p className="text-[11px] text-gray-400 light:text-[#857F76] italic">
          💡 La confiance est calculée en croisant les observations indépendantes, la présence de photos et la réputation de l'auteur.
        </p>
      </div>

      {/* Voting / Confirm actions */}
      {onConfirm && onContest && (
        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/10 light:border-[#E5E0D5]">
          <button
            type="button"
            onClick={onConfirm}
            className={`min-h-[44px] py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer ${
              incident.userVoted === 'confirm'
                ? 'bg-emerald-600 text-white shadow-md'
                : 'bg-emerald-500/15 light:bg-emerald-50 text-emerald-300 light:text-emerald-800 border border-emerald-500/40 light:border-emerald-300 hover:bg-emerald-500/25'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span className="truncate">{incident.userVoted === 'confirm' ? 'Confirmé ✓' : 'Confirmer présence'}</span>
          </button>

          <button
            type="button"
            onClick={onContest}
            className={`min-h-[44px] py-2.5 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer ${
              incident.userVoted === 'contest'
                ? 'bg-red-600 text-white shadow-md'
                : 'bg-red-500/15 light:bg-red-50 text-red-300 light:text-red-800 border border-red-500/40 light:border-red-300 hover:bg-red-500/25'
            }`}
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="truncate">{incident.userVoted === 'contest' ? 'Contesté' : 'Signaler résolu'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
