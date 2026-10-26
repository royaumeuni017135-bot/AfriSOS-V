import React, { useState, useMemo } from 'react';
import { 
  Crown, 
  Eye, 
  Search, 
  X, 
  Compass, 
  ShieldCheck, 
  AlertOctagon, 
  MessageSquare, 
  Wallet,
  Activity,
  Layers,
  ArrowUpDown
} from 'lucide-react';
import { FOUNDER_MODULES, sortFounderModules } from './founderModules';
import { FounderTab } from './founderTypes';
import { useFounderPendingCounts, formatPendingBadge } from '../../hooks/useFounderPendingCounts';

interface FounderDesktopSidebarNavProps {
  activeTab: FounderTab;
  setActiveTab: (tab: FounderTab) => void;
  criticalIncidentsCount?: number;
  pendingModerationCount?: number;
  pendingSentinelsCount?: number;
  className?: string;
}

type CategoryFilter = 'all' | 'governance' | 'security' | 'territory' | 'finance' | 'support' | 'system';

export const FounderDesktopSidebarNav: React.FC<FounderDesktopSidebarNavProps> = ({
  activeTab,
  setActiveTab,
  criticalIncidentsCount: _critCount,
  pendingModerationCount: _modCount,
  pendingSentinelsCount: _sentCount,
  className = ''
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('all');
  const [sortBy, setSortBy] = useState<'priority' | 'alpha'>('priority');
  const { counts } = useFounderPendingCounts();

  const getBadgeCount = (key?: string): number => {
    if (!counts) return 0;
    if (key === 'critical' || key === 'emergency') return counts.emergency || 0;
    if (key === 'moderation') return counts.moderation || 0;
    if (key === 'sentinels') return counts.sentinels || 0;
    if (key === 'finance') return counts.finance || 0;
    if (key === 'services') return counts.services || 0;
    if (key === 'feedback' || key === 'support') return counts.feedback || 0;
    if (key === 'business') return counts.business || 0;
    return 0;
  };

  const sortedModules = useMemo(
    () => sortFounderModules(FOUNDER_MODULES, sortBy),
    [sortBy]
  );

  const filteredModules = sortedModules.filter((item) => {
    // 1. Category Filter
    if (selectedCategory !== 'all') {
      if (selectedCategory === 'governance') {
        const isGov = item.categoryLabel.toLowerCase().includes('gouvernance') || 
                      ['governance', 'deployment', 'users'].includes(item.category);
        if (!isGov) return false;
      } else if (selectedCategory === 'security') {
        if (!['emergency', 'security', 'moderation'].includes(item.category)) return false;
      } else if (selectedCategory === 'territory') {
        if (!['territory', 'mobility', 'map'].includes(item.category)) return false;
      } else if (selectedCategory === 'finance') {
        if (!['finance', 'business'].includes(item.category)) return false;
      } else if (selectedCategory === 'support') {
        if (!['support', 'alerts', 'broadcast'].includes(item.category)) return false;
      } else if (selectedCategory === 'system') {
        if (!['system', 'intelligence'].includes(item.category)) return false;
      }
    }

    // 2. Search Query Filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchLabel = item.label.toLowerCase().includes(q);
      const matchDesc = item.desc.toLowerCase().includes(q);
      const matchCat = item.categoryLabel.toLowerCase().includes(q);
      if (!matchLabel && !matchDesc && !matchCat) return false;
    }

    return true;
  });

  return (
    <nav 
      aria-label="Navigation interne du Trône Fondateur"
      className={`w-64 lg:w-72 xl:w-80 shrink-0 h-full border-r border-[#E5E0D5] dark:border-gray-800/80 bg-white dark:bg-[#070A10] flex flex-col select-none overflow-hidden transition-colors ${className}`}
    >
      {/* 1. Header du panneau interne */}
      <div className="p-3.5 border-b border-[#E5E0D5] dark:border-gray-800/80 space-y-2.5 shrink-0 bg-[#FAF7F0]/50 dark:bg-black/20">
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-1.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-[#8A6A12] dark:text-[#D4AF37] shrink-0">
              <Crown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-[9px] font-mono font-bold tracking-widest text-[#8A6A12] dark:text-[#D4AF37] uppercase block truncate">
                Centre Fondateur
              </span>
              <h2 className="text-xs font-black font-serif uppercase tracking-tight text-[#171513] dark:text-white leading-none truncate">
                Sections & Modules
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setSortBy(prev => (prev === 'priority' ? 'alpha' : 'priority'))}
              className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-white dark:bg-gray-900 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 hover:border-[#D4AF37] flex items-center gap-1 cursor-pointer transition-all"
              title="Trier par importance ou de A à Z"
            >
              <ArrowUpDown className="w-2.5 h-2.5" />
              <span>{sortBy === 'priority' ? 'Priorité' : 'A–Z'}</span>
            </button>
            <span className="text-[10px] font-mono font-black px-2 py-0.5 rounded-full bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
              {FOUNDER_MODULES.length}
            </span>
          </div>
        </div>

        {/* Barre de recherche interne */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filtrer les modules..."
            className="w-full pl-8 pr-7 py-1.5 rounded-xl text-xs bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 text-[#171513] dark:text-white placeholder-gray-400 focus:outline-none focus:border-[#D4AF37] transition-all"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-gray-400 hover:text-black dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Raccourcis Souverains d'Élite (Pôles & Œil de Dieu) */}
      <div className="p-2.5 border-b border-[#E5E0D5] dark:border-gray-800/80 space-y-1 shrink-0 bg-white dark:bg-[#070A10]">
        {/* Raccourci 1 : Vue Souveraine Principale */}
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'overview'
              ? 'bg-[#D4AF37] text-black shadow-sm font-extrabold'
              : 'bg-[#FAF7F0] dark:bg-white/5 text-[#171513] dark:text-gray-200 hover:bg-[#EFEAE1] dark:hover:bg-white/10 border border-[#E8E2D8] dark:border-transparent'
          }`}
        >
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4" />
            <span>👑 Vue Souveraine</span>
          </div>
          <span className={`text-[9px] font-mono uppercase px-1.5 py-0.2 rounded font-bold ${
            activeTab === 'overview' ? 'bg-black/20 text-black' : 'text-[#8A6A12] dark:text-[#D4AF37]'
          }`}>
            Cockpit
          </span>
        </button>

        {/* Raccourci 2 : L'Œil de Dieu (Priorité Absolue) */}
        <button
          type="button"
          onClick={() => setActiveTab('gods-eye')}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
            activeTab === 'gods-eye'
              ? 'bg-gradient-to-r from-red-600 via-amber-600 to-red-600 text-white border-transparent shadow-[0_0_15px_rgba(239,68,68,0.35)] scale-[1.01]'
              : 'bg-red-500/10 hover:bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30'
          }`}
        >
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-red-500 dark:text-red-400 animate-pulse" />
            <span className="font-black">👁️ L'Œil de Dieu</span>
          </div>
          <span className="text-[9px] font-mono font-black uppercase px-1.5 py-0.2 rounded bg-red-600 text-white">
            Superviseur
          </span>
        </button>

        {/* Raccourci 3 : Pôles de Commandement */}
        <button
          type="button"
          onClick={() => setActiveTab('poles')}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'poles'
              ? 'bg-[#D4AF37] text-black shadow-sm font-extrabold'
              : 'bg-[#FAF7F0] dark:bg-white/5 text-[#57524D] dark:text-gray-300 hover:text-black dark:hover:text-white hover:bg-[#EFEAE1] dark:hover:bg-white/10 border border-[#E8E2D8] dark:border-transparent'
          }`}
        >
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
            <span>🧭 Pôles Stratégiques</span>
          </div>
          <span className="text-[9px] font-mono uppercase text-[#8A6A12] dark:text-[#D4AF37]">
            4 pôles
          </span>
        </button>
      </div>

      {/* 3. Filtres par catégorie */}
      <div className="px-2.5 py-2 border-b border-[#E5E0D5] dark:border-gray-800/80 flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0 bg-[#FAF7F0]/40 dark:bg-black/10">
        {[
          { id: 'all' as CategoryFilter, label: 'Tous' },
          { id: 'governance' as CategoryFilter, label: '🏛️ Gouvernance' },
          { id: 'security' as CategoryFilter, label: '🛡️ Sécurité' },
          { id: 'territory' as CategoryFilter, label: '🗺️ Territoire' },
          { id: 'finance' as CategoryFilter, label: '💰 Finance' },
          { id: 'support' as CategoryFilter, label: '💬 Support' },
          { id: 'system' as CategoryFilter, label: '⚡ Système' }
        ].map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.id)}
            className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold whitespace-nowrap transition-all cursor-pointer shrink-0 ${
              selectedCategory === cat.id
                ? 'bg-[#D4AF37] text-black font-extrabold shadow-2xs'
                : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/5'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* 4. Liste complète et défilante des 28 modules */}
      <div className="flex-1 overflow-y-auto no-scrollbar p-2 space-y-1">
        {filteredModules.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const badgeCount = getBadgeCount(item.badgeKey);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-all group cursor-pointer text-left ${
                isActive
                  ? 'bg-[#D4AF37]/15 dark:bg-[#D4AF37]/20 text-[#8A6A12] dark:text-[#D4AF37] font-black border-l-4 border-[#D4AF37] shadow-xs'
                  : 'text-[#57524D] dark:text-gray-300 hover:text-[#171513] dark:hover:text-white hover:bg-[#FAF7F0] dark:hover:bg-white/5 border border-transparent'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span 
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 border transition-transform group-hover:scale-105 ${
                    isActive 
                      ? 'bg-[#D4AF37] text-black border-[#D4AF37]' 
                      : 'bg-[#FAF7F0] dark:bg-white/5 border-[#E5E0D5] dark:border-gray-800'
                  }`}
                  style={{ color: isActive ? '#000000' : item.colorHex }}
                >
                  <Icon className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold leading-tight flex items-center gap-1.5">
                    <span className="truncate">{item.label}</span>
                  </div>
                  <div className="text-[10px] text-[#857F76] dark:text-gray-400 truncate leading-tight font-mono pt-0.5">
                    {item.desc}
                  </div>
                </div>
              </div>

              {Boolean(badgeCount > 0) && (
                <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black font-mono bg-red-600 text-white shadow-xs shrink-0 ml-1.5">
                  {formatPendingBadge(badgeCount)}
                </span>
              )}
            </button>
          );
        })}

        {filteredModules.length === 0 && (
          <div className="p-6 text-center text-xs text-gray-400 font-mono italic">
            Aucun module ne correspond au filtre.
          </div>
        )}
      </div>

      {/* 5. Bas de page du menu interne : Badge Souverain */}
      <div className="p-3 border-t border-[#E5E0D5] dark:border-gray-800/80 bg-[#FAF7F0]/60 dark:bg-black/30 shrink-0">
        <div className="flex items-center justify-between text-[10px] font-mono text-[#57524D] dark:text-gray-400">
          <span className="flex items-center gap-1.5 font-bold text-[#8A6A12] dark:text-[#D4AF37]">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Trône Souverain
          </span>
          <span className="uppercase tracking-wider">AfriSOS PC</span>
        </div>
      </div>
    </nav>
  );
};
