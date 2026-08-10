import React from 'react';
import { Bell, ShieldAlert, AlertOctagon, CheckCircle2, Zap, Server } from 'lucide-react';
import { Incident } from '../../types';

interface FounderAlertsCenterProps {
  incidents: Incident[];
  globalCrisisMode: boolean;
}

export const FounderAlertsCenter: React.FC<FounderAlertsCenterProps> = ({
  incidents,
  globalCrisisMode
}) => {
  const criticalIncidents = incidents.filter(i => i.severity === 'critique');

  return (
    <div className="space-y-4 animate-in fade-in duration-200">
      
      {/* Header */}
      <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-1">
        <h3 className="text-xs font-black text-white font-serif uppercase tracking-wider flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#D4AF37]" />
          <span>Centre d'Alertes Souverain & Directives</span>
        </h3>
        <p className="text-[11px] text-gray-400">
          Supervisez toutes les notifications critiques générées par le réseau AfriSOS.
        </p>
      </div>

      {/* Global Crisis Alert Banner */}
      {globalCrisisMode && (
        <div className="p-4 rounded-2xl bg-red-950/40 border-2 border-red-500 text-red-200 space-y-2 animate-pulse">
          <div className="flex items-center gap-2 text-red-400 font-extrabold text-xs uppercase font-mono">
            <AlertOctagon className="w-5 h-5" />
            <span>CODE ROUGE RÉSEAU ACTIF</span>
          </div>
          <p className="text-xs text-gray-300">
            Le protocole de crise générale a été promulgué par le Fondateur. L'ensemble des Sentinelles sont en vigilance maximale.
          </p>
        </div>
      )}

      {/* Alert Cards Feed */}
      <div className="space-y-2.5">
        {criticalIncidents.length > 0 && criticalIncidents.map(inc => (
          <div key={inc.id} className="p-4 rounded-2xl bg-[#121212] border border-red-500/40 flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-red-500/20 border border-red-500/50 flex items-center justify-center text-red-400 shrink-0">
              <ShieldAlert className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold text-white">Incident Critique : {inc.title}</span>
                <span className="text-[9px] font-mono text-gray-400">📍 {inc.location.city} • {inc.timeAgo}</span>
              </div>
              <p className="text-xs text-gray-300 line-clamp-2">{inc.description}</p>
            </div>
          </div>
        ))}

        <div className="p-4 rounded-2xl bg-[#121212] border border-emerald-500/30 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-500/50 flex items-center justify-center text-emerald-400 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <span className="text-xs font-extrabold text-white">Sécurité de l'Authentification B1</span>
            <p className="text-xs text-gray-300">
              Le seul compte Fondateur autorisé est <strong className="text-[#D4AF37]">jhs.kmj7@gmail.com</strong>.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-gray-900 border border-gray-700 flex items-center justify-center text-[#D4AF37] shrink-0">
            <Server className="w-4 h-4" />
          </div>
          <div className="space-y-1">
            <span className="text-xs font-extrabold text-white">Base Firestore Synchronisée</span>
            <p className="text-xs text-gray-300">
              Serveur AfriSOS Cloud Run &amp; Firestore DB connectés et en état nominal.
            </p>
          </div>
        </div>
      </div>

    </div>
  );
};
