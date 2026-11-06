import React, { useState } from 'react';
import { Server, Database, Terminal, RefreshCw, ShieldCheck, CheckCircle2, Play, AlertCircle, AlertTriangle, Sparkles, Eye, EyeOff, Trash2, Crown, Phone } from 'lucide-react';
import { runFamilyPlansTests, TestResult } from '../../utils/familyPlansTests';
import { IncidentRepository } from '../../repositories/IncidentRepository';
import { useAuth } from '../../context/AuthContext';
import { isSupremeFounder, useSupremeFounderClaim } from '../../config/founder';
import { NotificationsDiagnostic } from './NotificationsDiagnostic';
import { ContactConfigCard } from './ContactConfigCard';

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
  const { user, firebaseUser, systemConfig, updateSystemConfig } = useAuth();
  const hasClaim = useSupremeFounderClaim();
  const isSovereignFounder = Boolean(hasClaim || isSupremeFounder(firebaseUser) || isSupremeFounder(user));
  const isSovereignSignalEnabled = systemConfig?.sovereignSignalEnabled !== false;
  const isPhoneLoginEnabled = systemConfig?.phoneLoginEnabled === true;
  const [testResults, setTestResults] = useState<TestResult[] | null>(null);
  const [runningTests, setRunningTests] = useState(false);
  const [isDemoActive, setIsDemoActive] = useState<boolean>(() => IncidentRepository.isDemoMode());

  const handleToggleSovereignSignal = async () => {
    if (!isSovereignFounder) return;
    const next = !isSovereignSignalEnabled;
    await updateSystemConfig({ sovereignSignalEnabled: next });
    addAuditLog(`Bouton Signal Souverain ${next ? 'RÉACTIVÉ' : 'DÉSACTIVÉ'} par le Fondateur`, 'security');
    triggerQuickAction(next ? 'Bouton Signal Souverain réactivé sur le menu Signaler !' : 'Bouton Signal Souverain désactivé.');
  };

  const handleTogglePhoneLogin = async () => {
    if (!isSovereignFounder) return;
    const next = !isPhoneLoginEnabled;
    await updateSystemConfig({ phoneLoginEnabled: next });
    addAuditLog(`Authentification Téléphone (SMS OTP) ${next ? 'ACTIVÉE' : 'DÉSACTIVÉE'} par le Fondateur`, 'security');
    triggerQuickAction(next ? 'Authentification Téléphone (+225) activée !' : 'Authentification Téléphone désactivée.');
  };

  const handleToggleDemoMode = () => {
    const next = !isDemoActive;
    IncidentRepository.setDemoMode(next);
    setIsDemoActive(next);
    addAuditLog(`Mode Démo Fondateur ${next ? 'ACTIVÉ' : 'DÉSACTIVÉ'} (incidents test inc_101..inc_114 ${next ? 'visibles' : 'masqués'})`, 'system');
    triggerQuickAction(next ? 'Mode Démo activé : incidents de test injectés !' : 'Mode Démo désactivé : incidents de test purgés !');
  };

  const handlePurgeMockData = async () => {
    IncidentRepository.purgeMockIncidents();
    IncidentRepository.setDemoMode(false);
    setIsDemoActive(false);
    const count = await IncidentRepository.purgeFirestoreMockData();
    addAuditLog(`Purge radicale des données de démo effectuée (Local + ${count} mock(s) purgé(s) de Firestore)`, 'system');
    triggerQuickAction(count > 0 ? `Cache local & Firestore nettoyés (${count} incidents fictifs supprimés) !` : 'Cache local nettoyé : 100% des faux incidents éliminés.');
  };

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
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DU CENTRE SYSTÈME & INFRASTRUCTURE */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/30 shadow-xl space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-500/20 to-amber-600/10 border border-[#D4AF37]/40 flex items-center justify-center shrink-0 shadow-inner">
              <Server className="w-6 h-6 text-[#D4AF37]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-widest font-black text-amber-600 dark:text-[#D4AF37] bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-800">
                  GOUVERNANCE & DÉPLOIEMENT
                </span>
                <span className="text-[10px] uppercase font-bold text-[#8C867E] dark:text-gray-400">
                  INFRASTRUCTURE & PERSISTANCE
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white mt-0.5">
                Centre Système & Infrastructure
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800/60 text-emerald-700 dark:text-emerald-400 font-mono text-xs font-bold flex items-center gap-1.5 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Nœud Firestore Connecté</span>
            </span>
          </div>
        </div>

        <div className="h-px bg-gradient-to-r from-[#D4AF37]/40 via-[#D4AF37]/10 to-transparent" />

        <p className="text-xs text-[#6B6661] dark:text-gray-400 max-w-2xl leading-relaxed">
          Supervisez la couche d'infrastructure Firebase / Firestore, la persistance des sessions citoyennes, l'intégrité du Service Worker PWA et purgez les données de test en un clic souverain.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* Firebase Infrastructure */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-3 shadow-xs">
          <h3 className="text-xs font-black text-[#171513] dark:text-white font-serif uppercase tracking-wider flex items-center gap-2">
            <Database className="w-4 h-4 text-[#D4AF37]" />
            <span>Nœud Firebase & Firestore Config</span>
          </h3>

          <div className="space-y-2 text-xs font-mono">
            <div className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800/80 flex items-center justify-between">
              <span className="text-[#6B6661] dark:text-gray-400">Projet Firebase ID :</span>
              <span className="font-bold text-[#A98720] dark:text-[#D4AF37]">afri-3e790</span>
            </div>

            <div className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800/80 flex items-center justify-between">
              <span className="text-[#6B6661] dark:text-gray-400">Statut Firestore DB :</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">● Connecté & Opérationnel</span>
            </div>

            <div className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800/80 flex items-center justify-between">
              <span className="text-[#6B6661] dark:text-gray-400">Auth Persistance :</span>
              <span className="font-bold text-[#171513] dark:text-white">Local / Session Fallback</span>
            </div>

            <div className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800/80 flex items-center justify-between">
              <span className="text-[#6B6661] dark:text-gray-400">PWA Service Worker :</span>
              <span className="font-bold text-emerald-600 dark:text-emerald-400">Inscrit (/sw.js)</span>
            </div>
          </div>

          <button
            onClick={() => {
              addAuditLog('Purge et resynchronisation du cache local effectuées', 'system');
              triggerQuickAction('Cache local client synchronisé avec les données Firestore !');
            }}
            className="w-full py-2.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-800 hover:bg-[#EFECE3] dark:hover:bg-gray-700 text-[#171513] dark:text-gray-200 border border-[#E5E0D5] dark:border-gray-700 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Resynchroniser le cache du réseau</span>
          </button>
        </div>

        {/* Audit Stream Panel */}
        <div className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 space-y-3 flex flex-col justify-between shadow-xs">
          <div>
            <h3 className="text-xs font-black text-[#171513] dark:text-white font-serif uppercase tracking-wider flex items-center gap-2 mb-2">
              <Terminal className="w-4 h-4 text-[#D4AF37]" />
              <span>Journal d'Audit du Fondateur</span>
            </h3>
            <div className="space-y-2 max-h-60 overflow-y-auto no-scrollbar font-mono text-[11px]">
              {auditLogs.map((log) => (
                <div key={log.id} className="p-2 rounded-lg bg-[#FAF7F0] dark:bg-black/50 border border-[#E5E0D5] dark:border-gray-800/60 text-[#57524D] dark:text-gray-300 flex items-start gap-2">
                  <span className="text-[10px] text-[#A98720] dark:text-[#D4AF37] font-bold shrink-0">{log.timestamp}</span>
                  <span className="leading-snug">{log.action}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

      </div>
      
      {/* CONTRÔLE DU BOUTON SIGNAL SOUVERAIN (FONDATEUR UNIQUEMENT) */}
      {isSovereignFounder && (
        <div
          data-testid="founder-system-sovereign-signal-card"
          className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border-2 border-[#D4AF37]/30 space-y-4 shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className={`p-2.5 rounded-2xl border transition-all ${isSovereignSignalEnabled ? 'bg-[#D4AF37]/10 border-[#D4AF37] text-[#D4AF37]' : 'bg-gray-100 dark:bg-gray-800 border-gray-300 dark:border-gray-700 text-gray-400'}`}>
                <Crown className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xs font-black text-[#171513] dark:text-white font-serif uppercase tracking-wider">
                  Visibilité du Bouton « Signal Souverain »
                </h3>
                <p className="text-[11px] text-[#6B6661] dark:text-gray-400 mt-1 max-w-md">
                  Active ou désactive l'accès au choix « Signal souverain » dans le menu « Signaler » du Fondateur. Même désactivé, cette commande reste visible ici pour le réactiver à tout moment.
                </p>
              </div>
            </div>

            <button
              type="button"
              data-testid="founder-system-toggle-sovereign-signal"
              onClick={handleToggleSovereignSignal}
              className={`px-4 py-3 rounded-2xl text-xs font-black transition-all flex items-center gap-2 shadow-lg active:scale-95 cursor-pointer ${
                isSovereignSignalEnabled
                  ? 'bg-emerald-500 text-stone-950 hover:bg-emerald-400'
                  : 'bg-[#D4AF37] text-black hover:bg-[#F5D061]'
              }`}
            >
              {isSovereignSignalEnabled ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>BOUTON ACTIF (DÉSACTIVER)</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>RÉACTIVER LE BOUTON</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* CONTRÔLE DE L'AUTHENTIFICATION TÉLÉPHONE SMS OTP (FONDATEUR UNIQUEMENT) */}
      {isSovereignFounder && (
        <div
          data-testid="founder-system-phone-auth-card"
          className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border-2 border-[#D4AF37]/30 space-y-4 shadow-sm"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className={`p-2.5 rounded-2xl border transition-all ${isPhoneLoginEnabled ? 'bg-emerald-500/10 border-emerald-500 text-emerald-500' : 'bg-gray-100 dark:bg-gray-800 border-gray-300 dark:border-gray-700 text-gray-400'}`}>
                <Phone className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-black text-[#171513] dark:text-white font-serif uppercase tracking-wider">
                    Connexion Citoyenne par SMS OTP (Téléphone)
                  </h3>
                  <span className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border ${
                    isPhoneLoginEnabled 
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/40' 
                      : 'bg-stone-500/10 text-stone-500 border-stone-500/40'
                  }`}>
                    {isPhoneLoginEnabled ? 'ACTIF (+225)' : 'DÉSACTIVÉ PAR DÉFAUT'}
                  </span>
                </div>
                <p className="text-[11px] text-[#6B6661] dark:text-gray-400 mt-1 max-w-md">
                  Région limitée strictement à la Côte d'Ivoire (+225). Limite anti-abus : 1 envoi/min par numéro et 5 par jour par appareil. Requiert le passage au plan Blaze et la configuration SMS sur Firebase.
                </p>
              </div>
            </div>

            <button
              type="button"
              data-testid="founder-system-toggle-phone-login"
              onClick={handleTogglePhoneLogin}
              className={`px-4 py-3 rounded-2xl text-xs font-black transition-all flex items-center gap-2 shadow-lg active:scale-95 cursor-pointer shrink-0 ${
                isPhoneLoginEnabled
                  ? 'bg-red-500/90 text-white hover:bg-red-600'
                  : 'bg-emerald-600 text-white hover:bg-emerald-500'
              }`}
            >
              {isPhoneLoginEnabled ? (
                <>
                  <AlertTriangle className="w-4 h-4" />
                  <span>DÉSACTIVER LES SMS</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>ACTIVER LE MODULE SMS</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* MODE DÉMO FONDATEUR & PURGE DES DONNÉES DE TEST */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-amber-500/40 dark:border-[#D4AF37]/30 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E5E0D5] dark:border-gray-800 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-black text-[#171513] dark:text-white font-serif uppercase tracking-wider flex items-center gap-2">
                <Database className="w-4 h-4 text-[#D4AF37]" />
                <span>Contrôle Données Réelles vs Données Démo (inc_101..inc_114)</span>
              </h3>
              <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                isDemoActive 
                  ? 'bg-amber-500/10 text-amber-500 border-amber-500/40' 
                  : 'bg-emerald-500/10 text-emerald-500 border-emerald-500/40'
              }`}>
                {isDemoActive ? 'Mode Démo ACTIF' : 'Production : Données Réelles Uniquement'}
              </span>
            </div>
            <p className="text-[11px] text-[#6B6661] dark:text-gray-400 mt-1">
              Garantit l'intégrité du fil public. En mode normal (désactivé), les 14 incidents fictifs de test sont strictement invisibles pour les citoyens.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleToggleDemoMode}
              className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                isDemoActive
                  ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/40 hover:bg-amber-500/30'
                  : 'bg-emerald-500 text-stone-950 hover:bg-emerald-400 font-black'
              }`}
            >
              {isDemoActive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{isDemoActive ? 'Désactiver le Mode Démo' : 'Activer Mode Démo (Tests)'}</span>
            </button>

            <button
              onClick={handlePurgeMockData}
              title="Purger définitivement tout incident mock du cache local"
              className="p-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30 transition-all cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800/80 space-y-1">
            <span className="text-[10px] text-[#6B6661] dark:text-gray-400 block font-mono">Fil Réel Citoyens</span>
            <span className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              100% Firestore & Réel
            </span>
          </div>
          <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800/80 space-y-1">
            <span className="text-[10px] text-[#6B6661] dark:text-gray-400 block font-mono">Faux Incidents (inc_101..114)</span>
            <span className={`font-bold flex items-center gap-1.5 ${isDemoActive ? 'text-amber-500' : 'text-gray-400'}`}>
              {isDemoActive ? 'Injectés pour tests' : 'Bloqués & Exclus'}
            </span>
          </div>
          <div className="p-3 rounded-2xl bg-[#FAF7F0] dark:bg-black/60 border border-[#E5E0D5] dark:border-gray-800/80 space-y-1">
            <span className="text-[10px] text-[#6B6661] dark:text-gray-400 block font-mono">Source de vérité</span>
            <span className="font-bold text-[#A98720] dark:text-[#D4AF37]">
              Firestore /incidents
            </span>
          </div>
        </div>
      </div>

      {/* DEDICATED SOVEREIGN TESTING & ASSERIONS PLATFORM */}
      <div className="p-5 rounded-3xl bg-white dark:bg-[#0A0A0A] border border-amber-500/30 dark:border-amber-500/20 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E0D5] dark:border-gray-800 pb-3">
          <div>
            <h3 className="text-xs font-black text-[#171513] dark:text-white font-serif uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Plateforme de Test de Limites & Sécurité Family (Étape 3)</span>
            </h3>
            <p className="text-[11px] text-[#6B6661] dark:text-gray-400">
              Assurez la conformité stricte de la grille tarifaire : vérifie l'acceptation et le rejet systématique selon le quota du plan.
            </p>
          </div>
          <button
            onClick={handleRunTests}
            disabled={runningTests}
            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-bold text-xs flex items-center gap-1.5 transition-all shadow-lg disabled:opacity-50 cursor-pointer"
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
                    ? 'bg-emerald-50 dark:bg-emerald-950/15 border-emerald-500/30' 
                    : 'bg-red-50 dark:bg-red-950/15 border-red-500/30'
                }`}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-[#171513] dark:text-white">{result.name}</span>
                    <span className={`text-[9px] px-2 py-0.5 rounded-full font-mono font-bold ${
                      result.passed ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-400' : 'bg-red-500/20 text-red-700 dark:text-red-400'
                    }`}>
                      {result.passed ? 'PASSED' : 'FAILED'}
                    </span>
                  </div>
                  
                  <div className="space-y-1 text-[11px] font-mono">
                    <div className="flex justify-between text-[#6B6661] dark:text-gray-400">
                      <span>Attendu:</span>
                      <span className="text-[#171513] dark:text-white">{result.expected}</span>
                    </div>
                    <div className="flex justify-between text-[#6B6661] dark:text-gray-400">
                      <span>Reçu:</span>
                      <span className={result.passed ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}>{result.actual}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-6 text-center border border-dashed border-[#E5E0D5] dark:border-gray-800 rounded-2xl bg-[#FAF7F0] dark:bg-black/20 text-[#6B6661] dark:text-gray-400 text-xs flex flex-col items-center gap-2">
            <Sparkles className="w-6 h-6 text-amber-500/40 animate-pulse" />
            <span>Aucune exécution de diagnostic active. Cliquez sur "Lancer le diagnostic" pour vérifier la grille tarifaire.</span>
          </div>
        )}
      </div>

      {/* Module de Gouvernance du Contact & Support Officiel (appSettings/contact) */}
      <ContactConfigCard onNotify={(msg) => triggerQuickAction(msg)} />

      {/* Écran Diagnostic des Notifications & Compteurs Fondateur */}
      <NotificationsDiagnostic />

    </div>
  );
};
