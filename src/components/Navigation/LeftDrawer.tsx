import React, { useEffect } from 'react';
import { 
  X, 
  User, 
  Wallet, 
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
  TrendingUp
} from 'lucide-react';
import { SentinelleUser, CityPreset } from '../../types';
import { ThemeMode } from '../../utils/storage';
import { AfriSOSLogo } from '../branding/AfriSOSLogo';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';

interface LeftDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  user: SentinelleUser;
  selectedCity: CityPreset;
  theme: ThemeMode;
  onOpenProfile: () => void;
  onOpenWallet: () => void;
  onOpenMonetization: () => void;
  onOpenPro: () => void;
  onOpenSentinelHub?: () => void;
  onOpenIntelligence?: () => void;
  onOpenInbox?: () => void;
  onOpenExplore?: () => void;
  onOpenTripProtection?: () => void;
  onOpenFamily?: () => void;
  onOpenServices?: () => void;
  onOpenCopilot?: () => void;
  onOpenSettings: () => void;
  onOpenHelp?: () => void;
  onOpenSupportChat?: () => void;
  onOpenPwaDiagnostic?: () => void;
  onOpenFounderDashboard?: () => void;
  isSuperFounder?: boolean;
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
  onOpenInbox,
  onOpenExplore,
  onOpenTripProtection,
  onOpenFamily,
  onOpenServices,
  onOpenCopilot,
  onOpenSettings,
  onOpenHelp,
  onOpenSupportChat,
  onOpenPwaDiagnostic,
  onOpenFounderDashboard,
  isSuperFounder
}) => {

  const { isModuleVisible } = useModuleRegistry();

  const showWallet = isModuleVisible('wallet', 'drawer');
  const showFamily = isModuleVisible('family', 'drawer');
  const showPro = isModuleVisible('pro_dashboard', 'drawer');
  const showSentinel = isModuleVisible('sentinel', 'drawer');
  const showIntelligence = isModuleVisible('intelligence', 'drawer');
  const showInbox = isModuleVisible('inbox', 'drawer');
  const showExplore = isModuleVisible('explore', 'drawer');
  const showTripProtection = isModuleVisible('trip_protection', 'drawer');
  const showServices = isModuleVisible('services', 'drawer');
  const showCopilot = isModuleVisible('copilot', 'drawer');
  const showSettings = isModuleVisible('settings', 'drawer');
  const showHelp = isModuleVisible('support', 'drawer');
  const showPwa = isModuleVisible('pwa_diagnostic', 'drawer');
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
    <div className="fixed inset-0 z-[100] flex animate-in fade-in duration-200">
      
      {/* 1. Backdrop Overlay */}
      <div 
        className="fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* 2. Left Slide-out Panel (Occupies ~82% of screen width, max 320px) */}
      <aside 
        className="relative w-[82%] max-w-[320px] h-full bg-[#0A0A0A] light:bg-[#FBF9F4] border-r border-gray-800/90 light:border-[#E5E0D5] shadow-2xl flex flex-col z-10 overflow-hidden animate-in slide-in-from-left duration-300 ease-out text-white light:text-[#171513]"
        aria-label="Menu principal"
      >
        
        {/* Drawer Header */}
        <div className="p-4 border-b border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between bg-[#050505] light:bg-[#FFFFFF]">
          <div className="flex items-center gap-2">
            <AfriSOSLogo 
              variant="symbol" 
              theme={theme === 'light' ? 'light' : 'dark'} 
              size="sm" 
              animated={false} 
            />
            <span className="font-serif font-black tracking-wider text-sm">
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
          <div className="p-3.5 rounded-2xl bg-[#121212] light:bg-[#FFFFFF] border border-gray-800 light:border-[#E5E0D5] shadow-sm space-y-3">
            <div className="flex items-start gap-3">
              <img 
                src={user.avatar} 
                alt={user.name} 
                className="w-12 h-12 rounded-full object-cover border-2 border-[#D4AF37] shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <h3 className="text-sm font-black text-white light:text-[#171513] truncate">
                    {user.name}
                  </h3>
                  {user.role === 'SENTINEL' && (
                    <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" title="Sentinelle Certifiée" />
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

          {/* B. SECTION 1: SÉCURITÉ & VIGILANCE */}
          {(showTripProtection || showFamily || showCopilot) && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-400 light:text-[#8C867E] px-1 block">
                SÉCURITÉ & VIGILANCE
              </span>

              <div className="space-y-1">
                {/* Protection de Trajet */}
                {showTripProtection && onOpenTripProtection && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenTripProtection();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-red-500/10 text-red-400 group-hover:bg-red-500 group-hover:text-black transition-colors">
                        <Shield className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white light:text-[#171513] block">
                          Protection de Trajet
                        </span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                          Escorte GPS & évitement
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37]" />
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
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 group-hover:bg-indigo-500 group-hover:text-black transition-colors">
                        <Users className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white light:text-[#171513] block">
                          Cercle Familial
                        </span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                          Suivi & sécurité proches
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37]" />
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
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 group-hover:bg-cyan-500 group-hover:text-black transition-colors">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white light:text-[#171513] block">
                          Copilote IA Sécurité
                        </span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                          Conseils & orientation IA
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37]" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* C. SECTION 2: DÉCOUVERTE & SERVICES */}
          {(showExplore || showServices || showIntelligence || showInbox) && (
            <div className="space-y-1.5">
              <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-gray-400 light:text-[#8C867E] px-1 block">
                DÉCOUVERTE & SERVICES
              </span>

              <div className="space-y-1">
                {/* Explorer la Métropole */}
                {showExplore && onOpenExplore && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenExplore();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors">
                        <Compass className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white light:text-[#171513] block">
                          Explorer la Métropole
                        </span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                          Quartiers, fiches & consignes
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37]" />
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
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-orange-500/10 text-orange-400 group-hover:bg-orange-500 group-hover:text-black transition-colors">
                        <PhoneCall className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white light:text-[#171513] block">
                          Services & Dépannage
                        </span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                          Numéros d'urgence & secours 24/7
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37]" />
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
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400 group-hover:bg-blue-500 group-hover:text-black transition-colors">
                        <TrendingUp className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white light:text-[#171513] block">
                          Intelligence Territoriale
                        </span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                          Analyses & Cartographie
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37]" />
                  </button>
                )}

                {/* Messagerie & Notifications */}
                {showInbox && onOpenInbox && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenInbox();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 group-hover:bg-amber-500 group-hover:text-black transition-colors">
                        <Inbox className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white light:text-[#171513] block">
                          Messagerie & Alertes
                        </span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                          Flux & diffusions officielles
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37]" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* D. SECTION 3: MON ESPACE & OFFRES */}
          {(showWallet || showPro) && (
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
                      onOpenWallet();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors">
                        <Wallet className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white light:text-[#171513] block">
                          Wallet AfriSOS
                        </span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                          Solde & Récompenses
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37]" />
                  </button>
                )}

                {/* Abonnement & Offres */}
                <button
                  onClick={() => {
                    onClose();
                    onOpenMonetization();
                  }}
                  className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors">
                      <Crown className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="text-xs font-bold text-white light:text-[#171513] block">
                        Abonnement & Offres
                      </span>
                      <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                        Pass Sécurité & Pro
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37]" />
                </button>

                {/* Espace Pro */}
                {showPro && (
                  <button
                    onClick={() => {
                      onClose();
                      onOpenPro();
                    }}
                    className="w-full p-2.5 rounded-xl bg-white/5 light:bg-[#FFFFFF] border border-white/5 light:border-[#E5E0D5] hover:border-[#D4AF37]/50 transition-all flex items-center justify-between text-left group active:scale-[0.99]"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors">
                        <Briefcase className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white light:text-[#171513] block">
                          Espace Pro
                        </span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                          Command & Enterprise
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37]" />
                  </button>
                )}
              </div>
            </div>
          )}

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
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-gray-800 light:bg-[#EFECE3] text-gray-300 light:text-[#171513] group-hover:bg-[#D4AF37] group-hover:text-black transition-colors">
                        <Settings className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white light:text-[#171513] block">
                          Paramètres
                        </span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                          Thème, langue, sécurité
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37]" />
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
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400 group-hover:bg-blue-500 group-hover:text-black transition-colors">
                        <HelpCircle className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white light:text-[#171513] block">
                          Aide & assistance
                        </span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                          FAQ, guides, recherche
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37]" />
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
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-[#D4AF37] text-black font-bold">
                        <MessageSquare className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-black text-[#D4AF37] block">
                          Messagerie Assistance
                        </span>
                        <span className="text-[10px] text-[#D4AF37]/80 block">
                          Chat direct avec l'équipe 24/7
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#D4AF37]" />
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
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400 group-hover:bg-purple-500 group-hover:text-black transition-colors">
                        <Smartphone className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-white light:text-[#171513] block">
                          Diagnostic PWA
                        </span>
                        <span className="text-[10px] text-gray-400 light:text-[#6B6661] block">
                          Statut cache & SW
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-500 group-hover:text-[#D4AF37]" />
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
        <div className="p-3 border-t border-gray-800/80 light:border-[#E5E0D5] bg-[#050505] light:bg-[#FFFFFF] text-center">
          <p className="text-[10px] font-mono font-bold text-gray-500 light:text-[#8C867E]">
            AfriSOS v1.0 • Infrastructure Territory
          </p>
        </div>

      </aside>
    </div>
  );
};
