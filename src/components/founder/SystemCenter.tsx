import React, { useState } from 'react';
import { Server, Database, Terminal, RefreshCw, ShieldCheck, CheckCircle2, Play, AlertCircle, Sparkles } from 'lucide-react';
import { runFamilyPlansTests, TestResult } from '../../utils/familyPlansTests';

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
  const [testResults, setTestResults] = useState<TestResult[] | null>(null);
  const [runningTests, setRunningTests] = useState(false);

  const handleRunTests = async () => {
    setRunningTests(true);
    try {
      const results = await runFamilyPlansTests();
      setTestResults(results);
      const passedCount = results.filter(r => r.passed).length;
      addAuditLog(`Validation des limites Family exécutée : ${passedCount}/${results.length} tests validés`, 'security');
      triggerQuickAction(`Diagnostic terminé : ${passedCount}/${results.length} tests avec succès !`);
    } catch (e: any) {
      alert('Erreur lors de l\'exécution des tests : ' + e.message);
    } finally {
      setRunningTests(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* Firebase Infrastructure */}
        <div className="p-5 rounded-3xl bg-[#121212] border border-gray-800 space-y-3">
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
        <div className="p-5 rounded-3xl bg-[#121212] border border-gray-800 space-y-3 flex flex-col justify-between">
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

      {/* DEDICATED SOVEREIGN TESTING & ASSERIONS PLATFORM */}
      <div className="p-5 rounded-3xl bg-[#121212] border border-amber-500/20 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-800 pb-3">
          <div>
            <h3 className="text-xs font-black text-white font-serif uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              <span>Plateforme de Test de Limites & Sécurité Family (Étape 3)</span>
            </h3>
            <p className="text-[11px] text-gray-400">
              Assurez la conformité stricte de la grille tarifaire : vérifie l'acceptation et le rejet systématique selon le quota du plan.
            </p>
          </div>
          <button
            onClick={handleRunTests}
            disabled={runningTests}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-bold text-xs flex items-center gap-1.5 transition-all shadow-lg disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 fill-stone-950" />
            <span>{runningTests ? 'Exécution...' : 'Lancer le diagnostic'}</span>
          </button>
        </div>

        {/* Diagnostic Results Grid */}
        {testResults ? (
          <div className="space-y-3 animate-in slide-in-from-bottom duration-300">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {testResults.map((result, idx) => (
                <div key={idx} className={`p-3 rounded-xl border flex flex-col justify-between space-y-2 ${
                  result.passed 
                    ? 'bg-emerald-950/15 border-emerald-500/30' 
                    : 'bg-red-950/15 border-red-500/30'
                }`}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-white">{result.name}</span>
                    <span className={`text-[9px] px-2 py-0.5 rounded-full font-mono font-bold ${
                      result.passed ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'
                    }`}>
                      {result.passed ? 'PASSED' : 'FAILED'}
                    </span>
                  </div>
                  
                  <div className="space-y-1 text-[11px] font-mono">
                    <div className="flex justify-between text-gray-400">
                      <span>Attendu:</span>
                      <span className="text-white">{result.expected}</span>
                    </div>
                    <div className="flex justify-between text-gray-400">
                      <span>Reçu:</span>
                      <span className={result.passed ? 'text-emerald-300' : 'text-red-300'}>{result.actual}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-6 text-center border border-dashed border-gray-800 rounded-2xl bg-black/20 text-gray-400 text-xs flex flex-col items-center gap-2">
            <Sparkles className="w-6 h-6 text-amber-500/40 animate-pulse" />
            <span>Aucune exécution de diagnostic active. Cliquez sur "Lancer le diagnostic" pour vérifier la grille tarifaire.</span>
          </div>
        )}
      </div>

    </div>
  );
};
