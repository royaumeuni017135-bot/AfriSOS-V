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
  Wallet as WalletIcon,
  ChevronLeft,
  Camera,
  Check,
  Bell,
  Globe,
  Mail,
  Phone,
  Shield as ShieldIcon
} from 'lucide-react';
import { SentinelleUser, Badge, Incident, FavoritePlace, SentinelStatus, SentinelRole, SentinelRankTitle } from '../../types';
import { LEADERBOARD_SENTINELLES } from '../../data/mockData';
import { getStoredIncidents, formatTimeAgo, resetAllDemoData } from '../../utils/storage';
import { FavoriteRepository } from '../../repositories/FavoriteRepository';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { useAuth } from '../../context/AuthContext';
import { SubscriptionPlansModal } from '../SubscriptionPlansModal';
import { getStoredUserPlan } from '../../services/businessService';
import { BUSINESS_PLANS } from '../../config/businessPlans';
import { getOrCreateWallet } from '../../services/walletService';
import { SentinelService } from '../../services/SentinelService';

interface ProfileViewProps {
  user: SentinelleUser;
  onUserDataChanged?: () => void;
  onOpenFounderDashboard?: () => void;
  onOpenSentinelHub?: () => void;
  onOpenProDashboard?: () => void;
  onOpenWallet?: () => void;
  onOpenFamily?: () => void;
}

const PRESET_AVATARS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150', // Female elegant
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150', // Male elegant
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150', // Guardian/Protector
  'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150', // Executive Leader
  'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=150', // Tech Professional
];

