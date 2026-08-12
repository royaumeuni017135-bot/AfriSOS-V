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
  Info,
  Heart,
  Plus,
  Trash2,
  RotateCcw,
  AlertTriangle,
  LogOut,
  LogIn,
  Crown,
  Building2,
  Wallet as WalletIcon
} from 'lucide-react';
import { SentinelleUser, Badge, Incident, FavoritePlace } from '../../types';
import { LEADERBOARD_SENTINELLES } from '../../data/mockData';
import { getStoredIncidents, formatTimeAgo, resetAllDemoData } from '../../utils/storage';
import { FavoriteRepository } from '../../repositories/FavoriteRepository';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { useAuth } from '../../context/AuthContext';
import { SubscriptionPlansModal } from '../SubscriptionPlansModal';
import { getStoredUserPlan } from '../../services/businessService';
import { BUSINESS_PLANS } from '../../config/businessPlans';

interface ProfileViewProps {
  user: SentinelleUser;
  onUserDataChanged?: () => void;
  onOpenFounderDashboard?: () => void;
  onOpenSentinelHub?: () => void;
  onOpenProDashboard?: () => void;
  onOpenWallet?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ user, onUserDataChanged, onOpenFounderDashboard, onOpenSentinelHub, onOpenProDashboard, onOpenWallet }) => {
  const { isGuest, isAuthenticated, signInWithGoogle, signOutUser, triggerAuthRequiredModal } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'badges' | 'favorites' | 'leaderboard' | 'official'>('overview');
  const [leaderTimeframe, setLeaderTimeframe] = useState<'today' | 'week' | 'month' | 'global'>('today');
  const [appliedOfficial, setAppliedOfficial] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);
  const [currentPlan, setCurrentPlan] = useState(getStoredUserPlan());
  const [favorites, setFavorites] = useState<FavoritePlace[]>(FavoriteRepository.getAll());

  // Favorites Form State
  const [showAddFavModal, setShowAddFavModal] = useState(false);
  const [favLabel, setFavLabel] = useState<'Maison' | 'Travail' | 'École' | 'Famille' | 'Autre'>('Maison');
  const [favCustomName, setFavCustomName] = useState('');
  const [favAddress, setFavAddress] = useState('');

  const myIncidents = getStoredIncidents().filter(i => i.authorName === user.name);

  const handleAddFavorite = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      triggerAuthRequiredModal('Connectez-vous pour enregistrer des lieux favoris synchronisés.');
      return;
    }
    if (!favAddress) return;

    const updated = FavoriteRepository.add({
      label: favLabel,
      customName: favCustomName || undefined,
      address: favAddress,
      lat: 5.3489 + (Math.random() * 0.02 - 0.01),
      lng: -4.0271 + (Math.random() * 0.02 - 0.01),
      city: user.city || 'Abidjan',
      alertRadiusKm: 2,
      active: true
    });

    setFavorites(updated);
    setShowAddFavModal(false);
    setFavAddress('');
    setFavCustomName('');
  };

  const handleDeleteFavorite = (id: string) => {
    const updated = FavoriteRepository.delete(id);
    setFavorites(updated);
  };

  const handleResetData = () => {
    resetAllDemoData();
    setShowResetModal(false);
    if (onUserDataChanged) onUserDataChanged();
    window.location.reload();
  };

  return (
    <div className="w-full pb-24 space-y-4 animate-in fade-in duration-200">
      
      {/* 1. Main Profile Banner Card */}
      <div className="p-4 rounded-3xl bg-gradient-to-br from-[#1F190B] via-[#121212] to-[#000000] border border-[#D4AF37]/50 shadow-xl space-y-3 relative overflow-hidden">
        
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
              {user.level}
            </span>
          </div>

          <div className="flex-1">
            <div className="flex items-center justify-between">
              <h1 className="text-lg font-black text-white font-serif">
                {user.name}
              </h1>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40">
                {isGuest ? 'Mode Invité' : `${user.points} XP`}
              </span>
            </div>

            <p className="text-xs text-[#D4AF37] font-bold mt-0.5 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{isGuest ? 'Utilisateur non connecté' : `${user.level} — ${user.badgeTitle}`}</span>
            </p>

            <p className="text-[11px] text-gray-400 flex items-center gap-1 mt-0.5">
              <MapPin className="w-3.5 h-3.5 text-gray-400" />
              <span>{user.district}, {user.city}</span>
            </p>
          </div>
        </div>

        {/* Guest Mode Sign In Banner or Trust Score Gauge */}
        {isGuest ? (
          <div className="p-3.5 rounded-2xl bg-black/60 border border-[#D4AF37]/40 space-y-2">
            <p className="text-xs text-gray-200">
              Connectez-vous avec Google pour enregistrer vos signalements, cumuler des points et débloquer vos badges.
            </p>
            <button
              onClick={signInWithGoogle}
              className="w-full py-2.5 px-3 rounded-xl bg-white text-gray-900 font-extrabold text-xs flex items-center justify-center gap-2 shadow-md hover:bg-gray-100 active:scale-98 transition-all"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
              </svg>
              <span>Se connecter avec Google</span>
            </button>
          </div>
        ) : (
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
              <span>Vos votes et signalements renforcent directement la sécurité régionale.</span>
            </p>
          </div>
        )}

      </div>

      {/* 3 Full-Width Vertical Cards matching screenshot */}
      <div className="space-y-3">
        {/* 1. AfriSOS Business Subscription Card */}
        <div 
          onClick={() => setShowSubModal(true)}
          className="p-4 rounded-3xl bg-gradient-to-r from-[#20190C] via-[#121212] to-[#1A160A] border border-[#D4AF37]/50 shadow-xl flex items-center justify-between cursor-pointer hover:border-[#D4AF37] transition-all group"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] group-hover:scale-105 transition-transform">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-black uppercase text-[#D4AF37] tracking-wider">Abonnement AfriSOS</h2>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40">
                  {BUSINESS_PLANS[currentPlan.planId]?.name || 'Standard'}
                </span>
              </div>
              <p className="text-[11px] text-gray-300">Gérer mon plan Chauffeur, Pro ou Flotte</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-[#D4AF37] group-hover:translate-x-1 transition-transform" />
        </div>

        {/* 2. Wallet AfriSOS Card */}
        <div 
          onClick={() => {
            if (onOpenWallet) onOpenWallet();
          }}
          className="p-4 rounded-3xl bg-gradient-to-r from-[#19150B] via-[#121212] to-[#16140A] border border-[#D4AF37]/40 shadow-xl flex items-center justify-between cursor-pointer hover:border-[#D4AF37] transition-all group"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] group-hover:scale-105 transition-transform">
              <WalletIcon className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-black uppercase text-[#D4AF37] tracking-wider">Wallet AfriSOS & Recharges</h2>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Solde Actif
                </span>
              </div>
              <p className="text-[11px] text-gray-300">Solde, recharges Wave / Mobile & retraits</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-[#D4AF37] group-hover:translate-x-1 transition-transform" />
        </div>

        {/* 3. AfriSOS Pro Workspace Card */}
        <div 
          onClick={() => {
            if (onOpenProDashboard) onOpenProDashboard();
          }}
          className="p-4 rounded-3xl bg-gradient-to-r from-[#19150B] via-[#121212] to-[#16140A] border border-[#D4AF37]/40 shadow-xl flex items-center justify-between cursor-pointer hover:border-[#D4AF37] transition-all group"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37] group-hover:scale-105 transition-transform">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-black uppercase text-[#D4AF37] tracking-wider">Espace Pro & Flottes</h2>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40">
                  Entreprise
                </span>
              </div>
              <p className="text-[11px] text-gray-300">Gérer mes véhicules, membres et statistiques pro</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-[#D4AF37] group-hover:translate-x-1 transition-transform" />
        </div>
      </div>

      {/* 2. Navigation Tabs */}
      <div className="flex p-1 rounded-2xl bg-[#121212] border border-gray-800 text-xs overflow-x-auto no-scrollbar">
        {[
          { id: 'overview', label: 'Aperçu' },
          { id: 'badges', label: 'Badges' },
          { id: 'favorites', label: 'Favoris' },
          { id: 'leaderboard', label: 'Classement' },
          { id: 'official', label: 'Officiel' }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`flex-1 min-w-[65px] py-2 rounded-xl font-bold transition-all text-center whitespace-nowrap ${
              activeTab === tab.id ? 'bg-[#D4AF37] text-black shadow' : 'text-gray-400 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          
          {/* Stats Grid */}
          <div className="grid grid-cols-3 gap-2">
            <div className="p-3 rounded-2xl bg-[#121212] border border-gray-800 text-center">
              <span className="text-xl font-black text-white font-mono block">{user.totalReports}</span>
              <span className="text-[10px] text-gray-400">Signalements</span>
            </div>

            <div className="p-3 rounded-2xl bg-[#121212] border border-gray-800 text-center">
              <span className="text-xl font-black text-[#D4AF37] font-mono block">{user.totalConfirmations}</span>
              <span className="text-[10px] text-gray-400">Confirmations</span>
            </div>

            <div className="p-3 rounded-2xl bg-[#121212] border border-gray-800 text-center">
              <span className="text-xl font-black text-emerald-400 font-mono block">{user.usefulIncidentsCount}</span>
              <span className="text-[10px] text-gray-400">Utiles</span>
            </div>
          </div>

          {/* Level Progression */}
          <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-2">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Niveaux de Sentinelle
            </h3>

            <div className="space-y-1.5 text-xs">
              {[
                { name: 'Nouveau', desc: '0 XP - Première ouverture' },
                { name: 'Observateur', desc: '100 XP - Vigilance active' },
                { name: 'Éclaireur', desc: '300 XP - Confirmateur régulier' },
                { name: 'Sentinelle', desc: '700 XP - Protecteur de quartier' },
                { name: 'Protecteur', desc: '1500 XP - Leader d\'alerte' },
                { name: 'Ambassadeur', desc: '3000 XP - Coordination régionale' },
                { name: 'Héros AfriSOS', desc: '5000 XP - Distinction républicaine' }
              ].map((lvl, idx) => {
                const isCurrent = user.level === lvl.name;
                return (
                  <div 
                    key={idx}
                    className={`p-2 rounded-xl flex items-center justify-between border ${
                      isCurrent 
                        ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-[#D4AF37] font-bold'
                        : 'bg-black/30 border-gray-800 text-gray-400'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span>{isCurrent ? '⭐' : '🔒'}</span>
                      <div>
                        <span className="block text-xs font-bold">{lvl.name}</span>
                        <span className="text-[10px] opacity-80">{lvl.desc}</span>
                      </div>
                    </div>
                    {isCurrent && <span className="text-[9px] bg-[#D4AF37] text-black font-extrabold px-1.5 py-0.5 rounded">ACTUEL</span>}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Settings & Auth Actions */}
          <div className="p-4 rounded-2xl bg-[#121212] border border-gray-800 space-y-2">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Session & Administration
            </h3>

            {onOpenFounderDashboard && (
              <button
                onClick={onOpenFounderDashboard}
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#1F190B] to-[#121212] border border-[#D4AF37] text-[#D4AF37] font-extrabold text-xs flex items-center justify-between shadow-md hover:bg-[#D4AF37] hover:text-black transition-all group"
              >
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-[#D4AF37] group-hover:text-black" />
                  <span className="font-serif tracking-wide font-black">👑 THE THRONE</span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#D4AF37]/20 group-hover:bg-black/20 text-[#D4AF37] group-hover:text-black font-bold">
                  Accéder &gt;
                </span>
              </button>
            )}

            {isAuthenticated ? (
              <button
                onClick={signOutUser}
                className="w-full py-2.5 px-3 rounded-xl bg-gray-800 hover:bg-gray-700 text-gray-200 font-bold text-xs flex items-center justify-center gap-2 transition-all"
              >
                <LogOut className="w-4 h-4 text-[#D4AF37]" />
                <span>Se déconnecter (Retour au Mode Invité)</span>
              </button>
            ) : (
              <button
                onClick={signInWithGoogle}
                className="w-full py-2.5 px-3 rounded-xl bg-white text-gray-900 font-extrabold text-xs flex items-center justify-center gap-2 shadow transition-all"
              >
                <LogIn className="w-4 h-4 text-gray-900" />
                <span>Se connecter avec Google</span>
              </button>
            )}

            <button
              onClick={() => setShowResetModal(true)}
              className="w-full py-2 px-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 font-bold text-xs flex items-center justify-center gap-2 hover:bg-red-500/20"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Réinitialiser les données de démonstration</span>
            </button>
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
                    ? 'bg-gradient-to-b from-[#1A1A1A] to-[#121212] border-[#D4AF37]/40 shadow-md'
                    : 'bg-[#121212] border-gray-800/80 opacity-50 grayscale'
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

      {/* TAB 3: Favorites Management */}
      {activeTab === 'favorites' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-extrabold text-white font-serif">Lieux Favoris & Alertes</h2>
            <button
              onClick={() => {
                if (isGuest) {
                  triggerAuthRequiredModal('Connectez-vous pour enregistrer des lieux favoris.');
                } else {
                  setShowAddFavModal(true);
                }
              }}
              className="text-xs font-bold px-2.5 py-1 rounded-xl bg-[#D4AF37] text-black flex items-center gap-1 hover:bg-[#F3C649]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter Favori</span>
            </button>
          </div>

          <div className="space-y-2">
            {favorites.length === 0 ? (
              <div className="p-8 text-center bg-[#121212] rounded-2xl text-xs text-gray-400">
                Aucun lieu favori enregistré. Ajoutez votre Maison ou Travail !
              </div>
            ) : (
              favorites.map((fav) => (
                <div key={fav.id} className="p-3 rounded-2xl bg-[#121212] border border-gray-800 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#D4AF37]">
                      <Heart className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-white">
                        {fav.customName || fav.label}
                      </h3>
                      <p className="text-[10px] text-gray-400">{fav.address} • Rayon {fav.alertRadiusKm} km</p>
                    </div>
                  </div>

                  <button
                    onClick={() => handleDeleteFavorite(fav.id)}
                    className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/20"
                    title="Supprimer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: Leaderboard */}
      {activeTab === 'leaderboard' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-extrabold text-white font-serif">Classement des Sentinelles</h2>
            
            <div className="flex gap-1 bg-[#121212] p-1 rounded-xl border border-gray-800 text-[10px]">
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
                    : 'bg-[#121212] border-gray-800'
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

      {/* TAB 5: Official Neighborhood Sentinelle */}
      {activeTab === 'official' && (
        <div className="p-4 rounded-3xl bg-[#121212] border border-[#D4AF37]/40 space-y-3 relative overflow-hidden">
          
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[#D4AF37]">
              <ShieldAlert className="w-6 h-6" />
              <h2 className="text-sm font-black text-white font-serif uppercase tracking-wider">
                Sentinelle Officielle de Quartier
              </h2>
            </div>
            
            <span className="text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40">
              Statut de démonstration
            </span>
          </div>

          <p className="text-xs text-gray-300 leading-relaxed">
            Devenez le référent sécurité accrédité pour votre quartier ({user.district}). En tant que Sentinelle Officielle, vos signalements bénéficient d'un coefficient de priorité élevé.
          </p>

          <div className="p-3 rounded-2xl bg-black/40 border border-gray-800 space-y-1 text-xs">
            <span className="font-bold text-[#D4AF37] block">Conditions requises :</span>
            <ul className="space-y-1 text-[11px] text-gray-300 list-disc list-inside">
              <li>Résider dans le quartier {user.district}</li>
              <li>Score de confiance &gt; 85/100 (Actuel : {user.trustScore}/100)</li>
              <li>Au moins 10 signalements utiles confirmés</li>
            </ul>
          </div>

          {onOpenSentinelHub && (
            <button
              onClick={onOpenSentinelHub}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black font-black text-xs shadow-lg hover:brightness-110 transition-all flex items-center justify-center gap-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Ouvrir le Hub Officiel des Sentinelles</span>
            </button>
          )}

          <button
            onClick={() => {
              if (onOpenSentinelHub) {
                onOpenSentinelHub();
              } else if (isGuest) {
                triggerAuthRequiredModal('Connectez-vous pour postuler comme Sentinelle Officielle.');
              } else {
                setAppliedOfficial(true);
              }
            }}
            disabled={appliedOfficial && !onOpenSentinelHub}
            className="w-full py-3 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37] text-[#D4AF37] font-extrabold text-xs hover:bg-[#D4AF37]/30 transition-all disabled:bg-gray-700 disabled:text-gray-400"
          >
            {appliedOfficial ? '✓ Candidature Envoyée (En revue)' : 'Postuler / Gérer mon statut de Sentinelle'}
          </button>
        </div>
      )}

      {/* Modal Add Favorite */}
      {showAddFavModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-[#121212] border border-[#D4AF37] rounded-3xl p-5 space-y-3 text-white">
            <h2 className="text-sm font-extrabold font-serif">Ajouter un Lieu Favori</h2>

            <form onSubmit={handleAddFavorite} className="space-y-3 text-xs">
              <div>
                <label className="text-[10px] text-gray-400 block mb-1">Type de lieu</label>
                <select
                  value={favLabel}
                  onChange={(e) => setFavLabel(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-white"
                >
                  <option value="Maison">Maison</option>
                  <option value="Travail">Travail</option>
                  <option value="École">École</option>
                  <option value="Famille">Famille</option>
                  <option value="Autre">Autre</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] text-gray-400 block mb-1">Nom personnalisé (Optionnel)</label>
                <input
                  type="text"
                  placeholder="Ex: Bureau Plateau"
                  value={favCustomName}
                  onChange={(e) => setFavCustomName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-white placeholder-gray-500"
                />
              </div>

              <div>
                <label className="text-[10px] text-gray-400 block mb-1">Adresse ou Quartier *</label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Boulevard Latrille, Cocody"
                  value={favAddress}
                  onChange={(e) => setFavAddress(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-900 border border-gray-700 text-white placeholder-gray-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddFavModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-bold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-[#121212] border border-red-500 rounded-3xl p-5 space-y-3 text-center text-white">
            <AlertTriangle className="w-10 h-10 text-red-500 mx-auto animate-bounce" />
            <h2 className="text-base font-extrabold font-serif">Réinitialiser les Données ?</h2>
            <p className="text-xs text-gray-300">
              Cette action rétablira les signalements, favoris et notifications de démonstration initiaux.
            </p>

            <div className="flex gap-2 pt-2">
              <button
                onClick={() => setShowResetModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-bold text-xs"
              >
                Annuler
              </button>
              <button
                onClick={handleResetData}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white font-extrabold text-xs hover:bg-red-700"
              >
                Réinitialiser Tout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AfriSOS Brand Identity Footer Card */}
      <div className="p-5 rounded-3xl bg-gradient-to-b from-[#1A1A1A] to-[#121212] border border-[#D4AF37]/30 shadow-lg flex flex-col items-center text-center space-y-3">
        <AfriSOSLogo variant="full" size="md" showTagline={true} />
        <p className="text-[11px] text-gray-400 max-w-xs leading-relaxed">
          Plateforme communautaire africaine d'alerte précoce, de sécurité collaborative et d'intelligence territoriale.
        </p>
        <div className="flex items-center gap-2 pt-1 text-[10px] font-mono text-gray-500">
          <span>AfriSOS v1.0.0</span>
          <span>•</span>
          <span>PWA Certified</span>
          <span>•</span>
          <span className="text-[#D4AF37]">Afrique Unie</span>
        </div>
      </div>

      {/* Subscription Plans Modal */}
      <SubscriptionPlansModal 
        isOpen={showSubModal} 
        onClose={() => setShowSubModal(false)} 
        onPlanChanged={() => setCurrentPlan(getStoredUserPlan())}
      />

    </div>
  );
};
