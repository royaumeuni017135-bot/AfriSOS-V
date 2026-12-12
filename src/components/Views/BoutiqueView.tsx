import React, { useEffect, useRef, useState } from 'react';
import { useFounderModeActive } from '../../hooks/useFounderMode';
import { useSentinelAccess } from '../../hooks/useSentinelAccess';
import { applyPosterBackdrop } from '../../utils/posterBackdrop';
import { Store, Coins, ShoppingBag, Palette, Bot, Hash, UserRound, Flame, Pencil, Sparkles, Gift, ShieldCheck, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { saveShowcase, uploadShopImage, toggleTrending, setTileImage } from './showcaseActions';
import { TrendingPosters } from './TrendingPosters';
import { DEFAULT_POSTERS, DEFAULT_SHOWCASE, SHOWCASE_DOC, Showcase, ShowcaseItem, ShowcaseTarget, sanitizeShowcase, visibleItems } from '../../config/boutiqueShowcase';
import { ShopShowcaseEditor } from './ShopShowcaseEditor';
import { StatusDotsMenu } from './StatusDotsMenu';
import { PageHeader } from '../Navigation/PageHeader';
import { useAuth } from '../../context/AuthContext';
import { useModuleRegistry, useSubFeature } from '../../context/ModuleRegistryContext';
import { subscribeToTokenWallet } from '../../services/walletService';
import { PublicationService } from '../../services/PublicationService';
import { isSupremeFounder } from '../../config/founder';
import { FounderTestTokens } from '../founder/FounderTestTokens';
import { FounderCopyModules } from '../founder/FounderCopyModules';
import { CosmeticTokenSatchelModal } from '../Wallet/CosmeticTokenSatchelModal';
import { GrandeBoutiqueModal, type ShopTab } from '../profile/GrandeBoutiqueModal';
import { prefetchStyleCatalog } from '../profile/StyleShopModal';
import { CustomWatcherNumberModal } from '../CustomWatcherNumberModal';
import { WheelModal } from '../profile/WheelModal';
import { TokenHistoryModal } from '../TokenHistoryModal';
import { SentinelSpaceCard } from '../sentinel/SentinelSpaceCard';
import { TokenTermsNotice } from '../TokenTermsNotice';

interface BoutiqueViewProps {
  userId: string;
  userName?: string;
  /** Ouvre la page « Offres & abonnements ». */
  onOpenPlans?: () => void;
  onBack: () => void;
}

interface ShopCard {
  id: ShowcaseTarget;
  title: string;
  text: string;
  Icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  /** Dégradé de l'icône (couleurs fixes : lisible en thème clair et sombre). */
  tone: string;
}

const TILE = 'relative w-full overflow-hidden rounded-3xl bg-[var(--card)] border border-[var(--card-border)] hover:border-[var(--gold)]/60 flex flex-col items-start gap-2 text-left active:scale-[0.98] transition-all cursor-pointer min-h-[96px]';

/** Dernière vitrine reçue : la Boutique s'affiche tout de suite avec elle à la réouverture. */
let showcaseCache: Showcase | null = null;

/**
 * Boutique unique d'AfriSOS : remplace l'ancien Portefeuille.
 * Aucun solde en FCFA n'est gardé : les jetons s'achètent directement par Mobile Money (SasPay),
 * puis servent à payer les articles des boutiques dédiées. Les offres et abonnements se paient aussi en direct.
 */
export const BoutiqueView: React.FC<BoutiqueViewProps> = ({ userId, onBack }) => {
  const { user: authUser, isGuest } = useAuth();
  const sentinelAccessShop = useSentinelAccess();
  const { isModuleVisible, isModuleCitizenVisible, getModuleStatus, isSuperFounder, setModuleStatus } = useModuleRegistry();
  const raphaelShopSub = useSubFeature('raphael_shop');

  // Mode Fondateur global (Paramètres, code, 12 h) : désactivé = la Boutique est vue exactement comme par un citoyen.
  const founderView = useFounderModeActive();
  const tileFileRef = useRef<HTMLInputElement>(null);
  const [busyTile, setBusyTile] = useState<string | null>(null);
  const pendingTile = useRef<ShowcaseTarget | null>(null);
  const [tokenBalance, setTokenBalance] = useState(0);
  const [satchelOpen, setSatchelOpen] = useState(false);
  const [shopTab, setShopTab] = useState<ShopTab | null>(null);
  const [watcherOpen, setWatcherOpen] = useState(false);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sentinelNumOpen, setSentinelNumOpen] = useState(false);
  const [showcase, setShowcase] = useState<Showcase>(showcaseCache || DEFAULT_SHOWCASE);
  const [editorOpen, setEditorOpen] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  useEffect(() => {
    let unsub: (() => void) | undefined;
    try {
      unsub = onSnapshot(
        doc(db, SHOWCASE_DOC.collection, SHOWCASE_DOC.id),
        (snap) => { const v = sanitizeShowcase(snap.exists() ? snap.data() : null); showcaseCache = v; setShowcase(v); },
        () => { /* vitrine indisponible : on garde l'affichage par défaut */ }
      );
    } catch { /* ignoré */ }
    return () => { try { unsub?.(); } catch { /* ignoré */ } };
  }, []);

  useEffect(() => {
    if (!userId || isGuest) { setTokenBalance(0); return; }
    const unsub = subscribeToTokenWallet(userId, (b) => setTokenBalance(Number(b) || 0));
    return () => { try { unsub?.(); } catch { /* ignoré */ } };
  }, [userId, isGuest]);

  const realFounder = isSuperFounder || isSupremeFounder(authUser) || PublicationService.isFounder(authUser?.email, authUser);
  const isFounder = realFounder && founderView;
  // En « Mode utilisateur », le Fondateur est jugé comme un citoyen : un module Masqué ou Désactivé disparaît vraiment.
  const cv = (id: string): boolean => {
    if (isFounder) return isModuleCitizenVisible(id);
    if (!realFounder) return isModuleCitizenVisible(id);
    const st = getModuleStatus(id) || 'ACTIVE';
    return st !== 'HIDDEN' && st !== 'INACTIVE';
  };
  const visible = (id: string) => (isFounder ? (typeof isModuleVisible === 'function' ? isModuleVisible(id) : false) : cv(id));

  // Mêmes règles d'affichage que l'ancien Portefeuille (chaque module garde son interrupteur Fondateur).
  const rawSatchel = getModuleStatus('cosmetic_token_satchel') || 'COMING_SOON';
  const rawAvatarShop = getModuleStatus('avatar_shop') || 'ACTIVE';
  const satchelStatus = rawSatchel !== 'ACTIVE' ? rawSatchel : rawAvatarShop;
  const satchelCitizenVisible = cv('cosmetic_token_satchel') && cv('avatar_shop');
  const showTokens = !(satchelStatus === 'INACTIVE' || rawAvatarShop === 'INACTIVE' || ((satchelStatus === 'HIDDEN' || rawAvatarShop === 'HIDDEN' || !satchelCitizenVisible) && !isFounder));

  const showMainShop = !isGuest && visible('main_shop');
  const showAvatars = visible('avatar_shop');
  const showStyle = visible('style_shop');
  const showRaphael = isFounder || (raphaelShopSub.visible && raphaelShopSub.active && (!realFounder || getModuleStatus('raphael_shop') === 'ACTIVE'));
  const showWatcher = !isGuest && visible('custom_watcher_numbers');
  const showWheel = !isGuest && visible('wheel_fortune');
  // Numéro Sentinelle : seulement pour une personne devenue Sentinelle (acceptée, numéro attribué), et quand le module Sentinelles est ouvert.
  const role = String((authUser as any)?.role || '');
  // Numéro Sentinelle : visible seulement si la personne a réellement accès à l'espace Sentinelles (mode Fondateur compris)
  const isSentinelMember = sentinelAccessShop;
  const showSentinelNumber = !isGuest && isSentinelMember && visible('sentinel');

  // Le catalogue Style se charge pendant que la personne regarde la Boutique : il s'ouvre ensuite sans attente.
  useEffect(() => { if (!isGuest && showMainShop && showStyle) prefetchStyleCatalog(); }, [isGuest, showMainShop, showStyle]);

  const cosmetics: ShopCard[] = [];
  if (showMainShop && showAvatars) cosmetics.push({ id: 'avatars', title: 'Avatars', text: 'Avatars 3D, cadres et auras.', Icon: UserRound, tone: 'from-fuchsia-500 to-purple-600', onClick: () => setShopTab('avatars') });
  if (showMainShop && showStyle) cosmetics.push({ id: 'style', title: 'Style', text: 'Change l\'apparence de ton profil.', Icon: Palette, tone: 'from-sky-500 to-indigo-600', onClick: () => setShopTab('style') });
  if (showMainShop && showRaphael) cosmetics.push({ id: 'raphael', title: 'Raphaël', text: 'Les compétences de ton assistant.', Icon: Bot, tone: 'from-emerald-500 to-teal-600', onClick: () => setShopTab('raphael') });
  if (showWatcher) cosmetics.push({ id: 'watcher', title: 'Numéro de Veilleur', text: 'Un numéro d\'exception pour ton pseudo.', Icon: Hash, tone: 'from-amber-500 to-orange-600', onClick: () => setWatcherOpen(true) });

  if (showSentinelNumber) cosmetics.push({ id: 'sentinel_number', title: 'Numéro Sentinelle', text: 'Choisis un numéro favori pour ton nom de Sentinelle.', Icon: ShieldCheck, tone: 'from-emerald-500 to-green-700', onClick: () => setSentinelNumOpen(true) });
  // La Roue : une seule ligne tout en bas de la Boutique
  const wheelCard: ShopCard | null = showWheel ? { id: 'wheel', title: 'Roue à jetons', text: 'Un tour de roue : jetons et articles à gagner.', Icon: Gift, tone: 'from-rose-500 to-orange-500', onClick: () => setWheelOpen(true) } : null;
  const games: ShopCard[] = wheelCard ? [wheelCard] : [];

  const protection: ShopCard[] = [];
  // Les packs (Pack Sécurité, Pack Étudiant…) se trouvent dans Offres & abonnements, pas dans la Boutique.
  // Offres, abonnements et « Gérer mes abonnements » ont leur propre page (menu Offres) : pas de doublon ici.

  const tokensCard: ShopCard | null = showTokens && !isGuest
    ? { id: 'tokens', title: 'Jetons', text: 'Achète des jetons par Mobile Money.', Icon: Coins, tone: 'from-amber-400 to-yellow-600', onClick: () => setSatchelOpen(true) }
    : null;
  const allCards: ShopCard[] = [...(tokensCard ? [tokensCard] : []), ...cosmetics, ...protection, ...games];
  const byTarget = new Map<string, ShopCard>(allCards.map((c) => [c.id, c]));
  const available = new Set<string>(allCards.map((c) => c.id));

  const openTarget = (t: ShowcaseTarget) => byTarget.get(t)?.onClick();

  // Tendances = uniquement ce que le Fondateur met en avant (rien d'automatique : pas de répétition).
  const custom = visibleItems(showcase.items.length > 0 ? showcase.items : DEFAULT_POSTERS, available);
  const trending: Array<{ key: string; title: string; subtitle: string; tag: string; imageUrl: string; textColor?: string; target: ShowcaseTarget; Icon: React.ComponentType<{ className?: string }>; tone: string }> =
    custom.map((it: ShowcaseItem) => {
      const c = byTarget.get(it.target)!;
      return { key: it.id, title: it.title, subtitle: it.subtitle, tag: it.tag, imageUrl: it.imageUrl || showcase.tileImages?.[it.target] || '', target: it.target, Icon: c.Icon, tone: c.tone, textColor: it.textColor };
    });
  const featured = new Set<string>(custom.map((it) => it.target));
  const shownCosmetics = cosmetics;
  const shownProtection = protection;

  const sectionTitle = 'text-xs font-extrabold uppercase tracking-wider text-[var(--gold)] px-1';
  // Module du registre qui pilote chaque tuile (le Fondateur change son statut avec le « ⋯ »).
  const TILE_MODULE: Partial<Record<ShowcaseTarget, string>> = {
    tokens: 'cosmetic_token_satchel', avatars: 'avatar_shop', style: 'style_shop', raphael: 'raphael_shop',
    watcher: 'custom_watcher_numbers', wheel: 'wheel_fortune', pack: 'security_pack', offers: 'monetization'
  };
  const STATUS_CHOICES = [
    { value: 'ACTIVE', label: 'Actif', hint: 'Visible et utilisable par tous' },
    { value: 'MAINTENANCE', label: 'Maintenance', hint: 'Écran « en maintenance »' },
    { value: 'COMING_SOON', label: 'Bientôt', hint: 'Écran « bientôt disponible »' },
    { value: 'HIDDEN', label: 'Masqué', hint: 'Invisible pour les citoyens' }
  ];
  const STATUS_FR: Record<string, string> = { ACTIVE: 'Actif', MAINTENANCE: 'Maintenance', COMING_SOON: 'Bientôt', HIDDEN: 'Masqué', INACTIVE: 'Désactivé' };

  const persist = async (next: Showcase, okMsg: string) => {
    try { await saveShowcase(next); showcaseCache = sanitizeShowcase(next); setShowcase(showcaseCache); setStatusNote(okMsg); }
    catch { setStatusNote("Enregistrement impossible : vérifie que tu es connecté en Fondateur et que les règles Firestore sont publiées."); }
  };
  const onTileFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; const target = pendingTile.current;
    e.target.value = ''; pendingTile.current = null;
    if (!file || !target) return;
    setStatusNote('Téléversement de l\'image…');
    const r = await uploadShopImage(file);
    if (!r.ok) { setStatusNote(r.error); return; }
    await persist(setTileImage(showcase, target, r.url), 'Image enregistrée.');
  };

  // Pastille de statut du Fondateur : couleurs fixes (le thème clair ne doit pas la rendre noir sur noir).
  const BADGE_BG: Record<string, string> = { HIDDEN: '#7C2D12', COMING_SOON: '#1E3A8A', MAINTENANCE: '#78350F', INACTIVE: '#374151' };
  const statusBadge = (st: string) => (
    <span
      data-testid="tile-status-badge"
      className="absolute left-2 top-2 z-10 px-2.5 py-1 rounded-full text-xs font-extrabold border border-white/70 shadow-md"
      style={{ backgroundColor: BADGE_BG[st] || '#111827', color: '#FFFFFF' }}
    >
      {STATUS_FR[st] || st}
    </span>
  );

  const renderTile = (c: ShopCard) => {
    const moduleId = TILE_MODULE[c.id];
    // Le Numéro Sentinelle suit le module Sentinelles : on affiche son statut, sans jamais le rendre modifiable d'ici.
    const statusId = moduleId || (c.id === 'sentinel_number' ? 'sentinel' : undefined);
    const current = statusId ? (getModuleStatus(statusId) || 'ACTIVE') : 'ACTIVE';
    return (
      <div key={c.id} className="relative">
        <button type="button" onClick={() => { setBusyTile(c.id); c.onClick(); setTimeout(() => setBusyTile((b) => (b === c.id ? null : b)), 800); }} data-testid={`boutique-${c.id}`} className={TILE} aria-busy={busyTile === c.id}>
          {busyTile === c.id && (
            <span className="absolute inset-0 z-10 flex items-center justify-center bg-[var(--card)]/70" data-testid="tile-spinner">
              <span className="w-7 h-7 rounded-full border-[3px] border-[#D4AF37] border-t-transparent animate-spin" />
            </span>
          )}
          {showcase.tileImages?.[c.id as ShowcaseTarget] ? (
            <span className="relative block h-20 w-full overflow-hidden">
              <img src={showcase.tileImages?.[c.id as ShowcaseTarget]} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="absolute inset-0 w-full h-full object-cover" />
              <span className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/50 to-transparent" />
            </span>
          ) : (
            <span className={`mx-3 mt-3 w-10 h-10 rounded-xl bg-gradient-to-br ${c.tone} flex items-center justify-center text-white shadow-sm`}>
              <c.Icon className="w-5 h-5" />
            </span>
          )}
          <span className="block px-3 pb-2.5 space-y-0.5">
            <span className="block text-[13px] font-black text-[var(--text-primary)] leading-tight">{c.title}</span>
            <span className="block text-xs leading-snug text-[var(--text-secondary)]">{c.text}</span>
            {isFounder && !showcase.tileImages?.[c.id as ShowcaseTarget] && <span className="block text-xs font-bold text-[var(--gold)]">📷 Photo : menu ⋯</span>}
          </span>
          {isFounder && featured.has(c.id) && (
            <span className="absolute left-2 bottom-2 px-2 py-0.5 rounded-full bg-[var(--gold)] text-black text-xs font-bold">🔥 En tendance</span>
          )}
          {isFounder && statusId && current !== 'ACTIVE' && statusBadge(current)}
        </button>
        {isFounder && (
          <div className="absolute right-0 top-0">
            <StatusDotsMenu
              current={current}
              choices={moduleId ? STATUS_CHOICES : []}
              extras={[
                { label: '🖼️ Changer l\'image', onClick: () => { pendingTile.current = c.id as ShowcaseTarget; tileFileRef.current?.click(); } },
                ...(showcase.tileImages?.[c.id as ShowcaseTarget] ? [{ label: 'Retirer l\'image', onClick: () => persist(setTileImage(showcase, c.id as ShowcaseTarget, ''), 'Image retirée.') }] : []),
                { label: featured.has(c.id) ? '🔥 Retirer des tendances' : '🔥 Mettre en tendance', onClick: () => persist(toggleTrending(showcase.items.length === 0 ? { ...showcase, items: DEFAULT_POSTERS } : showcase, c.id as ShowcaseTarget, c.title, c.text), 'Tendances mises à jour.') }
              ]}
              label={c.title}
              testId={`tile-menu-${c.id}`}
              onPick={async (v) => {
                const r = await setModuleStatus(moduleId, v as any);
                setStatusNote(r.success ? `« ${c.title} » : ${STATUS_FR[v] || v}.` : `Changement impossible : ${r.error || 'erreur'}`);
              }}
            />
          </div>
        )}
      </div>
    );
  };

  return (
    <div id="page-container-boutique" data-testid="boutique-page" className="w-full flex flex-col pb-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+24px)]">
      <PageHeader title="Boutique" subtitle="Tout ce qui s'achète dans AfriSOS" icon={Store} onBack={onBack} />

      <div className="space-y-5">
        {isGuest && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-sm text-[var(--text-primary)]" data-testid="boutique-guest">
            Connecte-toi pour acheter dans la boutique.
          </div>
        )}

        {/* Bandeau d'accueil */}
        <section aria-label="Bienvenue" className="relative overflow-hidden rounded-3xl p-5 bg-gradient-to-br from-[#2A2108] via-[#4A3A0E] to-[#8A6A12] text-white border border-[var(--gold)]/40" data-testid="boutique-hero">
          <Sparkles className="absolute -right-3 -top-3 w-24 h-24 text-white/10" aria-hidden="true" />
          <h2 className="relative text-xl font-serif font-black leading-tight">{showcase.bannerTitle}</h2>
          <p className="relative text-sm text-white/90 mt-1 leading-snug">{showcase.bannerText}</p>
          {showTokens && !isGuest && (
            <div className="relative mt-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-white/80">Ton solde</p>
                <p className="text-2xl font-serif font-black text-[#F3D77A] leading-none" data-testid="boutique-token-balance">
                  {tokenBalance.toLocaleString('fr-FR')} <span className="text-sm font-mono text-white">jetons</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSatchelOpen(true)}
                data-testid="boutique-buy-tokens"
                className="min-h-[48px] px-4 rounded-2xl bg-gradient-to-r from-amber-400 to-[#D4AF37] text-black font-extrabold text-sm flex items-center gap-2 active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <ShoppingBag className="w-4 h-4" /> Acheter des jetons
              </button>
            </div>
          )}
          {showTokens && !isGuest && visible('wallet_history') && (
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              data-testid="boutique-token-history-btn"
              className="relative mt-3 min-h-[44px] px-3 rounded-xl border border-[#F3D77A]/60 text-xs font-bold cursor-pointer"
              style={{ color: '#F3D77A' }}
            >
              🧾 Historique de mes jetons (achats, Roue)
            </button>
          )}
        </section>


        {isFounder && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <button type="button" onClick={() => setEditorOpen(true)} data-testid="showcase-edit-btn" className="flex-1 min-h-[48px] rounded-2xl border border-dashed border-[var(--gold)]/70 text-[var(--gold)] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer">
                <Pencil className="w-4 h-4" /> Vitrine
              </button>
              {isSupremeFounder(authUser) && <FounderTestTokens />}
              {isSupremeFounder(authUser) && <FounderCopyModules />}
            </div>
            {statusNote && <p className="text-xs font-semibold text-[var(--gold)] px-1" role="status" data-testid="tile-status-note">{statusNote}</p>}
          </div>
        )}

        {/* Tendances : affiches qui défilent seules */}
        {trending.length > 0 && (
          <section className="space-y-2" aria-label="Tendances" data-testid="boutique-trending">
            <h2 className={`${sectionTitle} flex items-center gap-1.5`}><Flame className="w-4 h-4" /> Tendances</h2>
            <TrendingPosters posters={trending.map((t) => ({ key: t.key, title: t.title, subtitle: t.subtitle, tag: t.tag, imageUrl: t.imageUrl, textColor: t.textColor, Icon: t.Icon, tone: t.tone, onOpen: () => { applyPosterBackdrop(t.imageUrl); openTarget(t.target); } }))} />
          </section>
        )}

        {shownCosmetics.length > 0 && (
          <section className="space-y-2" aria-label="Apparence et profil">
            <h2 className={sectionTitle}>Apparence et profil</h2>
            <div className="grid grid-cols-2 gap-3">{shownCosmetics.map(renderTile)}</div>
          </section>
        )}

        {shownProtection.length > 0 && (
          <section className="space-y-2" aria-label="Protection et abonnements">
            <h2 className={sectionTitle}>Protection et abonnements</h2>
            <div className="grid grid-cols-2 gap-3">{shownProtection.map(renderTile)}</div>
          </section>
        )}

        {showTokens && !isGuest && <div className="px-1"><TokenTermsNotice /></div>}

        {wheelCard && (
          <div className="pt-8" data-testid="boutique-games">
            <div className="relative">
              <button
                type="button"
                onClick={wheelCard.onClick}
                data-testid="boutique-wheel"
                className="w-full p-4 rounded-3xl bg-[var(--card)] border border-[var(--gold)]/40 hover:border-[var(--gold)] shadow-sm flex items-center justify-between gap-3 transition-all active:scale-[0.99] min-h-[56px] cursor-pointer text-left"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className={`w-10 h-10 rounded-2xl bg-gradient-to-br ${wheelCard.tone} flex items-center justify-center text-white shrink-0`}><wheelCard.Icon className="w-5 h-5" /></span>
                  <span className="min-w-0">
                    <span className="block text-[13px] font-black text-[var(--text-primary)] leading-tight">{wheelCard.title}</span>
                    <span className="block text-xs leading-snug text-[var(--text-secondary)]">{wheelCard.text}</span>
                  </span>
                </span>
                <span className="text-[var(--text-secondary)] text-lg shrink-0" aria-hidden="true">›</span>
              </button>
              {isFounder && (getModuleStatus('wheel_fortune') || 'ACTIVE') !== 'ACTIVE' && statusBadge(getModuleStatus('wheel_fortune') || 'ACTIVE')}
              {isFounder && (
                <div className="absolute right-8 top-0">
                  <StatusDotsMenu
                    current={getModuleStatus('wheel_fortune') || 'ACTIVE'}
                    choices={STATUS_CHOICES}
                    extras={[{ label: featured.has('wheel') ? '🔥 Retirer des tendances' : '🔥 Mettre en tendance', onClick: () => persist(toggleTrending(showcase.items.length === 0 ? { ...showcase, items: DEFAULT_POSTERS } : showcase, 'wheel', wheelCard.title, wheelCard.text), 'Tendances mises à jour.') }]}
                    label={wheelCard.title}
                    testId="tile-menu-wheel"
                    onPick={async (v) => {
                      const r = await setModuleStatus('wheel_fortune', v as any);
                      setStatusNote(r.success ? `« ${wheelCard.title} » : ${STATUS_FR[v] || v}.` : `Changement impossible : ${r.error || 'erreur'}`);
                    }}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {!showTokens && cosmetics.length === 0 && protection.length === 0 && games.length === 0 && (
          <p className="text-sm text-[var(--text-secondary)] p-3" data-testid="boutique-empty">La boutique ouvrira bientôt.</p>
        )}
      </div>

      {isFounder && <input ref={tileFileRef} type="file" accept="image/*" className="hidden" onChange={onTileFile} data-testid="tile-image-input" />}
      <TokenHistoryModal isOpen={historyOpen} onClose={() => setHistoryOpen(false)} userId={userId || undefined} />
      <WheelModal isOpen={wheelOpen && showWheel} onClose={() => setWheelOpen(false)} />
      {sentinelNumOpen && showSentinelNumber && createPortal(
        <div className="fixed inset-0 z-[9000] flex items-end sm:items-center justify-center bg-black/60 p-3" data-testid="sentinel-number-popup" role="dialog" aria-modal="true" aria-label="Numéro Sentinelle" onClick={() => setSentinelNumOpen(false)}>
          <div className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-3xl bg-[var(--card)] border border-[var(--card-border)] p-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-sm font-black text-[var(--text-primary)]">Numéro Sentinelle</h2>
              <button type="button" onClick={() => setSentinelNumOpen(false)} aria-label="Fermer" className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[var(--text-primary)] cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <SentinelSpaceCard />
          </div>
        </div>,
        document.body
      )}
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
        single
        isOpen={shopTab !== null}
        onClose={() => setShopTab(null)}
        userId={userId}
        isFounder={isFounder}
        showAvatars={showAvatars}
        showStyle={showStyle}
        initialTab={shopTab || undefined}
        avatarProps={{ userAvatarUrl: (authUser as any)?.avatar, currentFrameId: (authUser as any)?.avatarFrameId, currentAuraId: (authUser as any)?.avatarAuraId, currentAccessoryId: (authUser as any)?.avatarAccessoryId }}
      />
      {isFounder && <ShopShowcaseEditor key={editorOpen ? 'open' : 'closed'} isOpen={editorOpen} initial={showcase} onClose={() => setEditorOpen(false)} />}
      {showWatcher && (
        <CustomWatcherNumberModal isOpen={watcherOpen} onClose={() => setWatcherOpen(false)} currentUser={authUser} />
      )}
    </div>
  );
};
