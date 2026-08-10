import React, { useState } from 'react';
import { Server, Database, Terminal, RefreshCw, ShieldCheck } from 'lucide-react';

interface AuditLog {
  id: string;
  timestamp: string;
  action: string;
  category: 'moderation' | 'broadcast' | 'system' | 'security';
}

interface SystemCenterProps {
  auditLogs: AuditLog[];
  addAuditLog: (action: string, category: 'moderation' | 'broadcast' | 'system' | 'security') => void;
  triggerQuickAction: (msg: string) => void;
}

export const SystemCenter: React.FC<SystemCenterProps> = ({ auditLogs, addAuditLog, triggerQuickAction }) => {
  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* Firebase Infrastructure */}
        <div className="p-5 rounded-3xl bg-[#0B0F18] border border-gray-800 space-y-3">
          <h3 className="text-xs font-black text-white font-serif uppercase tracking-wider flex items-center gap-2">
            <Database className="w-4 h-4 text-[#D4AF37]" />
            <span>Nœud Firebase & Firestore Config</span>
          </h3>

          <div className="space-y-2 text-xs font-mono">
            <div className="p-2.5 rounded-xl bg-black/60 border border-gray-800/80 flex items-center justify-between">
              <span className="text-gray-400">Projet Firebase ID :</span>
              <span className="font-bold text-[#D4AF37]">afri-3e790</span>
            </div>

            <div className="p-2.5 rounded-xl bg-black/60 border border-gray-800/80 flex items-center justify-between">
              <span className="text-gray-400">Statut Firestore DB :</span>
              <span className="font-bold text-emerald-400">● Connecté & Opérationnel</span>
            </div>

            <div className="p-2.5 rounded-xl bg-black/60 border border-gray-800/80 flex items-center justify-between">
              <span className="text-gray-400">Auth Persistance :</span>
              <span className="font-bold text-white">Local / Session Fallback</span>
            </div>

            <div className="p-2.5 rounded-xl bg-black/60 border border-gray-800/80 flex items-center justify-between">
              <span className="text-gray-400">PWA Service Worker :</span>
              <span className="font-bold text-emerald-400">Inscrit (/sw.js)</span>
            </div>
          </div>

          <button
            onClick={() => {
              addAuditLog('Purge et resynchronisation du cache local effectuées', 'system');
              triggerQuickAction('Cache local client synchronisé avec les données Firestore !');
            }}
            className="w-full py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-xs flex items-center justify-center gap-2 transition-all"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Resynchroniser le cache du réseau</span>
          </button>
        </div>

        {/* Audit Stream Panel */}
        <div className="p-5 rounded-3xl bg-[#0B0F18] border border-gray-800 space-y-3 flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-black text-white font-serif uppercase tracking-wider flex items-center gap-2 mb-2">
              <Terminal className="w-4 h-4 text-[#D4AF37]" />
              <span>Journal d'Audit du Fondateur</span>
            </h3>
            <div className="space-y-2 max-h-60 overflow-y-auto no-scrollbar font-mono text-[11px]">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-2 rounded-lg bg-black/50 border border-gray-800/60 text-gray-300 flex items-start gap-2">
                  <span className="text-[10px] text-[#D4AF37] font-bold shrink-0">{log.timestamp}</span>
                  <span className="leading-snug">{log.action}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>

    </div>
  );
};
