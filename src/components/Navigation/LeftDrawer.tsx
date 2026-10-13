import React, { useState, useEffect } from 'react';
import { 
  X, 
  User, 
  Crown, 
  Briefcase, 
  ShieldCheck, 
  Compass, 
  Inbox, 
  Settings, 
  Smartphone, 
  Sparkles, 
  ChevronRight,
  Shield,
  MapPin,
  HelpCircle,
  MessageSquare,
  PhoneCall,
  Users,
  TrendingUp,
  Wallet,
  Newspaper,
  LogOut,
  Map as MapIcon,
  ShieldAlert
} from 'lucide-react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { SentinelleUser, CityPreset } from '../../types';
import { ThemeMode } from '../../utils/storage';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { useAuth } from '../../context/AuthContext';
import { ModuleStatus } from '../../types/moduleRegistry';
import { APP_VERSION } from '../../config/appVersion';
import { useFounderPendingCounts, formatPendingBadge } from '../../hooks/useFounderPendingCounts';

const FounderStatusBadge: React.FC<{ status: ModuleStatus }> = ({ status }) => {
  if (status === 'ACTIVE') return null;
  let text = 'DÉSACTIVÉ';
  let color = 'bg-red-500/20 light:bg-red-50 text-red-300 light:text-red-800 border-red-500/40 light:border-red-300';
  if (status === 'COMING_SOON') {
    text = 'BIENTÔT';
    color = 'bg-[#D4AF37]/20 light:bg-[#8C7322]/15 text-[#D4AF37] light:text-[#8C7322] border-[#D4AF37]/40 light:border-[#8C7322]/40';
  } else if (status === 'MAINTENANCE') {
    text = 'MAINTENANCE';
    color = 'bg-amber-500/20 light:bg-amber-50 text-amber-300 light:text-amber-800 border-amber-500/40 light:border-amber-300';
  } else if (status === 'HIDDEN') {
    text = 'MASQUÉ';
    color = 'bg-gray-700/50 light:bg-stone-200 text-gray-300 light:text-stone-700 border-gray-600 light:border-stone-300';
  }
  return (
    <span className={`text-[8px] font-mono font-black px-1.5 py-0.5 rounded border uppercase shrink-0 ${color}`}>
      {text}
    </span>
  );
};

interface LeftDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  user: SentinelleUser;
  selectedCity: CityPreset;
  theme: ThemeMode;
  onOpenProfile: () => void;
  onOpenWallet?: () => void;
  onOpenMonetization: () => void;
  onOpenPro: () => void;
  onOpenSentinelHub?: () => void;
  onOpenIntelligence?: () => void;
  onOpenCommunications?: () => void;
  onOpenExplore?: () => void;
  onOpenPublications?: () => void;
  onOpenTripProtection?: () => void;
  onOpenFamily?: () => void;
  onOpenServices?: () => void;
  onOpenMap?: () => void;
  onOpenCopilot?: () => void;
  onOpenSettings: () => void;
  onOpenHelp?: () => void;
  onOpenSupportChat?: () => void;
  onOpenPwaDiagnostic?: () => void;
  onOpenFounderDashboard?: () => void;
  isSuperFounder?: boolean;
  onOpenScamReport?: () => void;
  isScamHunterActive?: boolean;
}

