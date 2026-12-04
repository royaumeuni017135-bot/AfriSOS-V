import React, { useEffect, useState } from 'react';
import { Store, Coins, ShoppingBag, Palette, Bot, Hash, ShieldCheck, Crown, ListChecks, ChevronRight, UserRound } from 'lucide-react';
import { PageHeader } from '../Navigation/PageHeader';
import { useAuth } from '../../context/AuthContext';
import { useModuleRegistry, useSubFeature } from '../../context/ModuleRegistryContext';
import { subscribeToTokenWallet } from '../../services/walletService';
import { PublicationService } from '../../services/PublicationService';
import { isSupremeFounder } from '../../config/founder';
import { CosmeticTokenSatchelModal } from '../Wallet/CosmeticTokenSatchelModal';
import { GrandeBoutiqueModal, type ShopTab } from '../profile/GrandeBoutiqueModal';
import { prefetchStyleCatalog } from '../profile/StyleShopModal';
import { SecurityPackModal } from '../SecurityPackModal';
import { CustomWatcherNumberModal } from '../CustomWatcherNumberModal';
import { ManageSubscriptionsPage } from '../ManageSubscriptionsPage';
import { TokenTermsNotice } from '../TokenTermsNotice';

interface BoutiqueViewProps {
  userId: string;
  userName?: string;
  /** Ouvre la page « Offres & abonnements ». */
  onOpenPlans?: () => void;
  onBack: () => void;
}

interface ShopCard {
  id: string;
  title: string;
  text: string;
  Icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  badge?: string;
}

const CARD = 'w-full p-4 rounded-2xl bg-[var(--card)] border border-[var(--card-border)] hover:border-[var(--gold)]/60 flex items-center gap-3 text-left active:scale-[0.99] transition-all cursor-pointer min-h-[64px]';

/**
 * Boutique unique d'AfriSOS : remplace l'ancien Portefeuille.
 * Aucun solde en FCFA n'est gardé : les jetons s'achètent directement par Mobile Money (SasPay),
 * puis servent à payer les articles des boutiques dédiées. Les offres et abonnements se paient aussi en direct.
 */