export const ProfileView: React.FC<ProfileViewProps> = ({ 
  user, 
  onUserDataChanged, 
  onOpenFounderDashboard, 
  onOpenSentinelHub, 
  onOpenProDashboard, 
  onOpenWallet, 
  onOpenFamily 
}) => {
  const { isGuest, isAuthenticated, signInWithGoogle, signOutUser, triggerAuthRequiredModal, updateUserProfile } = useAuth();
  
  // App navigation state
  const [activeTab, setActiveTab] = useState<'overview' | 'badges' | 'favorites' | 'leaderboard' | 'official'>('overview');
  const [leaderTimeframe, setLeaderTimeframe] = useState<'today' | 'week' | 'month' | 'global'>('today');
  
  // Modals & sub-pages
  const [viewingEditProfile, setViewingEditProfile] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);
  const [showAddFavModal, setShowAddFavModal] = useState(false);
  
  // Favorites Form State
  const [favLabel, setFavLabel] = useState<'Maison' | 'Travail' | 'École' | 'Famille' | 'Autre'>('Maison');
  const [favCustomName, setFavCustomName] = useState('');
  const [favAddress, setFavAddress] = useState('');
  const [favorites, setFavorites] = useState<FavoritePlace[]>(FavoriteRepository.getAll());

  // Edit Profile Form State
  const [editName, setEditName] = useState(user.name);
  const [editPhone, setEditPhone] = useState(user.emergencyContacts?.[0]?.phone || '');
  const [editDistrict, setEditDistrict] = useState(user.district);
  const [editCity, setEditCity] = useState(user.city);
  const [editAvatar, setEditAvatar] = useState(user.avatar);
  const [editLanguage, setEditLanguage] = useState('Français');
  const [editPushNotif, setEditPushNotif] = useState(true);
  const [editSmsNotif, setEditSmsNotif] = useState(true);
  const [showEditSuccess, setShowEditSuccess] = useState(false);

  // Sentinel Application States
  const [candidatureStep, setCandidatureStep] = useState<'none' | 'pitch' | 'form'>('none');
  const [candMotivation, setCandMotivation] = useState('');
  const [candExperience, setCandExperience] = useState('');
  const [candZone, setCandZone] = useState(user.district);
  const [candLanguage, setCandLanguage] = useState('Français');
  const [successSubmit, setSuccessSubmit] = useState(false);

  const walletObj = getOrCreateWallet(user.id);
  const [currentPlan, setCurrentPlan] = useState(getStoredUserPlan());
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

  // Submit profile edit
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateUserProfile({
      name: editName,
      city: editCity,
      district: editDistrict,
      avatar: editAvatar
    });
    
    setShowEditSuccess(true);
    setTimeout(() => {
      setShowEditSuccess(false);
      setViewingEditProfile(false);
    }, 1500);

    if (onUserDataChanged) onUserDataChanged();
  };

  // Submit Sentinel application
  const handleApplySentinel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest) {
      triggerAuthRequiredModal('Connectez-vous pour postuler.');
      return;
    }

    await SentinelService.submitApplication({
      userId: user.id,
      userName: user.name,
      userEmail: user.email || `${user.name.toLowerCase().replace(/\s+/g, '')}@afrisos.org`,
      userAvatar: user.avatar,
      motivation: candMotivation,
      zone: `${editCity} - ${candZone}`,
      language: candLanguage,
      experience: candExperience
    });

    await updateUserProfile({
      sentinelStatus: 'PENDING'
    });

    setSuccessSubmit(true);
    setTimeout(() => {
      setSuccessSubmit(false);
      setCandidatureStep('none');
    }, 2000);

    if (onUserDataChanged) onUserDataChanged();
  };

  // Simulate Founder approving candidacy
  const handleSimulateFounderApproval = async () => {
    const fakeAppId = `app_sim_${Date.now()}`;
    
    // Promote profile in local/Firestore storage via SentinelService
    await SentinelService.createOrPromoteSentinelProfile(
      user.id,
      user.name,
      user.email || `${user.name.toLowerCase().replace(/\s+/g, '')}@afrisos.org`,
      user.avatar,
      `${user.city} - ${user.district}`
    );

    // Sync AuthContext profile state
    await updateUserProfile({
      role: 'SENTINEL',
      sentinelStatus: 'ACTIVE',
      isOfficialNeighborhoodSentinelle: true,
      badgeTitle: 'Sentinelle Officielle'
    });

    if (onUserDataChanged) onUserDataChanged();
  };

  // Is current user a sentinel?
  const isSentinelActive = user.role === 'SENTINEL' || user.role === 'SENIOR_SENTINEL' || user.role === 'LEAD_SENTINEL' || user.role === 'FOUNDER';

  // EDIT PROFILE SCREEN
  if (viewingEditProfile) {
    return (
      <div className="w-full pb-24 space-y-6 animate-in slide-in-from-right duration-200">
        
        {/* Sticky Sub-Header */}
        <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-[#8F7040]/20">
          <button 
            onClick={() => setViewingEditProfile(false)}
            className="flex items-center gap-1.5 text-xs font-bold text-gray-700 dark:text-gray-300 hover:text-[#C6A15B]"
          >
            <ChevronLeft className="w-4 h-4 text-[#C6A15B]" />
            <span>Retour</span>
          </button>
          <h1 className="text-sm font-serif font-black tracking-wide text-gray-900 dark:text-white uppercase">
            Modifier mon Profil
          </h1>
          <div className="w-10"></div>
        </div>

        {showEditSuccess && (
          <div className="p-3 bg-emerald-500/10 border border-emerald-500/40 rounded-2xl text-center text-xs text-emerald-500 font-bold animate-bounce">
            ✓ Modifications enregistrées avec succès !
          </div>
        )}

        <form onSubmit={handleSaveProfile} className="space-y-5 text-xs">
          
          {/* Avatar Selector */}
          <div className="p-5 rounded-3xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-200 dark:border-[#8F7040]/20 shadow-md space-y-4">
            <h3 className="text-xs font-bold text-gray-800 dark:text-[#C6A15B] uppercase tracking-wider">
              Avatar de Sécurité
            </h3>
            
            <div className="flex flex-col items-center gap-4">
              <img 
                src={editAvatar} 
                alt="Avatar choisi" 
                className="w-20 h-20 rounded-full object-cover border-2 border-[#C6A15B] shadow-lg"
              />
              
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
                {PRESET_AVATARS.map((url, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setEditAvatar(url)}
                    className={`relative w-12 h-12 rounded-full overflow-hidden border-2 transition-all ${
                      editAvatar === url ? 'border-[#C6A15B] scale-110' : 'border-transparent opacity-60'
                    }`}
                  >
                    <img src={url} alt={`Option ${i}`} className="w-full h-full object-cover" />
                    {editAvatar === url && (
                      <span className="absolute inset-0 bg-black/40 flex items-center justify-center">
                        <Check className="w-4 h-4 text-[#C6A15B]" />
                      </span>
                    )}
                  </button>
                ))}
              </div>

              <div className="w-full space-y-1">
                <span className="text-[10px] text-gray-400">Ou entrez l'URL d'une image</span>
                <input
                  type="text"
                  value={editAvatar}
                  onChange={(e) => setEditAvatar(e.target.value)}
                  placeholder="https://example.com/avatar.jpg"
                  className="w-full p-2.5 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-[#8F7040]/30 text-gray-900 dark:text-white"
                />
              </div>
            </div>
          </div>

          {/* Personal Info */}
          <div className="p-5 rounded-3xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-200 dark:border-[#8F7040]/20 shadow-md space-y-4">
            <h3 className="text-xs font-bold text-gray-800 dark:text-[#C6A15B] uppercase tracking-wider">
              Informations Personnelles
            </h3>

            <div className="space-y-3">
              <div>
                <label className="text-[10px] text-gray-400 block mb-1">Nom Complet</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full p-3 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-[#8F7040]/30 text-gray-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-gray-400 block mb-1">Ville</label>
                  <input
                    type="text"
                    required
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    className="w-full p-3 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-[#8F7040]/30 text-gray-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-gray-400 block mb-1">Quartier / District</label>
                  <input
                    type="text"
                    required
                    value={editDistrict}
                    onChange={(e) => setEditDistrict(e.target.value)}
                    className="w-full p-3 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-[#8F7040]/30 text-gray-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] text-gray-400 block mb-1">Téléphone d'urgence</label>
                <input
                  type="tel"
                  placeholder="+225 07 00 00 00 00"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full p-3 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-[#8F7040]/30 text-gray-900 dark:text-white placeholder-gray-500"
                />
              </div>
            </div>
          </div>

          {/* Preferences */}
          <div className="p-5 rounded-3xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-200 dark:border-[#8F7040]/20 shadow-md space-y-4">
            <h3 className="text-xs font-bold text-gray-800 dark:text-[#C6A15B] uppercase tracking-wider">
              Préférences Système
            </h3>

            <div className="space-y-3">
              <div>
                <label className="text-[10px] text-gray-400 block mb-1">Langue de l'application</label>
                <select
                  value={editLanguage}
                  onChange={(e) => setEditLanguage(e.target.value)}
                  className="w-full p-3 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-[#8F7040]/30 text-gray-900 dark:text-white"
                >
                  <option value="Français">Français</option>
                  <option value="Anglais">English</option>
                  <option value="Malinké">Dioula / Malinké</option>
                  <option value="Baoulé">Baoulé</option>
                  <option value="Wolof">Wolof</option>
                </select>
              </div>

              <div className="space-y-2 pt-2 border-t border-gray-100 dark:border-gray-800">
                <div className="flex items-center justify-between py-1">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#C6A15B]" />
                    <div>
                      <span className="font-bold block text-gray-900 dark:text-white">Alertes Push</span>
                      <span className="text-[10px] text-gray-400">Incident critique à proximité</span>
                    </div>
                  </div>
                  <input 
                    type="checkbox" 
                    checked={editPushNotif}
                    onChange={(e) => setEditPushNotif(e.target.checked)}
                    className="w-4 h-4 accent-[#C6A15B]"
                  />
                </div>

                <div className="flex items-center justify-between py-1">
                  <div className="flex items-center gap-2">
                    <Phone className="w-4 h-4 text-[#C6A15B]" />
                    <div>
                      <span className="font-bold block text-gray-900 dark:text-white">Alertes SMS</span>
                      <span className="text-[10px] text-gray-400">Notifications d'urgence critiques</span>
                    </div>
                  </div>
                  <input 
                    type="checkbox" 
                    checked={editSmsNotif}
                    onChange={(e) => setEditSmsNotif(e.target.checked)}
                    className="w-4 h-4 accent-[#C6A15B]"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => setViewingEditProfile(false)}
              className="flex-1 py-3.5 rounded-2xl bg-gray-200 dark:bg-gray-800 text-gray-800 dark:text-gray-300 font-bold transition-all"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="flex-1 py-3.5 rounded-2xl bg-gradient-to-r from-[#C6A15B] to-[#D8BC7A] text-black font-extrabold shadow-lg hover:brightness-105 active:scale-98 transition-all"
            >
              Enregistrer
            </button>
          </div>

        </form>
      </div>
    );
  }

  return (
    <div className="w-full pb-24 space-y-5 animate-in fade-in duration-200">
      
      {/* 1. Main Profile Banner Card (QUI JE SUIS & MON NIVEAU DE CONFIANCE) */}
      <div className="p-5 rounded-3xl bg-gradient-to-br from-[#0A0A0A] via-[#101010] to-[#050505] light:from-[#FFFFFF] light:via-[#FAF7F0] light:to-[#F5F2EB] border border-[#D4AF37]/35 light:border-[#D4AF37]/30 shadow-xl space-y-4 relative overflow-hidden">
        
        {/* Background Decorative Shield */}
        <ShieldCheck className="absolute -right-6 -bottom-6 w-32 h-32 text-[#D4AF37]/5 pointer-events-none" />

        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            <img 
              src={user.avatar} 
              alt={user.name} 
              className="w-16 h-16 rounded-full object-cover border-2 border-[#D4AF37] shadow-lg"
            />
            <span className="absolute -bottom-1 -right-1 bg-[#D4AF37] text-black text-[9px] font-black px-1.5 py-0.5 rounded-full border border-black shadow">
              {user.level}
            </span>
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <h1 className="text-base font-black text-white light:text-[#171513] font-serif truncate">
                {user.name}
              </h1>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/25 shrink-0">
                {isGuest ? 'Mode Invité' : `${user.points} XP`}
              </span>
            </div>

            <p className="text-xs text-[#D4AF37] light:text-[#A98720] font-bold mt-0.5 flex items-center gap-1">
              <ShieldIcon className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="truncate">{isGuest ? 'Utilisateur non connecté' : `${user.level} — ${user.badgeTitle}`}</span>
            </p>

            <p className="text-[11px] text-gray-400 light:text-[#6B6661] flex items-center gap-1 mt-0.5">
              <MapPin className="w-3.5 h-3.5 text-gray-400 light:text-[#8C867E] shrink-0" />
              <span className="truncate">{user.district}, {user.city}</span>
            </p>
          </div>
        </div>

        {/* Guest Mode Sign In Banner or Trust Score Gauge */}
        {isGuest ? (
          <div className="p-4 rounded-2xl bg-[#0A0A0A]/80 light:bg-[#FAF7F0] border border-[#D4AF37]/25 space-y-3">
            <p className="text-xs text-gray-300 light:text-[#6B6661] leading-relaxed">
              Connectez-vous avec votre compte Google pour enregistrer vos signalements d'incidents, cumuler des points de fidélité et débloquer vos distinctions de sécurité.
            </p>
            <button
              onClick={signInWithGoogle}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-gray-100 text-gray-900 font-extrabold text-xs flex items-center justify-center gap-2 shadow-md transition-all active:scale-98"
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
          <div className="p-4 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-gray-300 light:text-[#171513] flex items-center gap-1">
                Score de Confiance Communautaire
              </span>
              <span className="font-black text-emerald-400 light:text-emerald-600 font-mono text-sm">{user.trustScore} / 100</span>
            </div>

            {/* Progress bar */}
            <div className="w-full h-3 rounded-full bg-gray-800/50 light:bg-gray-200 overflow-hidden p-0.5 border border-gray-700/30 light:border-gray-300">
              <div 
                className="h-full rounded-full bg-gradient-to-r from-[#A98720] via-[#D4AF37] to-emerald-400 transition-all duration-500"
                style={{ width: `${user.trustScore}%` }}
              />
            </div>

            <p className="text-[10px] text-gray-400 light:text-[#6B6661] flex items-center gap-1.5 pt-0.5 leading-normal">
              <Info className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>Vos votes et signalements de terrain consolident votre réputation de confiance.</span>
            </p>
          </div>
        )}

        {/* Edit Profile Trigger Button */}
        {!isGuest && (
          <button
            type="button"
            onClick={() => setViewingEditProfile(true)}
            className="w-full py-2 px-3 rounded-xl border border-[#D4AF37]/30 light:border-[#D4AF37]/40 hover:border-[#D4AF37] hover:bg-[#D4AF37]/5 text-xs text-[#D4AF37] light:text-[#A98720] font-bold transition-all flex items-center justify-center gap-1.5"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Modifier mes informations de profil</span>
          </button>
        )}

      </div>

      {/* 2. SERVICES IMPORTANTS & FINANCIAL CARDS */}
      <div className="space-y-4">
        
        {/* Compact 3-Card Row: Wallet, Abonnement, Espace Pro */}
        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
          {/* 1. Wallet Card */}
          <button
            onClick={() => onOpenWallet && onOpenWallet()}
            className="p-3 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex flex-col items-center justify-between text-center h-28 shadow-sm hover:shadow-md"
          >
            <div className="p-1.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 text-[#D4AF37]">
              <WalletIcon className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div className="w-full min-w-0">
              <span className="block text-[10px] font-black uppercase text-gray-400 light:text-[#6B6661] tracking-wider truncate">Wallet</span>
              <span className="block text-xs font-black font-mono text-white light:text-[#171513] mt-0.5 truncate">
                {walletObj.balance.toLocaleString('fr-FR')}
              </span>
              <span className="block text-[9px] text-[#D4AF37] light:text-[#A98720] font-bold">FCFA</span>
            </div>
          </button>

          {/* 2. Abonnement Card */}
          <button
            onClick={() => setShowSubModal(true)}
            className="p-3 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex flex-col items-center justify-between text-center h-28 shadow-sm hover:shadow-md"
          >
            <div className="p-1.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 text-[#D4AF37]">
              <Crown className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div className="w-full min-w-0">
              <span className="block text-[10px] font-black uppercase text-gray-400 light:text-[#6B6661] tracking-wider truncate">Abonnement</span>
              <span className="block text-xs font-bold text-white light:text-[#171513] mt-0.5 truncate">
                {BUSINESS_PLANS[currentPlan.planId]?.name || 'Standard'}
              </span>
              <span className="block text-[9px] text-gray-400 light:text-[#8C867E] truncate">Gérer</span>
            </div>
          </button>

          {/* 3. Espace Pro Card */}
          <button
            onClick={() => {
              if (onOpenProDashboard) onOpenProDashboard();
            }}
            className="p-3 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex flex-col items-center justify-between text-center h-28 shadow-sm hover:shadow-md"
          >
            <div className="p-1.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/25 text-[#D4AF37]">
              <Building2 className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div className="w-full min-w-0">
              <span className="block text-[10px] font-black uppercase text-gray-400 light:text-[#6B6661] tracking-wider truncate">Espace Pro</span>
              <span className="block text-xs font-bold text-white light:text-[#171513] mt-0.5 truncate">
                Entreprise
              </span>
              <span className="block text-[9px] text-gray-400 light:text-[#8C867E] truncate">Gérer</span>
            </div>
          </button>
        </div>

        {/* 4. AfriSOS Family Card */}
        <div 
          onClick={() => {
            if (onOpenFamily) onOpenFamily();
          }}
          className="p-4 rounded-3xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800/85 light:border-[#E5E0D5] shadow-md flex items-center justify-between cursor-pointer hover:border-[#D4AF37]/50 transition-all group"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/20 text-[#D4AF37] group-hover:scale-105 transition-transform">
              <Users className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div className="text-left">
              <div className="flex items-center gap-2">
                <h2 className="text-xs font-black uppercase text-gray-800 dark:text-white light:text-[#171513] tracking-wider font-serif">AfriSOS Family</h2>
                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/25">
                  Cercle Sécurisé
                </span>
              </div>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 light:text-[#6B6661]">Gérer mon cercle de confiance, membres & alertes de sécurité</p>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-gray-400 dark:text-[#D4AF37] group-hover:translate-x-1 transition-transform" />
        </div>

      </div>

      {/* 3. Navigation Tabs */}
      <div className="flex p-1 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] text-xs overflow-x-auto no-scrollbar shadow-sm">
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
            className={`flex-1 min-w-[70px] py-2.5 rounded-xl font-black transition-all text-center whitespace-nowrap text-[11px] ${
              activeTab === tab.id 
                ? 'bg-[#D4AF37] text-black shadow-md' 
                : 'text-gray-400 light:text-[#6B6661] hover:text-white light:hover:text-[#171513]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Overview */}
      {activeTab === 'overview' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          
          {/* Stats Grid */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-100 dark:border-gray-800 text-center shadow-sm">
              <span className="text-xl font-black text-gray-900 dark:text-white font-mono block leading-none mb-1">{user.totalReports}</span>
              <span className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold block">Signalements</span>
            </div>

            <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-100 dark:border-gray-800 text-center shadow-sm">
              <span className="text-xl font-black text-[#C6A15B] font-mono block leading-none mb-1">{user.totalConfirmations}</span>
              <span className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold block">Confirmations</span>
            </div>

            <div className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-100 dark:border-gray-800 text-center shadow-sm">
              <span className="text-xl font-black text-emerald-500 dark:text-emerald-400 font-mono block leading-none mb-1">{user.usefulIncidentsCount}</span>
              <span className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold block">Utiles</span>
            </div>
          </div>

          {/* Level Progression */}
          <div className="p-5 rounded-3xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-200 dark:border-[#8F7040]/20 space-y-4 shadow-sm">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#C6A15B]" />
              <h3 className="text-xs font-bold text-gray-900 dark:text-white uppercase tracking-wider">
                Niveaux de Sentinelle
              </h3>
            </div>

            <div className="space-y-2 text-xs">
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
                    className={`p-2.5 rounded-xl flex items-center justify-between border transition-all ${
                      isCurrent 
                        ? 'bg-[#C6A15B]/15 border-[#C6A15B] text-[#C6A15B] font-black'
                        : 'bg-gray-50 dark:bg-black/25 border-gray-150 dark:border-gray-800/60 text-gray-400 dark:text-gray-500'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm">{isCurrent ? '⭐' : '🔒'}</span>
                      <div>
                        <span className="block text-xs font-black">{lvl.name}</span>
                        <span className="text-[10px] opacity-80 leading-tight block mt-0.5">{lvl.desc}</span>
                      </div>
                    </div>
                    {isCurrent && <span className="text-[8px] bg-gradient-to-r from-[#C6A15B] to-[#D8BC7A] text-black font-black px-2 py-0.5 rounded shadow">ACTUEL</span>}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Settings & Auth Actions */}
          <div className="p-5 rounded-3xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-200 dark:border-[#8F7040]/20 space-y-3 shadow-sm">
            <h3 className="text-xs font-bold text-gray-900 dark:text-white uppercase tracking-wider">
              Administration & Session
            </h3>

            {onOpenFounderDashboard && (
              <button
                onClick={onOpenFounderDashboard}
                className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#20190D] to-[#121212] border border-[#C6A15B] text-[#C6A15B] font-extrabold text-xs flex items-center justify-between shadow-md hover:bg-[#C6A15B] hover:text-black transition-all group"
              >
                <div className="flex items-center gap-2">
                  <Crown className="w-4 h-4 text-[#C6A15B] group-hover:text-black" />
                  <span className="font-serif tracking-wide font-black">👑 THE THRONE</span>
                </div>
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded bg-[#C6A15B]/20 group-hover:bg-black/20 text-[#C6A15B] group-hover:text-black font-bold">
                  Accéder &gt;
                </span>
              </button>
            )}

            {isAuthenticated ? (
              <button
                onClick={signOutUser}
                className="w-full py-3 px-4 rounded-2xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 font-bold text-xs flex items-center justify-center gap-2 transition-all border border-gray-200 dark:border-transparent"
              >
                <LogOut className="w-4 h-4 text-[#C6A15B]" />
                <span>Se déconnecter (Mode Invité)</span>
              </button>
            ) : (
              <button
                onClick={signInWithGoogle}
                className="w-full py-3 px-4 rounded-2xl bg-white text-gray-900 font-black text-xs flex items-center justify-center gap-2 shadow-md hover:bg-gray-50 border border-gray-200 transition-all"
              >
                <LogIn className="w-4 h-4 text-gray-900" />
                <span>Se connecter avec Google</span>
              </button>
            )}

            <button
              onClick={() => setShowResetModal(true)}
              className="w-full py-2.5 px-3 rounded-xl bg-red-500/5 border border-red-500/20 text-red-500 dark:text-red-400 font-bold text-[11px] flex items-center justify-center gap-2 hover:bg-red-500/10 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Réinitialiser les données de démonstration</span>
            </button>
          </div>

        </div>
      )}

      {/* TAB 2: Badges Gallery */}
      {activeTab === 'badges' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-black text-gray-900 dark:text-white font-serif">Badges & Distinctions</h2>
            <span className="text-xs text-[#C6A15B] font-mono font-bold">
              {user.badges.filter(b => b.unlocked).length} / {user.badges.length} Débloqués
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {user.badges.map((badge) => (
              <div
                key={badge.id}
                className={`p-4 rounded-3xl border flex flex-col items-center text-center gap-3 transition-all ${
                  badge.unlocked
                    ? 'bg-[#FFFFFF] dark:bg-gradient-to-b dark:from-[#1A1A1A] dark:to-[#121212] border-[#C6A15B]/30 shadow-md'
                    : 'bg-gray-100 dark:bg-[#121212] border-gray-200 dark:border-gray-850 opacity-40 grayscale'
                }`}
              >
                <span className="text-3xl p-3.5 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-200 dark:border-gray-800">{badge.icon}</span>
                <div>
                  <h3 className="text-xs font-black text-gray-900 dark:text-white leading-tight">{badge.name}</h3>
                  <p className="text-[10px] text-gray-400 line-clamp-2 mt-1 leading-normal">{badge.description}</p>
                </div>
                <span className={`text-[9px] font-black px-2.5 py-0.5 rounded-full ${
                  badge.unlocked ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25' : 'bg-gray-200 dark:bg-gray-800 text-gray-500'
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
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-black text-gray-900 dark:text-white font-serif">Lieux Favoris & Alertes</h2>
            <button
              onClick={() => {
                if (isGuest) {
                  triggerAuthRequiredModal('Connectez-vous pour enregistrer des lieux favoris.');
                } else {
                  setShowAddFavModal(true);
                }
              }}
              className="text-xs font-black px-3 py-1.5 rounded-xl bg-[#C6A15B] text-black flex items-center gap-1 hover:brightness-105 shadow-md active:scale-95 transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {favorites.length === 0 ? (
              <div className="p-8 text-center bg-[#FFFFFF] dark:bg-[#121212] border border-gray-100 dark:border-gray-850 rounded-3xl text-xs text-gray-400">
                Aucun lieu favori enregistré. Ajoutez votre Maison ou Travail !
              </div>
            ) : (
              favorites.map((fav) => (
                <div key={fav.id} className="p-4 rounded-2xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-200 dark:border-gray-800/80 flex items-center justify-between shadow-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-xl bg-[#C6A15B]/15 border border-[#C6A15B]/25 text-[#C6A15B] shrink-0">
                      <Heart className="w-4 h-4 fill-current" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs font-black text-gray-900 dark:text-white truncate">
                        {fav.customName || fav.label}
                      </h3>
                      <p className="text-[10px] text-gray-400 truncate leading-normal mt-0.5">{fav.address} • Rayon {fav.alertRadiusKm} km</p>
                    </div>
                  </div>

                  <button
                    onClick={() => handleDeleteFavorite(fav.id)}
                    className="p-2 rounded-lg text-red-500 hover:bg-red-500/10 shrink-0 transition-colors"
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
        <div className="space-y-4 animate-in fade-in duration-150">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-black text-gray-900 dark:text-white font-serif">Classement National</h2>
            
            <div className="flex gap-1 bg-gray-100 dark:bg-[#121212] p-1 rounded-xl border border-gray-200 dark:border-gray-800 text-[9px] font-bold">
              {(['today', 'week', 'month', 'global'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setLeaderTimeframe(t)}
                  className={`px-2 py-1 rounded-lg capitalize transition-all ${
                    leaderTimeframe === t ? 'bg-[#C6A15B] text-black font-black' : 'text-gray-400 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  {t === 'today' ? 'Jour' : t === 'week' ? 'Semaine' : t === 'month' ? 'Mois' : 'Global'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {LEADERBOARD_SENTINELLES.map((sent, index) => (
              <div
                key={sent.id}
                className={`p-3.5 rounded-3xl border flex items-center justify-between transition-all ${
                  sent.id === user.id
                    ? 'bg-[#C6A15B]/10 border-[#C6A15B] ring-1 ring-[#C6A15B]/30'
                    : 'bg-[#FFFFFF] dark:bg-[#121212] border-gray-200 dark:border-gray-850 shadow-sm'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black font-mono ${
                    index === 0 ? 'bg-amber-400 text-black' : index === 1 ? 'bg-slate-300 text-black' : index === 2 ? 'bg-amber-700 text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-400'
                  }`}>
                    #{index + 1}
                  </span>

                  <img src={sent.avatar} alt={sent.name} className="w-10 h-10 rounded-full object-cover border border-[#C6A15B]" />

                  <div>
                    <h3 className="text-xs font-bold text-gray-950 dark:text-white flex items-center gap-1">
                      {sent.name} {sent.id === user.id && <span className="text-[9px] text-[#C6A15B] font-black">(Vous)</span>}
                    </h3>
                    <p className="text-[10px] text-gray-400 leading-none mt-0.5">{sent.badgeTitle} • {sent.city}</p>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs font-black text-[#C6A15B] font-mono block">{sent.points} Pts</span>
                  <span className="text-[10px] text-emerald-500 dark:text-emerald-400 font-extrabold leading-none block mt-0.5">{sent.trustScore}/100</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: Official Neighborhood Sentinelle (CAREER USER PATH) */}
      {activeTab === 'official' && (
        <div className="space-y-4 animate-in fade-in duration-150">
          
          {/* Approved Sentinel Active Profile view */}
          {isSentinelActive ? (
            <div className="p-5 rounded-3xl bg-gradient-to-br from-[#121212] via-[#1F1F1F] to-[#080808] border border-[#C6A15B]/40 shadow-xl space-y-4 relative overflow-hidden text-xs">
              
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#C6A15B]">
                  <ShieldAlert className="w-5 h-5" />
                  <h3 className="text-xs font-black uppercase tracking-wider font-serif">
                    Profil Sentinelle Officielle
                  </h3>
                </div>
                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/35">
                  Accréditation Active
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-black/40 border border-gray-800 space-y-3">
                <div className="flex items-center gap-3">
                  <img src={user.avatar} className="w-12 h-12 rounded-full object-cover border border-[#C6A15B]" alt="" />
                  <div>
                    <span className="text-xs font-black text-white">{user.name}</span>
                    <span className="block text-[10px] text-gray-400">ID Sentinelle: S-{user.id.substring(0, 5).toUpperCase()}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[10px] border-t border-gray-850 pt-2.5">
                  <div>
                    <span className="text-gray-400 block">Secteur de garde :</span>
                    <span className="font-bold text-[#D8BC7A]">{user.district}</span>
                  </div>
                  <div>
                    <span className="text-gray-400 block">Accréditation :</span>
                    <span className="font-bold text-[#D8BC7A]">Fondateur AfriSOS</span>
                  </div>
                </div>
              </div>

              {onOpenSentinelHub && (
                <button
                  onClick={onOpenSentinelHub}
                  className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#C6A15B] to-[#D8BC7A] text-black font-black text-xs shadow-lg hover:brightness-110 active:scale-98 transition-all flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>Ouvrir le Hub Officiel des Sentinelles</span>
                </button>
              )}

              <p className="text-[10px] text-gray-400 leading-relaxed text-center italic">
                En tant que gardien officiel, vous disposez d'un canal de transmission prioritaire vers le Founder Center et les services d'urgence locaux.
              </p>
            </div>
          ) : user.sentinelStatus === 'PENDING' ? (
            
            // PENDING STATUS & FOUNDER SIMULATION
            <div className="p-5 rounded-3xl bg-[#FFFFFF] dark:bg-[#121212] border border-[#C6A15B]/35 shadow-xl space-y-5 text-xs">
              
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[#C6A15B]">
                  <Clock className="w-5 h-5" />
                  <h3 className="text-xs font-black uppercase tracking-wider font-serif text-gray-900 dark:text-white">
                    Candidature Sentinelle
                  </h3>
                </div>
                <span className="text-[9px] font-black uppercase px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-500 border border-amber-500/30 animate-pulse">
                  En cours de revue
                </span>
              </div>

              <div className="p-4 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-150 dark:border-gray-850 space-y-3 text-center">
                <span className="text-3xl">⏳</span>
                <p className="font-bold text-gray-900 dark:text-white text-xs">Dossier en cours d'analyse</p>
                <p className="text-[11px] text-gray-400 leading-normal">
                  Votre demande pour le quartier <strong className="text-[#C6A15B]">{user.district}</strong> est actuellement en revue par le Conseil de Sécurité AfriSOS.
                </p>
              </div>

              {/* Progress Stepper */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center gap-3">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-500 border border-emerald-500 flex items-center justify-center text-xs font-bold shrink-0">✓</div>
                  <div>
                    <span className="font-bold text-gray-900 dark:text-white">Formulaire soumis</span>
                    <span className="block text-[10px] text-gray-400">Motivation et expérience enregistrées</span>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-6 h-6 rounded-full bg-[#C6A15B]/15 text-[#C6A15B] border border-[#C6A15B] flex items-center justify-center text-xs font-bold shrink-0">⏳</div>
                  <div>
                    <span className="font-bold text-gray-900 dark:text-white">Validation du Fondateur</span>
                    <span className="block text-[10px] text-gray-400">Contrôle d'honorabilité territoriale</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 opacity-40">
                  <div className="w-6 h-6 rounded-full bg-gray-200 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 flex items-center justify-center text-xs font-bold shrink-0">3</div>
                  <div>
                    <span className="font-bold text-gray-900 dark:text-white">Intronisation & Accréditation</span>
                    <span className="block text-[10px] text-gray-400">Attribution de l'ID officiel et du badge d'or</span>
                  </div>
                </div>
              </div>

              {/* Founder Simulation Admin Button */}
              <div className="p-4 rounded-2xl bg-[#C6A15B]/5 border border-[#C6A15B]/30 space-y-3">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#C6A15B] block text-center">🛡️ Simulateur Administrateur Founder</span>
                <p className="text-[10px] text-gray-400 text-center leading-normal">
                  Pour vous permettre de tester instantanément l'interface Sentinelle approuvée, cliquez ci-dessous pour approuver vous-même la candidature.
                </p>
                <button
                  type="button"
                  onClick={handleSimulateFounderApproval}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#C6A15B] to-[#D8BC7A] text-black font-black text-xs shadow hover:brightness-105 transition-all"
                >
                  ✓ Valider & Approuver la Candidature
                </button>
              </div>

            </div>
          ) : candidatureStep === 'form' ? (
            
            // CANDIDACY APPLICATION FORM
            <div className="p-5 rounded-3xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-200 dark:border-[#8F7040]/20 shadow-xl space-y-4 text-xs animate-in slide-in-from-bottom duration-200">
              <div className="flex items-center gap-2 pb-2 border-b border-gray-100 dark:border-gray-850">
                <button 
                  onClick={() => setCandidatureStep('pitch')}
                  className="p-1 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 mr-1"
                >
                  <ChevronLeft className="w-4 h-4 text-[#C6A15B]" />
                </button>
                <h3 className="text-xs font-black uppercase text-gray-900 dark:text-white tracking-wider font-serif">
                  Formulaire d'Accréditation
                </h3>
              </div>

              {successSubmit && (
                <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-center text-emerald-500 font-bold animate-bounce">
                  ✓ Candidature transmise au Founder Center !
                </div>
              )}

              <form onSubmit={handleApplySentinel} className="space-y-4">
                <div>
                  <label className="text-[10px] text-gray-400 block mb-1">Zone de Veille Principale</label>
                  <input
                    type="text"
                    required
                    value={candZone}
                    onChange={(e) => setCandZone(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-gray-400 block mb-1">Quelles sont vos motivations pour sécuriser votre quartier ?</label>
                  <textarea
                    required
                    rows={3}
                    placeholder="Expliquez brièvement pourquoi vous souhaitez vous engager..."
                    value={candMotivation}
                    onChange={(e) => setCandMotivation(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white placeholder-gray-500"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-gray-400 block mb-1">Avez-vous une expérience dans la sécurité civile ou secourisme ?</label>
                  <textarea
                    rows={2}
                    placeholder="Ex: Secouriste Croix-Rouge, pompier volontaire, syndic de quartier..."
                    value={candExperience}
                    onChange={(e) => setCandExperience(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white placeholder-gray-500"
                  />
                </div>

                <div>
                  <label className="text-[10px] text-gray-400 block mb-1">Langues de coordination</label>
                  <select
                    value={candLanguage}
                    onChange={(e) => setCandLanguage(e.target.value)}
                    className="w-full p-2.5 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white"
                  >
                    <option value="Français">Français</option>
                    <option value="Français / Dioula">Français & Dioula</option>
                    <option value="Français / Baoulé">Français & Baoulé</option>
                    <option value="Anglais">English</option>
                  </select>
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCandidatureStep('pitch')}
                    className="flex-1 py-2.5 rounded-xl bg-gray-200 dark:bg-gray-850 text-gray-800 dark:text-gray-300 font-bold"
                  >
                    Retour
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-2.5 rounded-xl bg-[#C6A15B] text-black font-extrabold shadow"
                  >
                    Soumettre
                  </button>
                </div>
              </form>
            </div>
          ) : (
            
            // GENERAL PITCH / DEVENIR SENTINELLE
            <div className="p-5 rounded-3xl bg-[#FFFFFF] dark:bg-[#121212] border border-gray-200 dark:border-[#8F7040]/25 shadow-xl space-y-4 text-xs">
              
              <div className="flex items-center gap-2.5 text-[#C6A15B]">
                <ShieldAlert className="w-5 h-5" />
                <h3 className="text-xs font-black uppercase tracking-wider font-serif text-gray-950 dark:text-white">
                  Devenez Sentinelle Officielle
                </h3>
              </div>

              <p className="text-gray-600 dark:text-gray-300 leading-relaxed text-[11px]">
                Rejoignez le réseau d'élite d'AfriSOS. En tant que Sentinelle accréditée, vous devenez le garant de la vigilance et de la coordination de crise au sein de votre quartier (<span className="text-[#C6A15B] font-bold">{user.district}</span>).
              </p>

              <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-150 dark:border-gray-850 space-y-2 text-[11px]">
                <span className="font-black text-[#C6A15B] uppercase tracking-wider block text-[10px]">Privilèges exclusifs :</span>
                <ul className="space-y-1.5 text-gray-600 dark:text-gray-300 list-disc list-inside">
                  <li>Signalements prioritaires certifiés au Founder Center</li>
                  <li>Insigne officiel sur la carte d'Abidjan</li>
                  <li>Accès complet au Hub de crise et décrets</li>
                  <li>Priorité pour les formations de protection civile</li>
                </ul>
              </div>

              <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-black/40 border border-gray-150 dark:border-gray-850 space-y-1 text-[11px]">
                <span className="font-black text-[#C6A15B] uppercase tracking-wider block text-[10px]">Critères d'admissibilité :</span>
                <ul className="space-y-1 text-gray-500 dark:text-gray-400 list-disc list-inside">
                  <li>Score de confiance &gt; 80% (Actuel : {user.trustScore}%)</li>
                  <li>Être localisable dans la zone d'intervention</li>
                  <li>Une contribution utile enregistrée</li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => setCandidatureStep('form')}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#C6A15B] to-[#D8BC7A] text-black font-black text-xs shadow-lg hover:brightness-105 active:scale-98 transition-all"
              >
                Postuler & Commencer ma Candidature
              </button>
            </div>
          )}

        </div>
      )}

      {/* Modal Add Favorite */}
      {showAddFavModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-[#FFFFFF] dark:bg-[#121212] border border-gray-300 dark:border-[#C6A15B]/50 rounded-3xl p-5 space-y-4 text-gray-900 dark:text-white">
            <h2 className="text-sm font-black font-serif uppercase tracking-wider text-center">Ajouter un Lieu Favori</h2>

            <form onSubmit={handleAddFavorite} className="space-y-3.5 text-xs">
              <div>
                <label className="text-[10px] text-gray-400 block mb-1">Type de lieu</label>
                <select
                  value={favLabel}
                  onChange={(e) => setFavLabel(e.target.value as any)}
                  className="w-full p-2.5 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white font-bold"
                >
                  <option value="Maison">🏠 Maison</option>
                  <option value="Travail">💼 Travail</option>
                  <option value="École">🎓 École</option>
                  <option value="Famille">❤️ Famille</option>
                  <option value="Autre">📍 Autre</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] text-gray-400 block mb-1">Nom personnalisé (Optionnel)</label>
                <input
                  type="text"
                  placeholder="Ex: Bureau Plateau"
                  value={favCustomName}
                  onChange={(e) => setFavCustomName(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white placeholder-gray-500"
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
                  className="w-full p-2.5 rounded-xl bg-gray-100 dark:bg-black/40 border border-gray-200 dark:border-gray-800 text-gray-900 dark:text-white placeholder-gray-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddFavModal(false)}
                  className="flex-1 py-3 rounded-xl bg-gray-200 dark:bg-gray-800 text-gray-800 dark:text-gray-300 font-bold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 rounded-xl bg-[#C6A15B] text-black font-extrabold"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-sm bg-[#FFFFFF] dark:bg-[#121212] border border-red-500/40 rounded-3xl p-5 space-y-4 text-center text-gray-900 dark:text-white">
            <AlertTriangle className="w-10 h-10 text-red-500 mx-auto animate-bounce" />
            <h2 className="text-sm font-black font-serif uppercase tracking-wider">Réinitialiser les Données ?</h2>
            <p className="text-xs text-gray-500 dark:text-gray-300 leading-relaxed">
              Cette action rétablira l'ensemble des signalements, favoris et décrets de démonstration à leur état initial.
            </p>

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setShowResetModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-gray-200 dark:bg-gray-800 text-gray-850 dark:text-gray-300 font-bold text-xs"
              >
                Annuler
              </button>
              <button
                onClick={handleResetData}
                className="flex-1 py-2.5 rounded-xl bg-red-600 text-white font-black text-xs hover:bg-red-700 transition-colors"
              >
                Réinitialiser Tout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* AfriSOS Brand Identity Footer Card (CARTE AFRICAINE / IDENTITÉ AFRICAINE) */}
      <div className="p-6 rounded-3xl bg-gradient-to-b from-[#1A1A1A]/5 to-[#121212]/5 dark:from-[#1A1A1A] dark:to-[#121212] border border-gray-200 dark:border-[#C6A15B]/20 shadow-sm flex flex-col items-center text-center space-y-3 relative overflow-hidden">
        
        {/* Subtle Map of Africa decorative background */}
        <div className="absolute inset-0 opacity-[0.03] dark:opacity-[0.05] pointer-events-none flex items-center justify-center">
          <svg viewBox="0 0 100 100" className="w-48 h-48 fill-current text-[#C6A15B]">
            <path d="M48,15 C45,15 42,18 41,20 C40,22 39,23 37,25 C35,27 34,28 34,31 C34,34 36,36 37,38 C38,40 37,42 37,44 C37,46 38,48 39,49 C40,50 41,51 41,52 C41,53 40,55 40,56 C40,57 42,59 43,59 C44,59 45,61 46,63 C47,65 48,67 48,69 C48,71 47,73 47,75 C47,77 48,79 49,80 C50,81 52,82 53,81 C54,80 55,78 55,76 C55,74 56,72 57,71 C58,70 60,69 61,67 C62,65 62,63 61,61 C60,59 59,57 59,55 C59,53 60,51 61,50 C62,49 63,48 64,47 C65,46 65,44 64,42 C63,40 62,38 62,36 C62,34 64,33 65,31 C66,29 67,28 66,26 C65,24 62,23 60,22 C58,21 55,19 53,17 C51,15 50,15 48,15 Z" />
          </svg>
        </div>

        <AfriSOSLogo variant="full" size="md" showTagline={true} />
        <p className="text-[11px] text-gray-500 dark:text-gray-400 max-w-xs leading-relaxed">
          Plateforme communautaire africaine d'alerte précoce, de sécurité collaborative et d'intelligence territoriale.
        </p>
        <div className="flex items-center gap-2 pt-1 text-[10px] font-mono text-gray-400 dark:text-gray-500 z-10">
          <span>AfriSOS v1.0.0</span>
          <span>•</span>
          <span>PWA Certified</span>
          <span>•</span>
          <span className="text-[#C6A15B] font-black">Afrique Unie</span>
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
