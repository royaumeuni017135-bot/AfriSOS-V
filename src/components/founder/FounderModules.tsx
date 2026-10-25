import React, { useState } from 'react';
import { Crown, AlertOctagon, ShieldCheck, MessageSquare, MoreHorizontal, X, ArrowLeft, Eye, ChevronDown, ChevronUp } from 'lucide-react';
import { FOUNDER_MODULES } from './founderModules';
import { FounderTab } from './founderTypes';
import { useFounderPendingCounts, formatPendingBadge } from '../../hooks/useFounderPendingCounts';

interface FounderModulesProps {
  activeTab: FounderTab;
  setActiveTab: (tab: FounderTab) => void;
  criticalIncidentsCount: number;
  pendingModerationCount: number;
  pendingSentinelsCount: number;
  onBack?: () => void;
}

export const FounderModulesNav: React.FC<FounderModulesProps> = ({
  activeTab,
  setActiveTab,
  criticalIncidentsCount,
  pendingModerationCount,
  pendingSentinelsCount,
  onBack
}) => {
  const [isPlusMenuOpen, setIsPlusMenuOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'governance' | 'security' | 'territory' | 'support' | 'finance'>('all');
  const { counts } = useFounderPendingCounts();

  const getBadgeCount = (key?: string): number => {
    if (key === 'critical' || key === 'emergency') return counts.emergency;
    if (key === 'moderation') return counts.moderation;
    if (key === 'sentinels') return counts.sentinels;
    if (key === 'finance') return counts.finance;
    if (key === 'services') return counts.services;
    if (key === 'feedback' || key === 'support') return counts.feedback;
    if (key === 'business') return counts.business;
    return 0;
  };

  const filteredModules = FOUNDER_MODULES.filter(item => {
    if (selectedCategory === 'all') return true;
    if (selectedCategory === 'governance') {
      return item.categoryLabel.toLowerCase().includes('gouvernance') || ['governance', 'deployment'].includes(item.category);
    }
    if (selectedCategory === 'security') {
      return ['emergency', 'security', 'moderation'].includes(item.category);
    }
    if (selectedCategory === 'territory') {
      return ['territory', 'mobility', 'map'].includes(item.category);
    }
    if (selectedCategory === 'support') {
      return ['support', 'alerts', 'broadcast'].includes(item.category);
    }
    if (selectedCategory === 'finance') {
      return ['finance', 'business'].includes(item.category);
    }
    return true;
  });

  const currentMod = FOUNDER_MODULES.find(m => m.id === activeTab) || FOUNDER_MODULES[0];
  const CurrentModIcon = currentMod.icon;
  const currentModBadgeCount = getBadgeCount(currentMod.badgeKey);
  const isCurrentModStandardActive = activeTab !== 'poles' && activeTab !== 'gods-eye' && !isPlusMenuOpen;

  return (
    <>
      {/* MOBILE HORIZONTALLY SCROLLABLE TAB BAR (< md) — FULL LABELS, NO TRUNCATION, ACTIVE IN GOLD */}
      <div
        data-testid="founder-mobile-tabbar"
        role="tablist"
        aria-label="Navigation rapide Centre Fondateur"
        className="md:hidden w-full bg-[#060911] border-b border-[#D4AF37]/35 px-3 py-1.5 shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap transition-colors"
      >
        {/* 1. Onglet du module actif (libellé complet sans troncature, en or lorsqu'actif) */}
        <button
          type="button"
          role="tab"
          aria-selected={isCurrentModStandardActive}
          data-testid="founder-active-module-tab"
          onClick={() => setIsPlusMenuOpen(false)}
          className={`min-h-[36px] px-3 py-1 rounded-lg font-mono text-xs font-extrabold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all cursor-pointer border ${
            isCurrentModStandardActive
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border-[#F5D061] shadow-[0_0_12px_rgba(212,175,55,0.35)]'
              : 'bg-[#101624] text-[#D4AF37] border-[#D4AF37]/30 hover:border-[#D4AF37]'
          }`}
        >
          <CurrentModIcon
            className="w-3.5 h-3.5 shrink-0"
            style={{ color: isCurrentModStandardActive ? '#000000' : currentMod.colorHex }}
          />
          <span>{currentMod.label}</span>
          {Boolean(currentModBadgeCount > 0) && (
            <span
              className={`px-1.5 py-0.2 rounded-full text-[9px] font-black font-mono shrink-0 ${
                isCurrentModStandardActive ? 'bg-black text-[#D4AF37]' : 'bg-red-500 text-white shadow-sm'
              }`}
            >
              {formatPendingBadge(currentModBadgeCount)}
            </span>
          )}
        </button>

        {/* 2. Onglet Pôles (ou Accueil si Pôles actif) */}
        {activeTab === 'poles' ? (
          <button
            type="button"
            role="tab"
            aria-selected={true}
            data-testid="founder-poles-tab"
            onClick={() => setActiveTab('overview')}
            className="min-h-[36px] px-3 py-1 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border border-[#F5D061] shadow-[0_0_12px_rgba(212,175,55,0.35)] text-xs font-mono font-extrabold flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer active:scale-95 transition-all"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-black shrink-0" />
            <span>Pôles · Accueil</span>
          </button>
        ) : (
          <button
            type="button"
            role="tab"
            aria-selected={false}
            data-testid="founder-poles-tab"
            onClick={() => setActiveTab('poles')}
            className="min-h-[36px] px-3 py-1 rounded-lg bg-[#101624] border border-[#D4AF37]/30 hover:border-[#D4AF37] text-xs font-mono text-[#D4AF37] font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer active:scale-95 transition-all"
          >
            <span>Pôles</span>
          </button>
        )}

        {/* 3. Onglet Œil de Dieu */}
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'gods-eye'}
          data-testid="founder-godseye-tab"
          onClick={() => setActiveTab('gods-eye')}
          className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer active:scale-95 transition-all border ${
            activeTab === 'gods-eye'
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border-[#F5D061] font-extrabold shadow-[0_0_12px_rgba(212,175,55,0.35)]'
              : 'bg-[#101624] border-[#D4AF37]/30 hover:border-[#D4AF37] text-[#D4AF37]'
          }`}
        >
          <Eye className={`w-3.5 h-3.5 shrink-0 ${activeTab === 'gods-eye' ? 'text-black' : 'text-[#D4AF37]'}`} />
          <span>Œil de Dieu</span>
        </button>

        {/* 4. Onglet Modules (ouvre le tiroir complet des modules) */}
        <button
          type="button"
          role="tab"
          aria-selected={isPlusMenuOpen}
          data-testid="founder-modules-drawer-tab"
          onClick={() => setIsPlusMenuOpen(true)}
          className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-mono font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer active:scale-95 transition-all border ${
            isPlusMenuOpen
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border-[#F5D061] font-extrabold shadow-[0_0_12px_rgba(212,175,55,0.35)]'
              : 'bg-[#101624] border-[#D4AF37]/30 hover:border-[#D4AF37] text-[#D4AF37]'
          }`}
        >
          <MoreHorizontal className="w-3.5 h-3.5 shrink-0" />
          <span>Modules</span>
        </button>
      </div>

      {/* TABLET / COMPACT DESKTOP HORIZONTALLY SCROLLABLE MODULE BAR (md+) */}
      <div
        data-testid="founder-md-tabbar"
        className="hidden md:flex w-full bg-[#060911] border-b border-[#D4AF37]/35 px-3 py-1.5 shrink-0 flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar whitespace-nowrap transition-colors"
      >
        {activeTab === 'poles' ? (
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="min-h-[36px] py-1 px-3 rounded-lg font-mono text-xs font-black bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border border-[#F5D061] shadow-[0_0_12px_rgba(212,175,55,0.35)] flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-black shrink-0" />
            <span>Accueil</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setActiveTab('poles')}
            className="min-h-[36px] py-1 px-3 rounded-lg font-mono text-xs font-bold text-[#D4AF37] hover:border-[#D4AF37] border border-[#D4AF37]/30 flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all cursor-pointer bg-[#101624]"
          >
            <span>🧭 Pôles</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveTab('gods-eye')}
          className={`min-h-[36px] py-1 px-3 rounded-lg font-mono text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap transition-all cursor-pointer border ${
            activeTab === 'gods-eye'
              ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border-[#F5D061] font-extrabold shadow-[0_0_12px_rgba(212,175,55,0.35)]'
              : 'text-[#D4AF37] hover:border-[#D4AF37] border-[#D4AF37]/30 bg-[#101624]'
          }`}
        >
          <Eye className="w-3.5 h-3.5 shrink-0" />
          <span>Œil de Dieu</span>
        </button>

        {/* CATEGORY FILTER CHIPS */}
        <div className="flex items-center gap-1 py-0.5 border-r border-[#D4AF37]/25 pr-2 mr-1 shrink-0">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-2 py-1 rounded-md text-[10px] font-mono font-bold transition-all cursor-pointer shrink-0 whitespace-nowrap ${
              selectedCategory === 'all'
                ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                : 'text-gray-300 hover:text-white bg-[#101624] border border-white/10'
            }`}
          >
            Tous ({FOUNDER_MODULES.length})
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('governance')}
            className={`px-2 py-1 rounded-md text-[10px] font-mono font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
              selectedCategory === 'governance'
                ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                : 'text-[#D4AF37] hover:text-white bg-[#101624] border border-[#D4AF37]/25'
            }`}
          >
            <span>🏛️</span>
            <span>Gouvernance</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('security')}
            className={`px-2 py-1 rounded-md text-[10px] font-mono font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
              selectedCategory === 'security'
                ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                : 'text-gray-300 hover:text-white bg-[#101624] border border-white/10'
            }`}
          >
            <span>🛡️</span>
            <span>Sécurité</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('territory')}
            className={`px-2 py-1 rounded-md text-[10px] font-mono font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
              selectedCategory === 'territory'
                ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                : 'text-gray-300 hover:text-white bg-[#101624] border border-white/10'
            }`}
          >
            <span>🗺️</span>
            <span>Territoire</span>
          </button>
          <button
            type="button"
            onClick={() => setSelectedCategory('support')}
            className={`px-2 py-1 rounded-md text-[10px] font-mono font-bold transition-all flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap ${
              selectedCategory === 'support'
                ? 'bg-[#D4AF37] text-black font-extrabold shadow-xs'
                : 'text-gray-300 hover:text-white bg-[#101624] border border-white/10'
            }`}
          >
            <span>💬</span>
            <span>Support</span>
          </button>
        </div>

        {filteredModules.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const badgeCount = getBadgeCount(tab.badgeKey);

          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[36px] py-1 px-2.5 sm:px-3 rounded-lg font-mono text-xs font-extrabold transition-all whitespace-nowrap flex items-center gap-1.5 shrink-0 relative cursor-pointer border ${
                isActive 
                  ? 'bg-gradient-to-r from-[#D4AF37] to-[#F5D061] text-black border-[#F5D061] shadow-[0_0_12px_rgba(212,175,55,0.35)]' 
                  : 'text-gray-300 hover:text-white bg-[#101624] border-[#D4AF37]/20 hover:border-[#D4AF37]/60'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-black' : ''}`} style={{ color: isActive ? '#000000' : tab.colorHex }} />
              <span>{tab.label}</span>
              {Boolean(badgeCount > 0) && (
                <span className={`px-1.5 py-0.2 rounded-full text-[9px] font-black font-mono shrink-0 ${
                  isActive ? 'bg-black text-[#D4AF37]' : 'bg-red-500 text-white shadow-sm'
                }`}>
                  {formatPendingBadge(badgeCount)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* MOBILE ANDROID-FIRST FLOATING BOTTOM NAVIGATION BAR (< md) */}
      <div className={`md:hidden fixed bottom-2 left-0 right-0 z-40 flex flex-col items-center transition-all duration-300 ${isCollapsed ? 'pb-6' : 'pb-2'}`}>
        
        {/* Navigation Bar wrapper */}
        <nav className={`w-[calc(100%-1.5rem)] max-w-sm bg-white/95 dark:bg-[#080B12]/95 backdrop-blur-xl border border-[#E5E0D5] dark:border-[#D4AF37]/30 rounded-full py-1 px-4 shadow-[0_12px_45px_rgba(0,0,0,0.6)] dark:shadow-[0_12px_50px_rgba(0,0,0,0.9)] transition-all duration-300 ${isCollapsed ? 'hidden' : 'flex items-center justify-around h-14'}`}>
          
          {/* 1. Vue (Overview) */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('overview');
              setIsPlusMenuOpen(false);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl transition-all min-h-[44px] min-w-[44px] ${
              activeTab === 'overview' && !isPlusMenuOpen
                ? 'text-[#8A6A12] dark:text-[#D4AF37] font-extrabold scale-105'
                : 'text-[#57524D] dark:text-gray-400 hover:text-[#171513] dark:hover:text-white'
            }`}
          >
            <Crown className="w-5 h-5" />
            <span className="text-[10px] font-mono font-bold">Vue</span>
          </button>

          {/* 2. Incidents */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('emergency');
              setIsPlusMenuOpen(false);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl transition-all min-h-[44px] min-w-[44px] relative ${
              activeTab === 'emergency' && !isPlusMenuOpen
                ? 'text-[#D4AF37] font-extrabold scale-105'
                : 'text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
            }`}
          >
            <div className="relative">
              <AlertOctagon className="w-5 h-5" />
              {Boolean(getBadgeCount('critical') > 0) && (
                <span className="absolute -top-1 -right-2 px-1 py-0.2 rounded-full text-[8px] font-black font-mono bg-red-500 text-white shadow-sm">
                  {formatPendingBadge(getBadgeCount('critical'))}
                </span>
              )}
            </div>
            <span className="text-[10px] font-mono font-bold">Incidents</span>
          </button>

          {/* 3. Sentinelles */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('sentinels');
              setIsPlusMenuOpen(false);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl transition-all min-h-[44px] min-w-[44px] relative ${
              activeTab === 'sentinels' && !isPlusMenuOpen
                ? 'text-[#D4AF37] font-extrabold scale-105'
                : 'text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
            }`}
          >
            <div className="relative">
              <ShieldCheck className="w-5 h-5" />
              {Boolean(getBadgeCount('sentinels') > 0) && (
                <span className="absolute -top-1 -right-2 px-1 py-0.2 rounded-full text-[8px] font-black font-mono bg-red-500 text-white shadow-sm">
                  {formatPendingBadge(getBadgeCount('sentinels'))}
                </span>
              )}
            </div>
            <span className="text-[10px] font-mono font-bold">Sentinelles</span>
          </button>

          {/* 4. Support */}
          <button
            type="button"
            onClick={() => {
              setActiveTab('support');
              setIsPlusMenuOpen(false);
            }}
            className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl transition-all min-h-[44px] min-w-[44px] relative ${
              activeTab === 'support' && !isPlusMenuOpen
                ? 'text-[#D4AF37] font-extrabold scale-105'
                : 'text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
            }`}
          >
            <div className="relative">
              <MessageSquare className="w-5 h-5" />
              {Boolean(getBadgeCount('feedback') > 0) && (
                <span className="absolute -top-1 -right-2 px-1 py-0.2 rounded-full text-[8px] font-black font-mono bg-red-500 text-white shadow-sm">
                  {formatPendingBadge(getBadgeCount('feedback'))}
                </span>
              )}
            </div>
            <span className="text-[10px] font-mono font-bold">Support</span>
          </button>

          {/* 5. Plus */}
          <button
            type="button"
            onClick={() => setIsPlusMenuOpen(!isPlusMenuOpen)}
            className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-xl transition-all min-h-[44px] min-w-[44px] ${
              isPlusMenuOpen || !['overview', 'emergency', 'sentinels', 'support'].includes(activeTab)
                ? 'text-[#D4AF37] font-extrabold scale-105'
                : 'text-gray-400 light:text-[#57524D] hover:text-white light:hover:text-[#171513]'
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span className="text-[10px] font-mono font-bold">Plus</span>
          </button>

        </nav>

        {/* Fold / Unfold Control button */}
        <button
          type="button"
          onClick={() => setIsCollapsed(!isCollapsed)}
          className={`p-2 rounded-full bg-white dark:bg-[#0A0A0A] border border-[#E5E0D5] dark:border-gray-800 text-[#D4AF37] flex items-center justify-center shadow-lg active:scale-95 transition-all mt-1.5`}
          title={isCollapsed ? "Déplier la barre de navigation" : "Replier la barre de navigation"}
        >
          {isCollapsed ? <ChevronUp className="w-4 h-4 text-[#D4AF37]" /> : <ChevronDown className="w-4 h-4 text-[#D4AF37]" />}
        </button>

      </div>

      {/* MOBILE "PLUS" BOTTOM SHEET DRAWER MODAL */}
      {isPlusMenuOpen && (
        <div className="md:hidden fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex flex-col justify-end animate-in fade-in">
          <div 
            onClick={() => setIsPlusMenuOpen(false)} 
            className="flex-1" 
          />
          
          <div className="bg-[#0C0F17] light:bg-[#FAF7F0] border-t-2 border-[#D4AF37] rounded-t-3xl p-5 space-y-4 shadow-2xl animate-in slide-in-from-bottom duration-200">
            <div className="flex items-center justify-between border-b border-gray-800 light:border-[#E2DCD2] pb-3">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-[#D4AF37]" />
                <h3 className="text-sm font-black font-serif text-white light:text-[#1C1A17] uppercase">
                  THE THRONE — Modules Complémentaires
                </h3>
              </div>
              <button
                onClick={() => setIsPlusMenuOpen(false)}
                className="p-1.5 rounded-xl bg-gray-900 light:bg-[#EFEAE1] border border-gray-800 light:border-[#E2DCD2] text-gray-400 light:text-[#1C1A17] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Category Filter Chips for Mobile Drawer */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-extrabold shrink-0 transition-all cursor-pointer ${
                  selectedCategory === 'all'
                    ? 'bg-[#D4AF37] text-black shadow-sm'
                    : 'bg-gray-800/80 light:bg-[#EFEAE1] text-gray-300 light:text-[#57524D]'
                }`}
              >
                Tous
              </button>
              <button
                type="button"
                onClick={() => setSelectedCategory('governance')}
                className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-extrabold shrink-0 transition-all flex items-center gap-1 cursor-pointer ${
                  selectedCategory === 'governance'
                    ? 'bg-[#D4AF37] text-black shadow-sm'
                    : 'bg-gray-800/80 light:bg-[#EFEAE1] text-[#D4AF37] light:text-[#8A6A12]'
                }`}
              >
                <span>🏛️</span>
                <span>Gouvernance</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedCategory('security')}
                className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-extrabold shrink-0 transition-all flex items-center gap-1 cursor-pointer ${
                  selectedCategory === 'security'
                    ? 'bg-[#D4AF37] text-black shadow-sm'
                    : 'bg-gray-800/80 light:bg-[#EFEAE1] text-gray-300 light:text-[#57524D]'
                }`}
              >
                <span>🛡️</span>
                <span>Sécurité</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedCategory('territory')}
                className={`px-2.5 py-1 rounded-xl text-[10px] font-mono font-extrabold shrink-0 transition-all flex items-center gap-1 cursor-pointer ${
                  selectedCategory === 'territory'
                    ? 'bg-[#D4AF37] text-black shadow-sm'
                    : 'bg-gray-800/80 light:bg-[#EFEAE1] text-gray-300 light:text-[#57524D]'
                }`}
              >
                <span>🗺️</span>
                <span>Territoire</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 max-h-[60vh] overflow-y-auto pr-1">
              {FOUNDER_MODULES
                .filter(m => !['overview', 'emergency', 'sentinels', 'support'].includes(m.id))
                .filter(item => {
                  if (selectedCategory === 'all') return true;
                  if (selectedCategory === 'governance') {
                    return item.categoryLabel.toLowerCase().includes('gouvernance') || ['governance', 'deployment'].includes(item.category);
                  }
                  if (selectedCategory === 'security') {
                    return ['emergency', 'security', 'moderation'].includes(item.category);
                  }
                  if (selectedCategory === 'territory') {
                    return ['territory', 'mobility', 'map'].includes(item.category);
                  }
                  if (selectedCategory === 'support') {
                    return ['support', 'alerts', 'broadcast'].includes(item.category);
                  }
                  if (selectedCategory === 'finance') {
                    return ['finance', 'business'].includes(item.category);
                  }
                  return true;
                })
                .map((item) => {
                const Icon = item.icon;
                const isItemActive = activeTab === item.id;
                const badgeCount = getBadgeCount(item.badgeKey);
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setIsPlusMenuOpen(false);
                    }}
                    className={`p-3 rounded-2xl border text-left space-y-1 transition-all min-h-[56px] ${
                      isItemActive 
                        ? 'bg-[#D4AF37]/20 border-[#D4AF37] text-white light:text-[#1C1A17] shadow-sm' 
                        : 'bg-gray-900/80 light:bg-[#FFFFFF] border-gray-800 light:border-[#E2DCD2] text-gray-300 light:text-[#1C1A17] hover:border-[#D4AF37]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-2">
                        <Icon className="w-4 h-4 shrink-0" style={{ color: item.colorHex }} />
                        <span className="font-extrabold text-xs leading-tight">{item.label}</span>
                      </div>
                      {Boolean(badgeCount > 0) && (
                        <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black font-mono bg-red-500 text-white shadow-sm shrink-0">
                          {formatPendingBadge(badgeCount)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between pt-0.5">
                      <span className="text-[10px] text-gray-400 light:text-[#6B645C] block font-mono line-clamp-1">{item.desc}</span>
                      <span className={`text-[8px] font-mono font-bold px-1.5 py-0.2 rounded uppercase border ${item.badgeClass}`}>
                        {item.categoryLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Large full-width gold Back Button inside Plus modules drawer */}
            <div className="pt-4 pb-2 border-t border-gray-800 light:border-[#E2DCD2] mt-2">
              <button
                type="button"
                onClick={() => {
                  setIsPlusMenuOpen(false);
                  if (onBack) onBack();
                }}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] via-[#F5D061] to-[#D4AF37] hover:brightness-105 text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-[#D4AF37]/10 transition-all active:scale-95 cursor-pointer min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4 text-black shrink-0" />
                <span>Retour à l'application AfriSOS</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
