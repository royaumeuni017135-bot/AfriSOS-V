import React, { useState } from 'react';
import { 
  ShieldCheck, 
  Award, 
  Trophy, 
  Star, 
  CheckCircle2, 
  Clock, 
  MapPin, 
  Users, 
  ChevronRight, 
  ShieldAlert, 
  Flame, 
  Sparkles,
  Info
} from 'lucide-react';
import { SentinelleUser, Badge, Incident } from '../../types';
import { LEADERBOARD_SENTINELLES } from '../../data/mockData';
import { getStoredIncidents, formatTimeAgo } from '../../utils/storage';

interface ProfileViewProps {
  user: SentinelleUser;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ user }) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'badges' | 'leaderboard' | 'official'>('overview');
  const [leaderTimeframe, setLeaderTimeframe] = useState<'today' | 'week' | 'month' | 'global'>('today');
  const [showApplyModal, setShowApplyModal] = useState(false);
  const [appliedOfficial, setAppliedOfficial] = useState(false);

  const myIncidents = getStoredIncidents().filter(i => i.authorName === user.name);

  return (
    <div className="w-full pb-24 space-y-4 animate-in fade-in duration-200">
      
      {/* 1. Main Profile Banner Card */}
      <div className="p-4 rounded-3xl bg-gradient-to-br from-[#1E170A] via-[#141A26] to-[#121824] border border-[#D4AF37]/50 shadow-xl space-y-3 relative overflow-hidden">
        
        {/* Background Decorative Shield */}
        <ShieldCheck className="absolute -right-6 -bottom-6 w-32 h-32 text-[#D4AF37]/5 pointer-events-none" />

        <div className="flex items-center gap-3.5">
          <div className="relative">
            <img 
              src={user.avatar} 
              alt={user.name} 
              className="w-16 h-16 rounded-full object-cover border-2 border-[#D4AF37] shadow-lg shrink-0"
            />
            <span className="absolute -bottom-1 -right-1 bg-[#D4AF37] text-black text-[10px] font-black px-1.5 py-0.2 rounded-full border border-black">
              Niv. 3
            </span>
          </div>

          <div className="flex-1">
            <div className="flex items-center justify-between">
              <h1 className="text-lg font-black text-white font-serif">{user.name}</h1>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40">
                {user.points} Pts
              </span>
            </div>

            <p className="text-xs text-[#D4AF37] font-bold mt-0.5 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{user.level} — {user.badgeTitle}</span>
            </p>

            <p className="text-[11px] text-gray-400 flex items-center gap-1 mt-0.5">
              <MapPin className="w-3.5 h-3.5 text-gray-400" />
              <span>{user.district}, {user.city}</span>
            </p>
          </div>
        </div>

        {/* Trust Score Gauge Bar */}
        <div className="p-3 rounded-2xl bg-black/40 border border-gray-800 space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-gray-300 flex items-center gap-1">
              Score de Confiance Communautaire
            </span>
            <span className="font-black text-emerald-400 font-mono text-sm">{user.trustScore} / 100</span>
          </div>

          {/* Progress bar */}
          <div className="w-full h-2.5 rounded-full bg-gray-800 overflow-hidden p-0.5">
            <div 
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-[#D4AF37] to-emerald-400 transition-all duration-500"
              style={{ width: `${user.trustScore}%` }}
            />
          </div>

          <p className="text-[10px] text-gray-400 flex items-center gap-1">
            <Info className="w-3 h-3 text-[#D4AF37]" />
            <span>Basé sur 14 signalements validés et 48 confirmations communautaires.</span>
          </p>
        </div>

      </div>

      {/* 2. Navigation Tabs */}
      <div className="flex p-1 rounded-2xl bg-[#141A26] border border-gray-800 text-xs">
        <button
          onClick={() => setActiveTab('overview')}
          className={`flex-1 py-2 rounded-xl font-bold transition-all ${
            activeTab === 'overview' ? 'bg-[#D4AF37] text-black shadow' : 'text-gray-400 hover:text-white'
          }`}
        >
          Aperçu
        </button>

        <button
          onClick={() => setActiveTab('badges')}
          className={`flex-1 py-2 rounded-xl font-bold transition-all ${
            activeTab === 'badges' ? 'bg-[#D4AF37] text-black shadow' : 'text-gray-400 hover:text-white'
          }`}
        >
          Badges
        </button>

        <button
          onClick={() => setActiveTab('leaderboard')}
          className={`flex-1 py-2 rounded-xl font-bold transition-all ${
            activeTab === 'leaderboard' ? 'bg-[#D4AF37] text-black shadow' : 'text-gray-400 hover:text-white'
          }`}
        >
          Classement
        </button>

        <button
          onClick={() => setActiveTab('official')}
          className={`flex-1 py-2 rounded-xl font-bold transition-all ${
            activeTab === 'official' ? 'bg-[#D4AF37] text-black shadow' : 'text-gray-400 hover:text-white'
          }`}
        >
          Officiel
        </button>
      </div>

      {/* TAB 1: Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          
          {/* Stats Grid */}
          <div className="grid grid-cols-3 gap-2">
            <div className="p-3 rounded-2xl bg-[#141A26] border border-gray-800 text-center">
              <span className="text-xl font-black text-white font-mono block">{user.totalReports}</span>
              <span className="text-[10px] text-gray-400">Signalements</span>
            </div>

            <div className="p-3 rounded-2xl bg-[#141A26] border border-gray-800 text-center">
              <span className="text-xl font-black text-[#D4AF37] font-mono block">{user.totalConfirmations}</span>
              <span className="text-[10px] text-gray-400">Confirmations</span>
            </div>

            <div className="p-3 rounded-2xl bg-[#141A26] border border-gray-800 text-center">
              <span className="text-xl font-black text-emerald-400 font-mono block">{user.usefulIncidentsCount}</span>
              <span className="text-[10px] text-gray-400">Utiles</span>
            </div>
          </div>

          {/* Level Progression */}
          <div className="p-4 rounded-2xl bg-[#141A26] border border-gray-800 space-y-2">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Niveaux de Sentinelle
            </h3>

            <div className="space-y-1.5 text-xs">
              {[
                { name: 'Nouveau', desc: 'Inscription sur AfriSOS', active: true },
                { name: 'Observateur', desc: '5 confirmations communautaires', active: true },
                { name: 'Éclaireur (Actuel)', desc: '10 signalements validés', active: true, current: true },
                { name: 'Sentinelle', desc: '1500 points requis (En cours 1250/1500)', active: false },
                { name: 'Protecteur', desc: '3000 points & 100 confirmations', active: false },
                { name: 'Ambassadeur', desc: 'Leader régional de sécurité', active: false },
                { name: 'Héros AfriSOS', desc: 'Badge d\'honneur républicain', active: false }
              ].map((lvl, idx) => (
                <div 
                  key={idx}
                  className={`p-2 rounded-xl flex items-center justify-between border ${
                    lvl.current 
                      ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#D4AF37] font-bold'
                      : lvl.active
                      ? 'bg-gray-800/60 border-gray-700 text-gray-200'
                      : 'bg-black/30 border-gray-800 text-gray-500'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span>{lvl.active ? '✅' : '🔒'}</span>
                    <div>
                      <span className="block text-xs font-bold">{lvl.name}</span>
                      <span className="text-[10px] opacity-80">{lvl.desc}</span>
                    </div>
                  </div>
                  {lvl.current && <span className="text-[9px] bg-[#D4AF37] text-black font-extrabold px-1.5 py-0.5 rounded">VOUS</span>}
                </div>
              ))}
            </div>
          </div>

          {/* Personal History */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Historique de vos Signalements ({myIncidents.length})
            </h3>
            {myIncidents.map((inc) => (
              <div key={inc.id} className="p-3 rounded-2xl bg-[#141A26] border border-gray-800 text-xs flex justify-between items-center">
                <div>
                  <h4 className="font-bold text-white">{inc.title}</h4>
                  <p className="text-[10px] text-gray-400">{formatTimeAgo(inc.createdAt)} • {inc.location.addressName}</p>
                </div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400">
                  {inc.confirmationsCount} votes
                </span>
              </div>
            ))}
          </div>

        </div>
      )}

      {/* TAB 2: Badges Gallery */}
      {activeTab === 'badges' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-extrabold text-white font-serif">Badges & Distinctions</h2>
            <span className="text-xs text-[#D4AF37] font-mono font-bold">
              {user.badges.filter(b => b.unlocked).length} / {user.badges.length} Débloqués
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            {user.badges.map((badge) => (
              <div
                key={badge.id}
                className={`p-3.5 rounded-2xl border flex flex-col items-center text-center gap-2 transition-all ${
                  badge.unlocked
                    ? 'bg-gradient-to-b from-[#1C2433] to-[#121824] border-[#D4AF37]/40 shadow-md'
                    : 'bg-[#10141D] border-gray-800/80 opacity-50 grayscale'
                }`}
              >
                <span className="text-3xl p-2 rounded-2xl bg-black/40 border border-gray-800">{badge.icon}</span>
                <div>
                  <h3 className="text-xs font-bold text-white">{badge.name}</h3>
                  <p className="text-[10px] text-gray-400 line-clamp-2 mt-0.5">{badge.description}</p>
                </div>
                <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                  badge.unlocked ? 'bg-emerald-500/20 text-emerald-400' : 'bg-gray-800 text-gray-500'
                }`}>
                  {badge.unlocked ? `Débloqué ${badge.unlockedAt}` : 'Verrouillé'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Leaderboard */}
      {activeTab === 'leaderboard' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-extrabold text-white font-serif">Classement des Sentinelles</h2>
            
            {/* Timeframe pill selector */}
            <div className="flex gap-1 bg-[#141A26] p-1 rounded-xl border border-gray-800 text-[10px]">
              {(['today', 'week', 'month', 'global'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setLeaderTimeframe(t)}
                  className={`px-2 py-0.5 rounded-lg capitalize ${
                    leaderTimeframe === t ? 'bg-[#D4AF37] text-black font-bold' : 'text-gray-400'
                  }`}
                >
                  {t === 'today' ? 'Aujourd\'hui' : t === 'week' ? 'Semaine' : t === 'month' ? 'Mois' : 'Global'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {LEADERBOARD_SENTINELLES.map((sent, index) => (
              <div
                key={sent.id}
                className={`p-3 rounded-2xl border flex items-center justify-between transition-all ${
                  sent.id === user.id
                    ? 'bg-[#D4AF37]/15 border-[#D4AF37] ring-1 ring-[#D4AF37]/30'
                    : 'bg-[#141A26] border-gray-800'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black font-mono ${
                    index === 0 ? 'bg-amber-400 text-black' : index === 1 ? 'bg-slate-300 text-black' : index === 2 ? 'bg-amber-700 text-white' : 'bg-gray-800 text-gray-400'
                  }`}>
                    #{index + 1}
                  </span>

                  <img src={sent.avatar} alt={sent.name} className="w-10 h-10 rounded-full object-cover border border-[#D4AF37]" />

                  <div>
                    <h3 className="text-xs font-bold text-white flex items-center gap-1">
                      {sent.name} {sent.id === user.id && <span className="text-[9px] text-[#D4AF37]">(Vous)</span>}
                    </h3>
                    <p className="text-[10px] text-gray-400">{sent.badgeTitle} • {sent.city}</p>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs font-black text-[#D4AF37] font-mono block">{sent.points} Pts</span>
                  <span className="text-[10px] text-emerald-400 font-bold">{sent.trustScore}/100 Confiance</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: Official Neighborhood Sentinelle */}
      {activeTab === 'official' && (
        <div className="p-4 rounded-3xl bg-[#141A26] border border-[#D4AF37]/40 space-y-3">
          <div className="flex items-center gap-2 text-[#D4AF37]">
            <ShieldAlert className="w-6 h-6" />
            <h2 className="text-sm font-black text-white font-serif uppercase tracking-wider">
              Sentinelle Officielle de Quartier
            </h2>
          </div>

          <p className="text-xs text-gray-300 leading-relaxed">
            Devenez le référent sécurité accrédité pour votre quartier ({user.district}). En tant que Sentinelle Officielle, vos signalements bénéficient d'un coefficient de priorité élevé et vous êtes en contact direct avec les comités locaux de sécurité.
          </p>

          <div className="p-3 rounded-2xl bg-black/40 border border-gray-800 space-y-1 text-xs">
            <span className="font-bold text-[#D4AF37] block">Conditions requises :</span>
            <ul className="space-y-1 text-[11px] text-gray-300 list-disc list-inside">
              <li>Resider dans le quartier {user.district}</li>
              <li>Score de confiance supérieur à 85/100 (Actuel : {user.trustScore}/100)</li>
              <li>Au moins 10 signalements utiles confirmés</li>
            </ul>
          </div>

          <button
            onClick={() => setAppliedOfficial(true)}
            disabled={appliedOfficial}
            className="w-full py-3 rounded-2xl bg-[#D4AF37] text-black font-extrabold text-xs hover:bg-[#F3C649] transition-all disabled:bg-gray-700 disabled:text-gray-400"
          >
            {appliedOfficial ? '✓ Candidature Envoyée (En revue)' : 'Postuler comme Sentinelle Officielle'}
          </button>
        </div>
      )}

    </div>
  );
};
