import React, { useEffect, useState } from 'react';
import { X, Coins } from 'lucide-react';
import { auth } from '../../config/firebase';
import { subscribeToTokenWallet } from '../../services/walletService';
import { useModuleRegistry, useSubFeature } from '../../context/ModuleRegistryContext';
import { RaphaelProgressService } from '../../services/RaphaelProgressService';
import type { RaphaelProgress, RaphaelSkillNode } from '../../types/raphaelProgress';
import { AvatarShopModal } from '../Avatars/AvatarShopModal';
import { StyleShopModal } from './StyleShopModal';
import { RaphaelSkillShopModal } from '../Copilot/RaphaelSkillShopModal';

export type ShopTab = 'avatars' | 'style' | 'raphael';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  isFounder?: boolean;
  /** Onglets réellement disponibles (chaque sous-boutique garde son propre interrupteur). */
  showAvatars: boolean;
  showStyle: boolean;
  /** false = boutique du profil (Avatars + Style seulement). Raphaël vit dans la grande Boutique. */
  allowRaphael?: boolean;
  /** true = un seul rayon (celui de initialTab), sans onglets. */
  single?: boolean;
  title?: string;
  avatarProps?: {
    userAvatarUrl?: string;
    currentFrameId?: string;
    currentAuraId?: string;
    currentAccessoryId?: string;
  };
  onChanged?: () => void;
  initialTab?: ShopTab;
}

/**
 * Grande boutique : une seule porte vers les sous-boutiques (Avatars, Style, Raphaël).
 * Aucune copie du catalogue : chaque onglet affiche la sous-boutique elle-même, avec ses propres routes serveur
 * (achat transactionnel, déjà-possédé refusé, un seul portefeuille de jetons). Donc pas de double achat ni de désynchronisation.
 */
export const GrandeBoutiqueModal: React.FC<Props> = ({
  isOpen, onClose, userId, isFounder = false, showAvatars, showStyle, avatarProps, onChanged, initialTab, allowRaphael = true, single = false, title = 'Boutique'
}) => {
  const registry = useModuleRegistry();
  const shopSub = useSubFeature('raphael_shop');
  const skillsMod: any = registry.getModule ? registry.getModule('raphael_skills') : undefined;
  const skillsMode = (skillsMod?.mode as string) || (skillsMod?.status as string) || 'COMING_SOON';
  const showRaphael = allowRaphael && (isFounder || (shopSub.visible && shopSub.active && Boolean(shopSub.module) && skillsMode === 'ACTIVE'));

  const tabs: Array<{ id: ShopTab; label: string; icon: string }> = [];
  if (showAvatars) tabs.push({ id: 'avatars', label: 'Avatars', icon: '🧑‍🎤' });
  if (showStyle) tabs.push({ id: 'style', label: 'Style', icon: '🎨' });
  if (showRaphael) tabs.push({ id: 'raphael', label: 'Raphaël', icon: '🤖' });

  const onlyTabs = single && initialTab ? tabs.filter((t) => t.id === initialTab) : tabs;
  const [tab, setTab] = useState<ShopTab | null>(initialTab || null);
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    if (!isOpen) { setWarm(false); return; }
    const t = setTimeout(() => setWarm(true), 450);
    return () => clearTimeout(t);
  }, [isOpen]);
  const [balance, setBalance] = useState<number | null>(null);
  const [progress, setProgress] = useState<RaphaelProgress | null>(null);
  const [skillNodes, setSkillNodes] = useState<RaphaelSkillNode[]>([]);

  const activeTab: ShopTab | null = tab && onlyTabs.some((t) => t.id === tab) ? tab : (onlyTabs[0]?.id ?? null);

  // Un seul solde de jetons, en direct, partagé par tous les onglets.
  useEffect(() => {
    if (!isOpen || !userId) return;
    const unsub = subscribeToTokenWallet(userId, (b) => setBalance(b), () => setBalance(0));
    return () => { try { unsub(); } catch { /* ignore */ } };
  }, [isOpen, userId]);

  const loadRaphael = async () => {
    try {
      const [p, s] = await Promise.all([RaphaelProgressService.getProgress(), RaphaelProgressService.getSkillTree()]);
      setProgress(p);
      setSkillNodes(s);
    } catch (e) {
      console.warn('[GrandeBoutique] Raphaël indisponible', e);
    }
  };
  useEffect(() => {
    if (isOpen && showRaphael && activeTab === 'raphael') loadRaphael();
  }, [isOpen, showRaphael, activeTab]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="grande-boutique"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl h-[94vh] sm:h-[85vh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[#D4AF37]/50 bg-white dark:bg-[#0A0D14] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-4 py-1.5 border-b border-gray-200 dark:border-gray-800">
          <h2 className="text-base font-black font-serif text-[#171513] dark:text-white">{title}</h2>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-50 dark:bg-black/60 border border-[#D4AF37]/50 text-[#8A6A12] dark:text-[#D4AF37] font-black text-xs" data-testid="grande-boutique-balance">
              <Coins className="w-3.5 h-3.5" />
              <span>{balance === null ? '…' : balance.toLocaleString('fr-FR')}</span>
            </div>
            <button type="button" onClick={onClose} aria-label="Fermer la boutique" className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#171513] dark:text-white cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {onlyTabs.length === 0 ? (
          <p className="p-6 text-xs text-center text-[#57524D] dark:text-[#CBD5E1]">Aucune boutique n'est ouverte pour le moment.</p>
        ) : (
          <>
            {!single && <div className="grid gap-1.5 p-1.5 border-b border-gray-200 dark:border-gray-800" style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }} role="tablist" aria-label="Sous-boutiques">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === t.id}
                  data-testid={`grande-boutique-tab-${t.id}`}
                  onClick={() => setTab(t.id)}
                  className={`min-h-[40px] rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border ${
                    activeTab === t.id
                      ? 'bg-[#D4AF37] border-[#D4AF37] text-black font-black'
                      : 'border-gray-300 dark:border-gray-700 text-[#171513] dark:text-[#CBD5E1]'
                  }`}
                >
                  <span aria-hidden>{t.icon}</span>
                  <span>{t.label}</span>
                </button>
              ))}
            </div>}

            <div className="relative flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-2" style={{ WebkitOverflowScrolling: 'touch' }}>
              {!warm && (
                <div className="absolute inset-0 z-10 flex items-center justify-center bg-white dark:bg-[#0A0D14]" data-testid="grande-boutique-loading">
                  <span className="w-9 h-9 rounded-full border-[3px] border-[#D4AF37] border-t-transparent animate-spin" />
                </div>
              )}
              {activeTab === 'avatars' && (
                <AvatarShopModal
                  key="avatars"
                  embedded
                  isOpen
                  onClose={onClose}
                  currentUserId={userId}
                  isFounder={isFounder}
                  userAvatarUrl={avatarProps?.userAvatarUrl}
                  currentFrameId={avatarProps?.currentFrameId}
                  currentAuraId={avatarProps?.currentAuraId}
                  currentAccessoryId={avatarProps?.currentAccessoryId}
                />
              )}
              {activeTab === 'style' && (
                <StyleShopModal key="style" embedded isOpen onClose={onClose} onChanged={onChanged} />
              )}
              {activeTab === 'raphael' && (
                <RaphaelSkillShopModal
                  key="raphael"
                  embedded
                  isOpen
                  onClose={onClose}
                  skillNodes={skillNodes}
                  progress={progress}
                  onPurchaseSuccess={() => { loadRaphael(); onChanged?.(); }}
                />
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default GrandeBoutiqueModal;
