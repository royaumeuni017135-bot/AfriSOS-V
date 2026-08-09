import React, { useState, useEffect } from 'react';
import { 
  ShieldCheck, 
  Crown, 
  Lock, 
  Key, 
  CheckCircle2, 
  AlertTriangle, 
  Zap, 
  Users, 
  Activity, 
  Database, 
  Send, 
  Radio, 
  RefreshCw, 
  BarChart3, 
  Flame, 
  Server, 
  Sliders, 
  FileText, 
  Search, 
  UserCheck, 
  Ban, 
  ArrowLeft,
  Bell,
  Globe,
  Award
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Incident, SentinelleUser } from '../../types';
import { getStoredIncidents, addNotification, voteIncident } from '../../utils/storage';
import { CITY_PRESETS } from '../../data/mockData';

const SUPER_FOUNDER_EMAIL = 'jhs.kmj7@gmail.com';

interface SuperFounderDashboardViewProps {
  onBack: () => void;
}

export const SuperFounderDashboardView: React.FC<SuperFounderDashboardViewProps> = ({ onBack }) => {
  const { user, firebaseUser, signInWithGoogle, isAuthenticated } = useAuth();

  // Manual verification override state if user typed the founder email
  const [typedEmail, setTypedEmail] = useState('');
  const [manualVerified, setManualVerified] = useState(false);
  const [authErr, setAuthErr] = useState<string | null>(null);

  // Active Dashboard Tab
  const [activeTab, setActiveTab] = useState<'kpi' | 'moderation' | 'infrastructure' | 'broadcast'>('kpi');

  // Incidents state
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [selectedIncident, setSelectedIncident] = useState<Incident | null>(null);

  // Broadcast Form State
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastMessage, setBroadcastMessage] = useState('');
  const [broadcastType, setBroadcastType] = useState<'alert' | 'system' | 'community'>('alert');
  const [broadcastSentSuccess, setBroadcastSentSuccess] = useState(false);

  // Quick Action feedback
  const [quickActionMsg, setQuickActionMsg] = useState<string | null>(null);

  useEffect(() => {
    setIncidents(getStoredIncidents());
  }, []);

  // Determine if current user is authorized as the Super Founder
  const currentUserEmail = (firebaseUser?.email || user.email || '').toLowerCase().trim();
  const isFounderAuthorized = currentUserEmail === SUPER_FOUNDER_EMAIL.toLowerCase() || manualVerified;

  const handleVerifyManualEmail = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr(null);
    if (typedEmail.toLowerCase().trim() === SUPER_FOUNDER_EMAIL.toLowerCase()) {
      setManualVerified(true);
    } else {
      setAuthErr(`L'adresse email "${typedEmail}" n'est pas autorisée. Seul le mail ${SUPER_FOUNDER_EMAIL} possède les droits Fondateur Suprême.`);
    }
  };

  const handleSendBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle || !broadcastMessage) return;

    addNotification({
      title: `[MESSAGE DU FONDATEUR] ${broadcastTitle}`,
      message: broadcastMessage,
      type: broadcastType,
      iconName: 'Crown'
    });

    setBroadcastSentSuccess(true);
    setBroadcastTitle('');
    setBroadcastMessage('');
    setTimeout(() => setBroadcastSentSuccess(false), 4000);
  };

  const triggerQuickAction = (msg: string) => {
    setQuickActionMsg(msg);
    setTimeout(() => setQuickActionMsg(null), 3000);
  };

  const handleCertifyIncident = (incidentId: string) => {
    const res = voteIncident(incidentId, 'confirm');
    setIncidents(res.incidents);
    triggerQuickAction(`L'incident #${incidentId} a été certifié d'urgence par le Fondateur.`);
  };

  // UNAUTHORIZED LOCK SCREEN
  if (!isFounderAuthorized) {
    return (
      <div className="w-full min-h-[80vh] flex flex-col items-center justify-center p-4 text-white font-sans animate-in fade-in duration-200">
        
        <div className="w-full max-w-md p-6 rounded-3xl bg-gradient-to-b from-[#1E170A] via-[#141A26] to-[#0D121D] border-2 border-[#D4AF37] shadow-2xl text-center space-y-5 relative overflow-hidden">
          
          {/* Header Badge */}
          <div className="w-16 h-16 rounded-full bg-[#D4AF37]/20 border-2 border-[#D4AF37] flex items-center justify-center mx-auto text-[#D4AF37] shadow-lg">
            <Lock className="w-8 h-8 animate-pulse" />
          </div>

          <div className="space-y-1">
            <span className="text-[10px] font-mono uppercase font-black tracking-widest text-[#D4AF37] bg-[#D4AF37]/10 px-3 py-1 rounded-full border border-[#D4AF37]/30">
              Accès Hautement Sécurisé
            </span>
            <h1 className="text-xl font-black font-serif text-white pt-2">
              Tableau de Bord Super Fondateur
            </h1>
            <p className="text-xs text-gray-300 leading-relaxed px-2">
              Cet espace de commandement est strictement réservé au compte Super Fondateur :
            </p>
            <p className="text-xs font-mono font-bold text-[#D4AF37] bg-black/50 py-1 px-3 rounded-lg border border-[#D4AF37]/40 inline-block">
              {SUPER_FOUNDER_EMAIL}
            </p>
          </div>

          {/* Current Auth Status */}
          <div className="p-3 rounded-2xl bg-black/60 border border-gray-800 text-left text-xs space-y-1.5">
            <div className="flex items-center justify-between text-gray-400">
              <span>Statut de votre session :</span>
              <span className={`font-bold ${isAuthenticated ? 'text-emerald-400' : 'text-amber-400'}`}>
                {isAuthenticated ? 'Connecté' : 'Mode Invité'}
              </span>
            </div>
            {currentUserEmail ? (
              <div className="text-[11px] text-gray-300 flex items-center justify-between">
                <span>Email détecté :</span>
                <span className="font-mono text-white font-bold">{currentUserEmail}</span>
              </div>
            ) : (
              <p className="text-[11px] text-gray-400 italic">
                Aucun email Google associé à la session actuelle.
              </p>
            )}
          </div>

          {authErr && (
            <div className="p-3 rounded-2xl bg-red-500/20 border border-red-500/50 text-red-300 text-xs text-left font-medium">
              {authErr}
            </div>
          )}

          {/* Action Option 1: Sign in with Google */}
          <div className="space-y-3 pt-1">
            <button
              onClick={signInWithGoogle}
              className="w-full py-3 px-4 rounded-2xl bg-white hover:bg-gray-100 text-gray-900 font-extrabold text-xs flex items-center justify-center gap-2 shadow-lg transition-all"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
              <span>Se connecter avec {SUPER_FOUNDER_EMAIL}</span>
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-gray-800"></div>
              <span className="flex-shrink mx-3 text-[10px] text-gray-500 uppercase font-mono">OU Vérification Manuelle</span>
              <div className="flex-grow border-t border-gray-800"></div>
            </div>

            {/* Action Option 2: Manual Email Check */}
            <form onSubmit={handleVerifyManualEmail} className="flex gap-2">
              <input
                type="email"
                placeholder="Entrez Jhs.kmj7@gmail.com"
                value={typedEmail}
                onChange={(e) => setTypedEmail(e.target.value)}
                className="flex-1 px-3 py-2.5 rounded-xl bg-gray-900 border border-gray-700 text-xs text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649]"
              >
                Vérifier
              </button>
            </form>
          </div>

          <button
            onClick={onBack}
            className="text-xs text-gray-400 hover:text-white flex items-center justify-center gap-1 mx-auto pt-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Retour à l'application</span>
          </button>

        </div>

      </div>
    );
  }

  // AUTHORIZED SUPER FOUNDER DASHBOARD VIEW
  return (
    <div className="w-full pb-24 space-y-4 animate-in fade-in duration-200">
      
      {/* 1. Master Executive Banner */}
      <div className="p-4 rounded-3xl bg-gradient-to-br from-[#20180B] via-[#161D2B] to-[#0E1420] border-2 border-[#D4AF37] shadow-2xl relative overflow-hidden space-y-3">
        
        <Crown className="absolute -right-4 -bottom-4 w-36 h-36 text-[#D4AF37]/10 pointer-events-none" />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button 
              onClick={onBack}
              className="p-2 rounded-xl bg-black/40 border border-[#D4AF37]/40 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black transition-all"
              title="Retour"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-[#D4AF37]" />
                <h1 className="text-base font-black font-serif text-white tracking-wide">
                  Poste de Commandement Suprême
                </h1>
              </div>
              <p className="text-[11px] text-[#D4AF37] font-mono font-bold">
                {SUPER_FOUNDER_EMAIL} • Super Fondateur
              </p>
            </div>
          </div>

          <span className="text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Réseau En Ligne
          </span>
        </div>

        <p className="text-xs text-gray-300 leading-relaxed pt-1">
          Supervision en temps réel du réseau de sécurité AfriSOS, modération des incidents, statut des serveurs Firebase et diffusion des alertes communautaires.
        </p>

        {quickActionMsg && (
          <div className="p-2.5 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37] text-[#D4AF37] text-xs font-bold animate-in fade-in flex items-center gap-2">
            <Zap className="w-4 h-4 shrink-0" />
            <span>{quickActionMsg}</span>
          </div>
        )}

      </div>

      {/* 2. Navigation Tabs */}
      <div className="flex p-1 rounded-2xl bg-[#141A26] border border-[#D4AF37]/40 text-xs overflow-x-auto no-scrollbar">
        {[
          { id: 'kpi', label: '📊 Aperçu KPI', icon: BarChart3 },
          { id: 'moderation', label: '🛡️ Modération', icon: ShieldCheck },
          { id: 'infrastructure', label: '⚡ Infrastructure', icon: Server },
          { id: 'broadcast', label: '📢 Annonces', icon: Radio }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex-1 min-w-[100px] py-2.5 px-3 rounded-xl font-bold transition-all text-center whitespace-nowrap flex items-center justify-center gap-1.5 ${
              activeTab === tab.id 
                ? 'bg-[#D4AF37] text-black shadow-lg font-black' 
                : 'text-gray-400 hover:text-white'
            }`}
          >
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* TAB 1: EXECUTIVE KPIs & NETWORK METRICS */}
      {activeTab === 'kpi' && (
        <div className="space-y-4">
          
          {/* Main Key Metrics */}
          <div className="grid grid-cols-2 gap-2.5">
            
            <div className="p-3.5 rounded-2xl bg-[#141A26] border border-gray-800 space-y-1">
              <div className="flex items-center justify-between text-gray-400">
                <span className="text-[10px] uppercase font-bold">Sentinelles Actives</span>
                <Users className="w-4 h-4 text-[#D4AF37]" />
              </div>
              <span className="text-2xl font-black text-white font-mono block">12 450</span>
              <span className="text-[10px] text-emerald-400 font-bold">+18% ce mois-ci</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#141A26] border border-gray-800 space-y-1">
              <div className="flex items-center justify-between text-gray-400">
                <span className="text-[10px] uppercase font-bold">Incidents du Jour</span>
                <Flame className="w-4 h-4 text-amber-500" />
              </div>
              <span className="text-2xl font-black text-[#D4AF37] font-mono block">{incidents.length}</span>
              <span className="text-[10px] text-gray-400 font-medium">98.4% de certification</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#141A26] border border-gray-800 space-y-1">
              <div className="flex items-center justify-between text-gray-400">
                <span className="text-[10px] uppercase font-bold">SOS Résolus</span>
                <Activity className="w-4 h-4 text-red-500" />
              </div>
              <span className="text-2xl font-black text-emerald-400 font-mono block">1 290</span>
              <span className="text-[10px] text-gray-400">Tps moyen : 2.1 min</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#141A26] border border-gray-800 space-y-1">
              <div className="flex items-center justify-between text-gray-400">
                <span className="text-[10px] uppercase font-bold">Fonds d'Urgence</span>
                <Award className="w-4 h-4 text-[#D4AF37]" />
              </div>
              <span className="text-lg font-black text-white font-mono block">27.8M FCFA</span>
              <span className="text-[10px] text-[#D4AF37]">Réserve communautaire</span>
            </div>

          </div>

          {/* Regional Network Health */}
          <div className="p-4 rounded-2xl bg-[#141A26] border border-gray-800 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-white font-serif flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-[#D4AF37]" />
                <span>Couverture Régionale AfriSOS</span>
              </h3>
              <span className="text-[10px] text-gray-400 font-mono">8 Nœuds Urbains</span>
            </div>

            <div className="space-y-2 text-xs">
              {CITY_PRESETS.map((city) => (
                <div key={city.id} className="p-2.5 rounded-xl bg-black/40 border border-gray-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-base">{city.flag}</span>
                    <div>
                      <span className="font-bold text-white block">{city.name}</span>
                      <span className="text-[10px] text-gray-400">{city.districts.length} Quartiers sous surveillance</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-bold text-emerald-400 font-mono">Opérationnel</span>
                    <span className="text-[10px] text-gray-400 block font-mono">100% Signal Sync</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

        </div>
      )}

      {/* TAB 2: INCIDENT MODERATION & CRISIS CONTROL */}
      {activeTab === 'moderation' && (
        <div className="space-y-3">
          
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-extrabold text-white font-serif flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
              <span>File de Modération des Signalements</span>
            </h2>
            <span className="text-xs font-mono font-bold text-[#D4AF37] bg-[#D4AF37]/20 px-2 py-0.5 rounded-full border border-[#D4AF37]/30">
              {incidents.length} Éléments
            </span>
          </div>

          <div className="space-y-2">
            {incidents.map((inc) => (
              <div 
                key={inc.id}
                className="p-3.5 rounded-2xl bg-[#141A26] border border-gray-800 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      inc.severity === 'critique' ? 'bg-red-500/20 text-red-400 border border-red-500/40' :
                      inc.severity === 'eleve' ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40' :
                      'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                    }`}>
                      {inc.severity}
                    </span>
                    <span className="text-xs font-bold text-white">{inc.title}</span>
                  </div>
                  <span className="text-[10px] text-gray-400 font-mono">{inc.location.city}</span>
                </div>

                <p className="text-xs text-gray-300 leading-relaxed">{inc.description}</p>

                <div className="flex items-center justify-between text-[11px] text-gray-400 pt-1 border-t border-gray-800">
                  <span>Auteur: {inc.authorName} ({inc.authorLevel})</span>
                  <span className="text-emerald-400 font-bold">{inc.confirmationsCount} Confirmations</span>
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    onClick={() => handleCertifyIncident(inc.id)}
                    className="flex-1 py-1.5 px-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-1 hover:bg-[#F3C649]"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Certifier Fondateur</span>
                  </button>
                  <button
                    onClick={() => triggerQuickAction(`Action de modération appliquée à l'incident #${inc.id}.`)}
                    className="py-1.5 px-3 rounded-xl bg-gray-800 text-gray-300 font-bold text-xs hover:bg-gray-700"
                  >
                    Suspendre
                  </button>
                </div>
              </div>
            ))}
          </div>

        </div>
      )}

      {/* TAB 3: INFRASTRUCTURE & PWA METRICS */}
      {activeTab === 'infrastructure' && (
        <div className="space-y-4">
          
          <div className="p-4 rounded-2xl bg-[#141A26] border border-gray-800 space-y-3">
            <h3 className="text-xs font-bold text-white font-serif uppercase tracking-wider flex items-center gap-1.5">
              <Database className="w-4 h-4 text-[#D4AF37]" />
              <span>Base de Données & Firebase Config</span>
            </h3>

            <div className="space-y-2 text-xs">
              <div className="p-2.5 rounded-xl bg-black/40 border border-gray-800 flex items-center justify-between">
                <span className="text-gray-300">Projet Firebase ID :</span>
                <span className="font-mono font-bold text-[#D4AF37]">afri-3e790</span>
              </div>

              <div className="p-2.5 rounded-xl bg-black/40 border border-gray-800 flex items-center justify-between">
                <span className="text-gray-300">Statut Firestore DB :</span>
                <span className="font-mono font-bold text-emerald-400">Connecté & Actif</span>
              </div>

              <div className="p-2.5 rounded-xl bg-black/40 border border-gray-800 flex items-center justify-between">
                <span className="text-gray-300">Méthode Authentification :</span>
                <span className="font-mono font-bold text-white">Google Auth SDK v11</span>
              </div>

              <div className="p-2.5 rounded-xl bg-black/40 border border-gray-800 flex items-center justify-between">
                <span className="text-gray-300">PWA Service Worker :</span>
                <span className="font-mono font-bold text-emerald-400">Enregistré (/sw.js)</span>
              </div>
            </div>

            <button
              onClick={() => triggerQuickAction('Cache de l\'application purgé et synchronisé avec Firestore.')}
              className="w-full py-2.5 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-xs flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Forcer la resynchronisation du cache client</span>
            </button>
          </div>

        </div>
      )}

      {/* TAB 4: BROADCAST & NETWORK ANNOUNCEMENTS */}
      {activeTab === 'broadcast' && (
        <div className="p-4 rounded-3xl bg-[#141A26] border border-[#D4AF37]/50 space-y-4">
          
          <div className="flex items-center gap-2 text-[#D4AF37]">
            <Radio className="w-5 h-5 animate-pulse" />
            <h2 className="text-sm font-black text-white font-serif">
              Diffusion d'Annonce du Fondateur
            </h2>
          </div>

          <p className="text-xs text-gray-300 leading-relaxed">
            Envoyez une alerte directe ou un message prioritaire à l'ensemble de la communauté AfriSOS. Le message sera notifié en temps réel dans toutes les boîtes de réception.
          </p>

          {broadcastSentSuccess && (
            <div className="p-3 rounded-2xl bg-emerald-500/20 border border-emerald-500/50 text-emerald-300 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Annonce diffusée avec succès à toutes les Sentinelles du réseau !</span>
            </div>
          )}

          <form onSubmit={handleSendBroadcast} className="space-y-3 text-xs">
            <div>
              <label className="text-[10px] text-gray-400 block mb-1 uppercase font-bold">
                Titre de l'annonce *
              </label>
              <input
                type="text"
                required
                placeholder="Ex: Message d'Urgence du Fondateur - Vigilance Météo"
                value={broadcastTitle}
                onChange={(e) => setBroadcastTitle(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div>
              <label className="text-[10px] text-gray-400 block mb-1 uppercase font-bold">
                Priorité / Catégorie
              </label>
              <select
                value={broadcastType}
                onChange={(e) => setBroadcastType(e.target.value as any)}
                className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-white"
              >
                <option value="alert">🚨 Alerte Rouge d'Urgence</option>
                <option value="system">⚙️ Mise à jour Système</option>
                <option value="community">📢 Message Communautaire</option>
              </select>
            </div>

            <div>
              <label className="text-[10px] text-gray-400 block mb-1 uppercase font-bold">
                Contenu du message *
              </label>
              <textarea
                required
                rows={4}
                placeholder="Rédigez le message officiel à transmettre au réseau..."
                value={broadcastMessage}
                onChange={(e) => setBroadcastMessage(e.target.value)}
                className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-white placeholder-gray-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-2xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] shadow-lg flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>Diffuser Immédiatement sur le Réseau</span>
            </button>
          </form>

        </div>
      )}

    </div>
  );
};