export const LeftDrawer: React.FC<LeftDrawerProps> = ({
  isOpen,
  onClose,
  user,
  selectedCity,
  theme,
  onOpenProfile,
  onOpenWallet,
  onOpenMonetization,
  onOpenPro,
  onOpenSentinelHub,
  onOpenIntelligence,
  onOpenCommunications,
  onOpenExplore,
  onOpenPublications,
  onOpenTripProtection,
  onOpenFamily,
  onOpenServices,
  onOpenMap,
  onOpenCopilot,
  onOpenSettings,
  onOpenHelp,
  onOpenSupportChat,
  onOpenPwaDiagnostic,
  onOpenFounderDashboard,
  isSuperFounder,
  onOpenScamReport,
  isScamHunterActive
}) => {

  const { isModuleVisible, getModuleStatus } = useModuleRegistry();
  const { isGuest, isAuthenticated, signOutUser, triggerAuthRequiredModal, user: authUser, firebaseUser } = useAuth();
  const { totalPendingCount, formatBadge } = useFounderPendingCounts();
  const [supportUnreadCount, setSupportUnreadCount] = useState<number>(0);

  useEffect(() => {
    const uid = firebaseUser?.uid || authUser?.id || user?.id;
    if (!uid || !db) {
      setSupportUnreadCount(0);
      return;
    }

    try {
      const q = query(
        collection(db, 'supportConversations'),
        where('userId', '==', uid)
      );
      const unsub = onSnapshot(q, (snap) => {
        let count = 0;
        snap.docs.forEach((d) => {
          const data = d.data();
          if (data.status !== 'CLOSED' && (data.unreadByUser || 0) > 0) {
            count += Number(data.unreadByUser) || 0;
          }
        });
        setSupportUnreadCount(count);
      }, (err) => console.warn('[LeftDrawer] Support unread notice:', err.message));
      return () => unsub();
    } catch (e) {
      console.warn('[LeftDrawer] Support unread query error:', e);
    }
  }, [firebaseUser?.uid, user?.id]);

  const showMap = isModuleVisible('map', 'drawer');
  const showFamily = isModuleVisible('family', 'drawer');
  const showPro = isModuleVisible('pro_dashboard', 'drawer');
  const showWallet = isModuleVisible('wallet', 'drawer');
  const showSentinel = isModuleVisible('sentinel', 'drawer');
  const showIntelligence = isModuleVisible('intelligence', 'drawer');
  const showInbox = isModuleVisible('inbox', 'drawer');
  const showExplore = isModuleVisible('explore', 'drawer');
  const showPublications = isModuleVisible('publications', 'drawer');
  const showTripProtection = isModuleVisible('trip_protection', 'drawer');
  const showServices = isModuleVisible('services', 'drawer');
  const showCopilot = isModuleVisible('copilot', 'drawer');
  const showSettings = isModuleVisible('settings', 'drawer');
  const showHelp = isModuleVisible('support', 'drawer');
  const showMonetization = isModuleVisible('monetization', 'drawer');
  const showPwa = isSuperFounder && isModuleVisible('pwa_diagnostic', 'drawer');
  const showFounder = isSuperFounder && isModuleVisible('founder_throne', 'drawer');

  // Disable background scrolling when drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="drawer fixed inset-0 z-[9999] flex animate-in fade-in duration-200">
      
      {/* 1. Backdrop Overlay */}
      <div 
        className="drawer-backdrop fixed inset-0 bg-black/75 transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* 2. Left Slide-out Panel (Occupies ~82% of screen width, max 320px) */}
      <aside 
        className="relative w-[82%] max-w-[320px] h-full bg-[#0A0A0A] light:bg-[#FBF9F4] border-r border-gray-800/90 light:border-[#E5E0D5] shadow-2xl flex flex-col z-20 overflow-hidden rounded-tr-lg rounded-br-lg animate-in slide-in-from-left duration-300 ease-out text-[#171513] dark:text-white"
        aria-label="Menu principal"
      >
        
        {/* Drawer Header */}
        <div className="p-4 border-b border-gray-800/80 light:border-[#3A3A3A] flex items-center justify-between bg-[#050505] light:bg-[#1E1E1E]">
          <div className="flex items-center gap-2">
            <div className="p-1 rounded-lg bg-[#3A3A3A] border border-white/10 flex items-center justify-center shrink-0 shadow-2xs">
              <AfriSOSLogo 
                variant="symbol" 
                theme={theme} 
                size="sm" 
                animated={false} 
              />
            </div>
            <span className="font-serif font-black tracking-wider text-sm text-white">
              <span className="text-[#D4AF37]">AFRI</span><span className="text-[#FF3B30]">SOS</span>
            </span>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/5 light:bg-[#F5F2EB] border border-white/10 light:border-[#E5E0D5] text-gray-300 light:text-[#6B6661] hover:text-white light:hover:text-[#171513] transition-colors active:scale-95"
            aria-label="Fermer le menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5 scroll-smooth">
          
          {/* A. MINI-CARTE PROFIL (Haut du Drawer) */}
          {(!isGuest && user && user.id !== 'guest_user_id') ? (
            <div className="p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-3">
              <div className="flex items-start gap-3">
                <img 
                  src={user.avatar} 
                  alt={user.name} 
                  className="w-12 h-12 rounded-full object-cover border-2 border-[#D4AF37] shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <h3 className="text-sm font-black text-[#171513] dark:text-white truncate">
                      {user.name}
                    </h3>
                    {user.role === 'SENTINEL' && (
                      <span title="Sentinelle Certifiée">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 text-[11px] text-gray-400 light:text-[#6B6661] font-medium mt-0.5">
                    <MapPin className="w-3 h-3 text-[#D4AF37] shrink-0" />
                    <span className="truncate">{selectedCity.name}</span>
                  </div>

                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#D4AF37]/15 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/30">
                      {user.level}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-emerald-400 light:text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/20">
                      {user.trustScore}/100 Confiance
                    </span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => {
                  onClose();
                  onOpenProfile();
                }}
                className="w-full pt-2.5 border-t border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between text-xs font-bold text-[#D4AF37] light:text-[#A98720] hover:underline active:opacity-80"
              >
                <span className="flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5" />
                  <span>Voir mon profil</span>
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-gray-800/80 light:bg-gray-200 border border-gray-700 light:border-gray-300 flex items-center justify-center shrink-0 text-gray-400 light:text-gray-600">
                  <User className="w-6 h-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-black text-[#171513] dark:text-white truncate">
                    Non connecté
                  </h3>
                  <div className="flex items-center gap-1 text-[11px] text-gray-400 light:text-[#6B6661] font-medium mt-0.5">
                    <MapPin className="w-3 h-3 text-[#D4AF37] shrink-0" />
                    <span className="truncate">{selectedCity.name}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SECTION INSTITUTION & GOUVERNANCE */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-[#D4AF37] light:text-[#8C7322] px-1 flex items-center justify-between">
              <span>GOUVERNANCE & INSTITUTION</span>
              <span className="text-[8px] bg-[#D4AF37]/20 text-[#D4AF37] dark:text-[#D4AF37] px-1.5 py-0.2 rounded border border-[#D4AF37]/40 font-mono font-bold uppercase">OFFICIEL</span>
            </span>

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onOpenFounderDashboard) {
                    onOpenFounderDashboard();
                  } else if (onOpenHelp) {
                    onOpenHelp();
                  }
                }}
                className="w-full p-3 rounded-xl bg-gradient-to-r from-[#D4AF37]/20 via-amber-500/10 to-transparent border-2 border-[#D4AF37]/60 hover:border-[#D4AF37] shadow-[0_0_15px_rgba(212,175,55,0.2)] transition-all flex items-center justify-between text-left group active:scale-[0.99] min-h-[46px]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="p-2 rounded-lg bg-[#D4AF37] text-black font-black shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                    <Crown className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-black text-[#171513] dark:text-white uppercase tracking-wide block">
                        Rubrique Gouvernance
                      </span>
                      <span className="px-1.5 py-0.2 rounded text-[8px] font-mono font-black bg-[#D4AF37]/30 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/50">
                        SOUVERAIN
                      </span>
                    </div>
                    <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate font-medium">
                      Charte, décrets, statut du système & Centre Fondateur
                    </span>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-[#D4AF37] shrink-0 group-hover:translate-x-0.5 transition-transform" />
              </button>
            </div>
          </div>

          {/* B. SECTION 1: SÉCURITÉ & VIGILANCE */}
          {(showMap || showTripProtection || showFamily || showCopilot) && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-400 light:text-[#8C867E] px-1 block">
                SÉCURITÉ & VIGILANCE
              </span>

              <div className="space-y-1">
                {/* Carte Interactive & Radars */}
                {showMap && onOpenMap && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenMap();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99] min-h-[44px]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <MapIcon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Carte Interactive & Radars
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('map')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Incidents, alertes & territoires réels
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Protection de Trajet */}
                {showTripProtection && onOpenTripProtection && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenTripProtection();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-red-500/10 text-red-400 group-hover:bg-red-500 group-hover:text-black transition-colors shrink-0">
                        <Shield className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Protection de Trajet
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('trip_protection')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Escorte GPS & évitement
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Cercle Familial */}
                {showFamily && onOpenFamily && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenFamily();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 group-hover:bg-indigo-500 group-hover:text-black transition-colors shrink-0">
                        <Users className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Cercle Familial
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('family')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Suivi & sécurité proches
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Assistant IA Copilot */}
                {showCopilot && onOpenCopilot && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenCopilot();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 group-hover:bg-cyan-500 group-hover:text-black transition-colors shrink-0">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Raphaël AI
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('copilot')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Intelligence, évolution & compétences
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* C. SECTION 2: DÉCOUVERTE & SERVICES */}
          {(showExplore || showPublications || showServices || showIntelligence || showInbox) && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-400 light:text-[#8C867E] px-1 block">
                DÉCOUVERTE & SERVICES
              </span>

              <div className="space-y-1">
                {/* Publications Citoyennes */}
                {showPublications && onOpenPublications && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenPublications();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <Newspaper className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Fil Communautaire en Direct
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('publications')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Fil d'actualités, photos & vidéos
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Explorer la Métropole */}
                {showExplore && onOpenExplore && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenExplore();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <Compass className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Explorer la Métropole
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('explore')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Quartiers, fiches & consignes
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Services & Secours */}
                {showServices && onOpenServices && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenServices();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-orange-500/10 text-orange-400 group-hover:bg-orange-500 group-hover:text-black transition-colors shrink-0">
                        <PhoneCall className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Services & Dépannage
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('services')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Numéros d'urgence & secours 24/7
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Intelligence Territoriale */}
                {showIntelligence && onOpenIntelligence && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenIntelligence();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400 group-hover:bg-blue-500 group-hover:text-black transition-colors shrink-0">
                        <TrendingUp className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Intelligence Territoriale
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('intelligence')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Analyses & Cartographie
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Communications & Alertes */}
                {showInbox && onOpenCommunications && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenCommunications();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 group-hover:bg-amber-500 group-hover:text-black transition-colors shrink-0">
                        <Inbox className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Communications & Alertes
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('inbox')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Annonces & informations officielles
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Chasseur d'arnaques (Scam Hunter) - Bêta */}
                {isScamHunterActive && onOpenScamReport && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenScamReport();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-amber-500/10 text-amber-500 group-hover:bg-amber-500 group-hover:text-black transition-colors shrink-0">
                        <ShieldAlert className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Chasseur d'arnaques
                          </span>
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-amber-500/20 text-amber-600 dark:text-amber-400">
                            BÊTA
                          </span>
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Signaler un numéro, lien ou abus
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* D. SECTION 3: MON ESPACE & OFFRES */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-400 light:text-[#8C867E] px-1 block">
              MON ESPACE & OFFRES
            </span>

            <div className="space-y-1">
              {/* Wallet */}
              {showWallet && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenWallet?.();
                  }}
                  className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                      <Wallet className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-[#171513] dark:text-white block">
                          Wallet
                        </span>
                        {isSuperFounder && (
                          <FounderStatusBadge status={getModuleStatus('wallet')} />
                        )}
                      </div>
                      <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                        Crédit prépayé & services
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                </button>
              )}

              {/* Abonnement & Offres */}
              {showMonetization && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenMonetization();
                  }}
                  className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                      <Crown className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-[#171513] dark:text-white block">
                          Abonnement & Offres
                        </span>
                        <FounderStatusBadge status={getModuleStatus('monetization')} />
                      </div>
                      <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                        Pass Sécurité & Pro
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                </button>
              )}

              {/* Espace Pro */}
              {showPro && (
                <button
                  onClick={() => {
                    onClose();
                    onOpenPro();
                  }}
                  className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                      <Briefcase className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-[#171513] dark:text-white block">
                          Espace Pro
                        </span>
                        {isSuperFounder && (
                          <FounderStatusBadge status={getModuleStatus('pro_dashboard')} />
                        )}
                      </div>
                      <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                        Command & Enterprise
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                </button>
              )}
            </div>
          </div>

          {/* E. SECTION 4: APPLICATION & SUPPORT */}
          {(showSettings || showHelp || showPwa || showFounder) && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-400 light:text-[#8C867E] px-1 block">
                APPLICATION & SUPPORT
              </span>

              <div className="space-y-1">
                {/* Paramètres */}
                {showSettings && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenSettings();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-gray-800 light:bg-[#EFECE3] text-gray-300 light:text-[#171513] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors shrink-0">
                        <Settings className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Paramètres
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('settings')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Thème, langue, sécurité
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Aide & assistance */}
                {showHelp && onOpenHelp && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenHelp();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400 group-hover:bg-blue-500 group-hover:text-black transition-colors shrink-0">
                        <HelpCircle className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Aide & assistance
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('support')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          FAQ, guides, recherche
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Contacter l'assistance */}
                {showHelp && onOpenSupportChat && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenSupportChat();
                    }}
                    className="w-full p-2.5 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 hover:border-[#D4AF37] transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-[#D4AF37] text-black font-bold shrink-0">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-black text-[#D4AF37] block">
                            Messagerie Assistance
                          </span>
                          {supportUnreadCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black font-mono bg-red-600 text-white animate-pulse">
                              {supportUnreadCount}
                            </span>
                          )}
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('support_chat')} />
                          )}
                        </div>
                        <span className="text-[10px] text-[#D4AF37]/80 block truncate">
                          Chat direct avec un conseiller
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Diagnostic PWA */}
                {showPwa && onOpenPwaDiagnostic && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenPwaDiagnostic();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400 group-hover:bg-purple-500 group-hover:text-black transition-colors shrink-0">
                        <Smartphone className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-[#171513] dark:text-white block">
                            Diagnostic PWA
                          </span>
                          {isSuperFounder && (
                            <FounderStatusBadge status={getModuleStatus('pwa_diagnostic')} />
                          )}
                        </div>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block truncate">
                          Statut cache & SW
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37] shrink-0" />
                  </button>
                )}

                {/* Centre Fondateur / THE THRONE */}
                {showFounder && onOpenFounderDashboard && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenFounderDashboard();
                    }}
                    className="w-full p-3 rounded-2xl bg-gradient-to-r from-[#21170A] via-[#16130B] to-[#0D121B] border-2 border-[#D4AF37]/70 hover:border-[#D4AF37] shadow-[0_0_20px_rgba(212,175,55,0.25)] transition-all flex items-center justify-between text-left group active:scale-[0.98] relative overflow-hidden my-1"
                  >
                    <div className="absolute top-0 right-0 w-16 h-16 bg-[#D4AF37]/10 rounded-full blur-xl pointer-events-none" />
                    
                    <div className="flex items-center gap-3 relative z-10">
                      <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#D4AF37] to-[#997819] text-black font-black flex items-center justify-center shadow-md shrink-0 group-hover:scale-105 transition-transform">
                        <Crown className="w-5 h-5" />
                      </div>
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black font-serif text-[#D4AF37] uppercase tracking-wide block">
                            THE THRONE
                          </span>
                          <span className="text-[8px] font-mono font-extrabold px-1.5 py-0.2 rounded bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 uppercase">
                            SOUVERAIN
                          </span>
                          {totalPendingCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black font-mono bg-red-600 text-white shadow-xs animate-pulse">
                              {formatBadge(totalPendingCount)}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] text-gray-300 light:text-[#8C867E] block font-mono">
                          Centre de Commandement AfriSOS
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#D4AF37] group-hover:translate-x-1 transition-transform relative z-10" />
                  </button>
                )}
              </div>
            </div>
          )}

        </div>

        {/* Drawer Footer */}
        <div className="p-3 border-t border-gray-800/80 light:border-[#E5E0D5] bg-[#050505] light:bg-[#FFFFFF] text-center space-y-2">
          {(!isGuest && user && user.id !== 'guest_user_id') ? (
            <button
              type="button"
              onClick={async () => {
                onClose();
                await signOutUser();
              }}
              className="w-full py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 light:bg-red-600 light:hover:bg-red-700 border border-red-500 text-white font-black text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98] min-h-[44px] shadow-lg"
            >
              <LogOut className="w-4 h-4 text-white" />
              <span>Se Déconnecter</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                triggerAuthRequiredModal('Connexion au compte citoyen');
              }}
              className="w-full py-3 px-4 rounded-xl bg-[#D4AF37] hover:brightness-110 text-black font-black text-xs flex items-center justify-center gap-2 transition-all active:scale-[0.98] min-h-[44px] shadow-lg"
            >
              <User className="w-4 h-4 text-black" />
              <span>Se Connecter / Rejoindre AfriSOS</span>
            </button>
          )}

          <p className="text-[10px] font-mono font-bold text-gray-500 light:text-[#57524D]">
            AfriSOS v{APP_VERSION} • Infrastructure Territory
          </p>
        </div>

      </aside>
    </div>
  );
};