export const BoutiqueView: React.FC<BoutiqueViewProps> = ({ userId, onOpenPlans, onBack }) => {
  const { user: authUser, isGuest } = useAuth();
  const { isModuleVisible, isModuleCitizenVisible, getModuleStatus, isSuperFounder } = useModuleRegistry();
  const raphaelShopSub = useSubFeature('raphael_shop');

  const [tokenBalance, setTokenBalance] = useState(0);
  const [satchelOpen, setSatchelOpen] = useState(false);
  const [shopTab, setShopTab] = useState<ShopTab | null>(null);
  const [packsOpen, setPacksOpen] = useState(false);
  const [watcherOpen, setWatcherOpen] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);

  useEffect(() => {
    if (!userId || isGuest) { setTokenBalance(0); return; }
    const unsub = subscribeToTokenWallet(userId, (b) => setTokenBalance(Number(b) || 0));
    return () => { try { unsub?.(); } catch { /* ignoré */ } };
  }, [userId, isGuest]);

  const isFounder = isSuperFounder || isSupremeFounder(authUser) || PublicationService.isFounder(authUser?.email, authUser);
  const visible = (id: string) => (typeof isModuleVisible === 'function' ? isModuleVisible(id) : false);

  // Mêmes règles d'affichage que l'ancien Portefeuille (chaque module garde son interrupteur Fondateur).
  const rawSatchel = getModuleStatus('cosmetic_token_satchel') || 'COMING_SOON';
  const rawAvatarShop = getModuleStatus('avatar_shop') || 'ACTIVE';
  const satchelStatus = rawSatchel !== 'ACTIVE' ? rawSatchel : rawAvatarShop;
  const satchelCitizenVisible = isModuleCitizenVisible('cosmetic_token_satchel') && isModuleCitizenVisible('avatar_shop');
  const showTokens = !(satchelStatus === 'INACTIVE' || rawAvatarShop === 'INACTIVE' || ((satchelStatus === 'HIDDEN' || rawAvatarShop === 'HIDDEN' || !satchelCitizenVisible) && !isFounder));

  const showMainShop = !isGuest && visible('main_shop');
  const showAvatars = visible('avatar_shop');
  const showStyle = visible('style_shop');
  const showRaphael = isFounder || (raphaelShopSub.visible && raphaelShopSub.active);
  const showWatcher = !isGuest && visible('custom_watcher_numbers');

  const rawPack = getModuleStatus('security_pack') || 'COMING_SOON';
  const rawMonet = getModuleStatus('monetization') || 'ACTIVE';
  const packStatus = rawPack !== 'ACTIVE' ? rawPack : rawMonet;
  const showPack = packStatus !== 'INACTIVE' && rawMonet !== 'INACTIVE' &&
    ((packStatus !== 'HIDDEN' && rawMonet !== 'HIDDEN' && isModuleCitizenVisible('security_pack') && isModuleCitizenVisible('monetization')) || isFounder);
  const showOffers = rawMonet !== 'INACTIVE' && (rawMonet !== 'HIDDEN' || isFounder);

  // Le catalogue Style se charge pendant que la personne regarde la Boutique : il s'ouvre ensuite sans attente.
  useEffect(() => { if (!isGuest && showMainShop && showStyle) prefetchStyleCatalog(); }, [isGuest, showMainShop, showStyle]);

  const cosmetics: ShopCard[] = [];
  if (showMainShop && showAvatars) cosmetics.push({ id: 'avatars', title: 'Avatars', text: 'Avatars 3D, cadres et auras, payés avec tes jetons.', Icon: UserRound, onClick: () => setShopTab('avatars') });
  if (showMainShop && showStyle) cosmetics.push({ id: 'style', title: 'Style', text: 'Personnalise l\'apparence de ton profil, payé avec tes jetons.', Icon: Palette, onClick: () => setShopTab('style') });
  if (showMainShop && showRaphael) cosmetics.push({ id: 'raphael', title: 'Raphaël', text: 'Les compétences de ton assistant, payées avec tes jetons.', Icon: Bot, onClick: () => setShopTab('raphael') });
  if (showWatcher) cosmetics.push({ id: 'watcher', title: 'Numéro de Veilleur', text: 'Choisis un numéro d\'exception pour ton pseudo public.', Icon: Hash, onClick: () => setWatcherOpen(true) });

  const protection: ShopCard[] = [];
  if (showPack) protection.push({ id: 'pack', title: 'Pack Sécurité', text: 'Plus de SOS et de SMS automatiques vers tes contacts de confiance.', Icon: ShieldCheck, onClick: () => setPacksOpen(true) });
  if (showOffers) protection.push({ id: 'offers', title: 'Offres & abonnements', text: 'Pass, plans Family, Chauffeur, Pro : tous les tarifs en un endroit.', Icon: Crown, onClick: () => onOpenPlans?.() });
  if (!isGuest) protection.push({ id: 'manage', title: 'Gérer mes abonnements', text: 'Tes abonnements actifs, l\'historique, résilier ou renouveler.', Icon: ListChecks, onClick: () => setManageOpen(true) });

  const renderCard = (c: ShopCard) => (
    <button key={c.id} type="button" onClick={c.onClick} data-testid={`boutique-${c.id}`} className={CARD}>
      <span className="w-11 h-11 rounded-xl bg-[var(--gold)]/15 border border-[var(--gold)]/35 flex items-center justify-center shrink-0 text-[var(--gold)]">
        <c.Icon className="w-5 h-5" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-black text-[var(--text-primary)]">{c.title}</span>
        <span className="block text-xs leading-snug text-[var(--text-secondary)] mt-0.5">{c.text}</span>
      </span>
      <ChevronRight className="w-5 h-5 text-[var(--text-secondary)] shrink-0" />
    </button>
  );

  const sectionTitle = 'text-xs font-extrabold uppercase tracking-wider text-[var(--gold)] px-1';

  return (
    <div id="page-container-boutique" data-testid="boutique-page" className="w-full flex flex-col pb-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+24px)]">
      <PageHeader title="Boutique" subtitle="Tout ce qui s'achète dans AfriSOS" icon={Store} onBack={onBack} />

      <div className="space-y-5">
        {isGuest && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-sm text-[var(--text-primary)]" data-testid="boutique-guest">
            Connecte-toi pour acheter dans la boutique.
          </div>
        )}

        {showTokens && (
          <section className="space-y-2" aria-label="Jetons">
            <h2 className={sectionTitle}>Mes jetons</h2>
            <div className="p-4 rounded-3xl bg-[var(--card)] border border-[var(--gold)]/40 space-y-3">
              <div className="flex items-center gap-3">
                <span className="w-12 h-12 rounded-2xl bg-[var(--gold)]/15 border border-[var(--gold)]/35 flex items-center justify-center text-[var(--gold)] shrink-0"><Coins className="w-6 h-6" /></span>
                <div className="min-w-0">
                  <p className="text-xs text-[var(--text-secondary)]">Ton solde</p>
                  <p className="text-3xl font-serif font-black text-[var(--gold)] leading-none" data-testid="boutique-token-balance">
                    {tokenBalance.toLocaleString('fr-FR')} <span className="text-sm font-mono text-[var(--text-primary)]">jetons</span>
                  </p>
                </div>
              </div>
              <p className="text-xs leading-snug text-[var(--text-secondary)]">
                Les jetons servent à payer les articles de la boutique. Tu les achètes directement par Mobile Money : aucun argent n'est gardé sur ton compte.
              </p>
              <button
                type="button"
                onClick={() => setSatchelOpen(true)}
                disabled={isGuest}
                data-testid="boutique-buy-tokens"
                className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-amber-500 to-[#D4AF37] text-black font-extrabold text-sm flex items-center justify-center gap-2 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" /> Acheter des jetons
              </button>
              <TokenTermsNotice />
            </div>
          </section>
        )}

        {cosmetics.length > 0 && (
          <section className="space-y-2" aria-label="Cosmétiques et profil">
            <h2 className={sectionTitle}>Apparence et profil</h2>
            <div className="space-y-2">{cosmetics.map(renderCard)}</div>
          </section>
        )}

        {protection.length > 0 && (
          <section className="space-y-2" aria-label="Protection et abonnements">
            <h2 className={sectionTitle}>Protection et abonnements</h2>
            <div className="space-y-2">{protection.map(renderCard)}</div>
          </section>
        )}

        {!showTokens && cosmetics.length === 0 && protection.length === 0 && (
          <p className="text-sm text-[var(--text-secondary)] p-3" data-testid="boutique-empty">La boutique ouvrira bientôt.</p>
        )}
      </div>

      <CosmeticTokenSatchelModal
        isOpen={satchelOpen}
        onClose={() => setSatchelOpen(false)}
        currentUserId={userId}
        availableXofBalance={0}
        isFounder={isFounder}
        directOnly
      />
      <GrandeBoutiqueModal
        key={shopTab || 'none'}
        isOpen={shopTab !== null}
        onClose={() => setShopTab(null)}
        userId={userId}
        isFounder={isFounder}
        showAvatars={showAvatars}
        showStyle={showStyle}
        initialTab={shopTab || undefined}
        avatarProps={{ userAvatarUrl: (authUser as any)?.avatar, currentFrameId: (authUser as any)?.avatarFrameId, currentAuraId: (authUser as any)?.avatarAuraId, currentAccessoryId: (authUser as any)?.avatarAccessoryId }}
      />
      <SecurityPackModal isOpen={packsOpen} onClose={() => setPacksOpen(false)} />
      {showWatcher && (
        <CustomWatcherNumberModal isOpen={watcherOpen} onClose={() => setWatcherOpen(false)} currentUser={authUser} />
      )}
      <ManageSubscriptionsPage isOpen={manageOpen} onClose={() => setManageOpen(false)} onOpenFamily={() => { setManageOpen(false); onOpenPlans?.(); }} />
    </div>
  );
};
