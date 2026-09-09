import React from 'react';
import { ShieldCheck, CheckCircle2, AlertTriangle, Clock, Camera, UserCheck, Award } from 'lucide-react';
import { Incident } from '../types';
import { calculateIncidentTrust } from '../services/IncidentTrustService';
import { formatTimeAgo } from '../utils/storage';

interface IncidentTrustCardProps {
  incident: Incident;
  onConfirm?: () => void;
  onContest?: () => void;
}

export const IncidentTrustCard: React.FC<IncidentTrustCardProps> = ({ incident, onConfirm, onContest }) => {
  const trust = calculateIncidentTrust(incident);

  return (
    <div className="p-4 rounded-3xl bg-[#0A0A0A] border border-[#D4AF37]/30 space-y-3 shadow-xl text-white">
      {/* Header & Status Badge */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
          <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37]">
            Fiabilité & Confiance AfriSOS
          </span>
        </div>
        <span className={`text-[10px] font-mono font-extrabold px-2.5 py-1 rounded-full border ${trust.color}`}>
          {trust.statusLabel}
        </span>
      </div>

      {/* Confidence Score Bar */}
      <div className="p-3 rounded-2xl bg-black/60 border border-gray-800 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-400 font-medium">Score de confiance global</span>
          <span className="font-black text-white font-mono text-sm">
            {trust.score} <span className="text-[10px] text-gray-500">/ 100</span>
          </span>
        </div>
        <div className="w-full h-2 rounded-full bg-gray-800 overflow-hidden">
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
        <div className="p-2.5 rounded-xl bg-gray-900 border border-gray-800">
          <span className="text-gray-400 block text-[10px]">Confirmations</span>
          <strong className="text-emerald-400 font-mono text-sm">{incident.confirmationsCount}</strong>
        </div>
        <div className="p-2.5 rounded-xl bg-gray-900 border border-gray-800">
          <span className="text-gray-400 block text-[10px]">Preuve Photo</span>
          <strong className={incident.mediaUrl ? 'text-[#D4AF37]' : 'text-gray-500'}>
            {incident.mediaUrl ? 'Présente ✓' : 'Aucune'}
          </strong>
        </div>
        <div className="p-2.5 rounded-xl bg-gray-900 border border-gray-800">
          <span className="text-gray-400 block text-[10px]">Observé</span>
          <strong className="text-white text-[11px] font-mono">{formatTimeAgo(incident.createdAt)}</strong>
        </div>
      </div>

      {/* Author & Factors breakdown */}
      <div className="text-[11px] text-gray-300 space-y-1 px-1">
        <p className="flex items-center gap-1">
          <UserCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Auteur : <strong className="text-white">{incident.authorName}</strong> ({incident.authorLevel})</span>
        </p>
        <p className="text-gray-400 italic">
          💡 La confiance est calculée en croisant les observations indépendantes, la présence de photos et la réputation de l'auteur.
        </p>
      </div>

      {/* Voting / Confirm actions */}
      {onConfirm && onContest && (
        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-gray-800">
          <button
            type="button"
            onClick={onConfirm}
            className={`py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
              incident.userVoted === 'confirm'
                ? 'bg-emerald-600 text-white shadow-lg'
                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/25'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{incident.userVoted === 'confirm' ? 'Confirmé ✓' : 'Confirmer la présence'}</span>
          </button>

          <button
            type="button"
            onClick={onContest}
            className={`py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${
              incident.userVoted === 'contest'
                ? 'bg-red-600 text-white shadow-lg'
                : 'bg-red-500/15 text-red-300 border border-red-500/40 hover:bg-red-500/25'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{incident.userVoted === 'contest' ? 'Contesté' : 'Signaler résolu'}</span>
          </button>
        </div>
      )}
    </div>
  );
};
