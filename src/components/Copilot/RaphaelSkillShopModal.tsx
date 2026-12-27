import React, { useState, useMemo, useEffect } from 'react';
import { 
  X, 
  ShoppingBag, 
  Check, 
  CheckCircle2, 
  AlertTriangle, 
  Wallet, 
  Sparkles, 
  Zap, 
  RefreshCw, 
  Lock,
  ArrowRight
} from 'lucide-react';
import { 
  RaphaelSkillNode, 
  RaphaelProgress, 
  isPhysicalSafetySkill,
  PHYSICAL_SAFETY_SKILL_IDS 
} from '../../types/raphaelProgress';
import { buyFromRaphaelShop, subscribeToTokenWallet } from '../../services/walletService';
import { RAPHAEL_BRANCHES, skillIconFor } from './raphaelSkillVisuals';
import { RAPHAEL_REQUEST_PACKS } from '../../shared/raphaelShopGrid';
import { auth } from '../../config/firebase';

interface RaphaelSkillShopModalProps {
  isOpen: boolean;
  onClose: () => void;
  skillNodes: RaphaelSkillNode[];
  progress: RaphaelProgress | null;
  onPurchaseSuccess: () => void;
  /** Affichée dans la Grande boutique (sans fond plein écran). */
  embedded?: boolean;
}

export const RaphaelSkillShopModal: React.FC<RaphaelSkillShopModalProps> = ({
  isOpen,
  onClose,
  skillNodes,
  progress,
  onPurchaseSuccess,
  embedded = false
}) => {
  const currentUserId = auth.currentUser?.uid || progress?.userId || '';
  // Les compétences et requêtes s'achètent en JETONS (sacoche), pas avec le portefeuille en francs
  const [balance, setBalance] = useState<number>(0);
  const [loadingWallet, setLoadingWallet] = useState<boolean>(true);
  const currency = 'jetons';
  useEffect(() => {
    if (!isOpen || !currentUserId) return;
    setLoadingWallet(true);
    const unsub = subscribeToTokenWallet(currentUserId, (b) => { setBalance(b); setLoadingWallet(false); }, () => setLoadingWallet(false));
    return () => unsub();
  }, [isOpen, currentUserId]);

  const [selectedSkillForConfirm, setSelectedSkillForConfirm] = useState<RaphaelSkillNode | null>(null);
  const [detailSkill, setDetailSkill] = useState<RaphaelSkillNode | null>(null);
  const [purchasing, setPurchasing] = useState<boolean>(false);
  const [purchaseSuccessItem, setPurchaseSuccessItem] = useState<RaphaelSkillNode | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Filtrage strict : Conditions 2 du brief souverain
  // 1. isPhysicalSafety est explicitement false
  // 2. enabled: true
  // 3. purchasable: true et price > 0 défini par le fondateur
  // Garde-fou client inviolable : aucune compétence de sécurité ne peut être affichée
  // Règle 2 : Tri par prix croissant (du moins cher au plus cher)
  const purchasableSkills = useMemo(() => {
    return skillNodes
      .filter(node => {
        // Explicitement retirer les compétences vocales gratuites (voice_listen, voice_speak)
        if (node.id === 'voice_listen' || node.id === 'voice_speak') return false;

        // 1. Rejet strict et immédiat de toute compétence de sécurité physique
        if (node.isPhysicalSafety !== false) return false;
        if (isPhysicalSafetySkill(node)) return false;
        if (PHYSICAL_SAFETY_SKILL_IDS.has(node.id)) return false;
        if (node.branch === 'safety') return false;

        // 2. Les compétences pas encore activées restent visibles (« Bientôt disponible », non achetables)

        // 3. Doit être mise en vente par le fondateur
        if (node.purchasable !== true) return false;

        // 4. Doit avoir un tarif valide
        if (!node.price || node.price <= 0) return false;

        return true;
      })
      .sort((a, b) => {
        if (Boolean(a.enabled) !== Boolean(b.enabled)) return a.enabled ? -1 : 1;
        const priceA = a.price || 0;
        const priceB = b.price || 0;
        if (priceA !== priceB) {
          return priceA - priceB;
        }
        return (a.rank || 0) - (b.rank || 0);
      });
  }, [skillNodes]);

  // Tous les hooks doivent rester AVANT le return conditionnel (sinon erreur React #310 à l'ouverture)
  const [buyingPackId, setBuyingPackId] = useState<string | null>(null);
  const [packMessage, setPackMessage] = useState<string | null>(null);
  const [packToConfirm, setPackToConfirm] = useState<{ id: string; priceTokens: number; label: string } | null>(null);

  if (!isOpen) return null;

  const handleStartPurchase = (skill: RaphaelSkillNode) => {
    // Vérification garde-fou client
    if (isPhysicalSafetySkill(skill) || skill.isPhysicalSafety !== false) {
      setErrorMessage("Interdit : cette compétence touche à la sécurité physique et ne peut être achetée.");
      return;
    }
    if (skill.partnershipRequired) {
      setErrorMessage(`Cette compétence nécessite un accord de partenariat officiel ${skill.partnerName ? `avec « ${skill.partnerName} » ` : ''}et ne peut pas être achetée.`);
      return;
    }
    setErrorMessage(null);
    setSelectedSkillForConfirm(skill);
  };

  const handleBuyPack = async (packId: string, priceXof: number, label: string) => {
    if (buyingPackId) return;
    setPackMessage(null);
    setErrorMessage(null);
    if (balance < priceXof) {
      setErrorMessage(`Solde insuffisant. Il te faut ${priceXof.toLocaleString('fr-FR')} ${currency} pour ${label}.`);
      return;
    }
    setBuyingPackId(packId);
    try {
      const res = await buyFromRaphaelShop('requests', packId, `req_buy_${packId}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`);
      if (res.success) setPackMessage(`${label} ajoutées. Elles ne s'effacent pas à minuit.`);
      else setErrorMessage(res.error || "Échec de l'achat.");
    } catch (err: any) {
      setErrorMessage(`Erreur réseau : ${err?.message || err}`);
    } finally {
      setBuyingPackId(null);
    }
  };

  const handleConfirmPurchase = async (target: RaphaelSkillNode | null = selectedSkillForConfirm) => {
    if (!target) return;

    // Double vérification solde
    const price = target.price || 0;
    if (balance < price) {
      setErrorMessage(`Solde insuffisant. Vous disposez de ${balance.toLocaleString('fr-FR')} ${currency} mais ${price.toLocaleString('fr-FR')} ${currency} sont requis.`);
      setSelectedSkillForConfirm(null); setDetailSkill(null);
      return;
    }

    setPurchasing(true);
    setErrorMessage(null);

    const idempotencyKey = `skill_buy_${target.id}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    try {
      const res = await buyFromRaphaelShop('skill', target.id, idempotencyKey);

      if (res.success) {
        setPurchaseSuccessItem(target);
        setSelectedSkillForConfirm(null); setDetailSkill(null);
        onPurchaseSuccess();
      } else {
        setErrorMessage(res.error || "Échec de la transaction sécurisée.");
      }
    } catch (err: any) {
      setErrorMessage(`Erreur réseau : ${err?.message || err}`);
    } finally {
      setPurchasing(false);
    }
  };

  return (
    <div data-desktop-page={embedded ? undefined : "true"} className={embedded ? "w-full select-none" : "fixed inset-0 z-50 bg-black/90 backdrop-blur-lg flex items-center justify-center p-3 sm:p-5 animate-in fade-in select-none"}>
      <div className={embedded ? "w-full flex flex-col rounded-2xl bg-[#0E0E0E] light:bg-[#FFFFFF] border-2 border-[#D4AF37]/50 overflow-hidden font-sans" : "max-w-2xl w-full max-h-[90vh] flex flex-col rounded-3xl bg-[#0E0E0E] light:bg-[#FFFFFF] border-2 border-[#D4AF37]/50 shadow-2xl overflow-hidden font-sans afrisos-desktop-modal"}>
        
        {/* EN-TÊTE MODALE (masqué dans la Grande Boutique) */}
        {!embedded && (
        <div className="shrink-0 p-5 sm:p-6 bg-[#141414] light:bg-[#FAF8F5] border-b border-[#2A2A2A] light:border-[#E5DFD5] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37] shrink-0 shadow-2xs">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-extrabold uppercase bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/30">
                  BOUTIQUE COGNITIVE
                </span>
                <span className="text-[10px] text-gray-400 font-mono">Raphaël AI</span>
              </div>
              <h2 className="text-base sm:text-lg font-black font-serif text-[#171513] dark:text-white tracking-wide">
                Boutique de Techniques Raphaël
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* SOLDE WALLET DU CITOYEN */}
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-black/40 light:bg-gray-100 border border-[#D4AF37]/30 text-xs font-mono">
              <Wallet className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="text-gray-400">Solde :</span>
              <strong className="text-[#D4AF37]">
                {loadingWallet ? '...' : `${balance.toLocaleString('fr-FR')} ${currency}`}
              </strong>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="Fermer la boutique"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        )}

        {/* BANDEAU SOLDE SUR MOBILE */}
        <div className={`${embedded ? 'hidden' : 'sm:hidden'} shrink-0 px-5 py-2.5 bg-black/60 light:bg-gray-50 border-b border-[#2A2A2A] light:border-[#E5DFD5] flex items-center justify-between text-xs font-mono`}>
          <div className="flex items-center gap-2 text-gray-400">
            <Wallet className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Votre solde de jetons :</span>
          </div>
          <strong className="text-[#D4AF37]">
            {loadingWallet ? '...' : `${balance.toLocaleString('fr-FR')} ${currency}`}
          </strong>
        </div>

        {/* NOTIFICATIONS & CONFIRMATIONS */}
        {purchaseSuccessItem && (
          <div className="m-4 p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-800 dark:text-emerald-300 text-xs flex items-start gap-3 animate-in slide-in-from-top">
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-bold">
                Félicitations ! La compétence « {purchaseSuccessItem.name} » est maintenant débloquée !
              </p>
              <p className="text-[11px] opacity-90">
                Votre profil Raphaël a été mis à jour immédiatement avec cette nouvelle capacité.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPurchaseSuccessItem(null)}
              className="min-h-[44px] min-w-[44px] -m-2 flex items-center justify-center p-2 text-emerald-400 hover:text-emerald-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {errorMessage && (
          <div className="m-4 p-4 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-800 dark:text-rose-300 text-xs flex items-start gap-3 animate-in slide-in-from-top">
            <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            <div className="space-y-1 flex-1">
              <p className="font-bold">Erreur de transaction</p>
              <p className="text-[11px] opacity-90">{errorMessage}</p>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="min-h-[44px] min-w-[44px] -m-2 flex items-center justify-center p-2 text-rose-400 hover:text-rose-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* CORPS DE LA BOUTIQUE */}
        <div className={`${embedded ? '' : 'flex-1 overflow-y-auto overscroll-contain'} p-4 sm:p-6 space-y-4`} style={embedded ? undefined : { WebkitOverflowScrolling: 'touch' }}>
          <p className="text-xs text-[#57524D] dark:text-gray-400 leading-relaxed">
            Débloquez des techniques cognitives ou d'analyse avancées directement avec vos jetons (sacoche), sans attendre les paliers de niveau ou d'XP. Les fonctions vitales de secours restent gratuites et libres pour tous.
          </p>

          {/* REQUÊTES EN PLUS */}
          <div className="p-4 rounded-2xl bg-[#D4AF37]/8 border border-[#D4AF37]/30 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-[#171513] dark:text-white">Requêtes en plus pour Raphaël</h3>
              <p className="text-[11px] text-gray-500">Tu as 15 questions gratuites par jour. Les urgences sont toujours gratuites. Ces requêtes en plus servent après les 15 gratuites et restent d'un jour à l'autre.</p>
            </div>
            {packMessage && <p className="text-[11px] font-bold text-emerald-500">{packMessage}</p>}
            <div className="grid grid-cols-3 gap-2">
              {RAPHAEL_REQUEST_PACKS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  disabled={Boolean(buyingPackId)}
                  onClick={() => { setPackMessage(null); setErrorMessage(null); setPackToConfirm({ id: p.id, priceTokens: p.priceTokens, label: p.label }); }}
                  className="p-2.5 rounded-xl bg-[#141414] light:bg-white border border-[#D4AF37]/40 hover:border-[#D4AF37] text-center cursor-pointer disabled:opacity-50"
                >
                  <div className="text-sm font-black text-[#D4AF37]">{p.label}</div>
                  <div className="text-[11px] text-gray-400">{buyingPackId === p.id ? '…' : `${p.priceTokens} ${currency}`}</div>
                </button>
              ))}
            </div>
          </div>

          {purchasableSkills.length === 0 ? (
            <div className="p-10 text-center rounded-3xl bg-[#141414] light:bg-[#FAF8F5] border border-dashed border-[#2A2A2A] light:border-[#E5DFD5] space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37] mx-auto">
                <Sparkles className="w-6 h-6 opacity-75" />
              </div>
              <h3 className="text-sm font-bold text-[#171513] dark:text-white">
                Boutique en cours d'approvisionnement
              </h3>
              <p className="text-xs text-gray-500 max-w-sm mx-auto">
                Le Fondateur mettra prochainement à disposition des techniques avancées dans la boutique citoyenne. Revenez très bientôt !
              </p>
            </div>
          ) : (
            <div className="space-y-5" data-testid="raphael-skill-list">
              {[...RAPHAEL_BRANCHES, { id: '__other', label: 'Autres compétences', shortLabel: 'Autres', icon: Sparkles, colorDark: '#D4AF37', colorLight: '#8C6D14' }].map((branch) => {
                const list = purchasableSkills
                  .filter((n) => (branch.id === '__other' ? !RAPHAEL_BRANCHES.some((b) => b.id === n.branch) : n.branch === branch.id))
                  .sort((x, y) => (x.rank || 0) - (y.rank || 0) || (x.price || 0) - (y.price || 0));
                if (list.length === 0) return null;
                const BIcon = branch.icon;
                const ownedCount = list.filter((n) => progress?.skills && progress.skills[n.id] === true).length;
                return (
                  <section key={branch.id} data-testid={`raphael-branch-${branch.id}`} className="space-y-2">
                    <div className="flex items-center gap-2 px-1">
                      <span className="w-8 h-8 rounded-xl flex items-center justify-center border" style={{ color: branch.colorDark, borderColor: `${branch.colorDark}66`, background: `${branch.colorDark}1F` }}>
                        <BIcon className="w-4 h-4" />
                      </span>
                      <h3 className="flex-1 text-sm font-black font-serif text-[#171513] dark:text-white">{branch.label}</h3>
                      <span className="text-xs font-mono font-bold text-[#57524D] dark:text-gray-400">{ownedCount}/{list.length}</span>
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {list.map(node => {
                        const isOwned = Boolean(progress?.skills && progress.skills[node.id] === true);
                        const price = node.price || 0;
                        const status = isOwned ? 'owned' : !node.enabled ? 'soon' : node.partnershipRequired ? 'partner' : 'buy';
                        const SIcon = skillIconFor(node.id, node.branch);
                        return (
                          <button
                            key={node.id}
                            type="button"
                            data-testid={`raphael-skill-${node.id}`}
                            onClick={() => setDetailSkill(node)}
                            style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 60px' }}
                            className={`w-full min-h-[56px] px-3 py-2 rounded-2xl border text-left flex items-center gap-3 cursor-pointer transition-colors ${
                              isOwned
                                ? 'bg-emerald-500/5 border-emerald-500/30'
                                : 'bg-[#141414] light:bg-[#FAF8F5] border-[#2A2A2A] light:border-[#E5DFD5] hover:border-[#D4AF37]/50'
                            }`}
                          >
                            <span className="shrink-0 w-10 h-10 rounded-xl flex items-center justify-center border" style={{ color: branch.colorDark, borderColor: `${branch.colorDark}55`, background: `${branch.colorDark}1A` }}>
                              <SIcon className="w-5 h-5" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-bold font-serif text-[#171513] dark:text-white truncate">{node.name}</span>
                              <span className="block text-xs text-[#57524D] dark:text-gray-400 truncate">{node.description}</span>
                            </span>
                            <span className={`shrink-0 text-xs font-mono font-bold ${status === 'owned' ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#D4AF37]'}`}>
                              {status === 'owned' ? '✓ Acquise' : status === 'soon' ? 'Bientôt' : status === 'partner' ? '🔒 Partenaire' : `${price.toLocaleString('fr-FR')} ${currency}`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>

        {/* CONFIRMATION D'ACHAT DE REQUÊTES : rien n'est débité avant « Confirmer » */}
        {packToConfirm && (
          <div data-desktop-overlay="true" className="fixed inset-0 z-60 bg-black/90 backdrop-blur-lg flex items-center justify-center p-4 animate-in fade-in">
            <div role="dialog" aria-label="Confirmer l'achat de requêtes" className="bg-[#141414] light:bg-white border-2 border-[#D4AF37] rounded-3xl p-5 sm:p-6 max-w-sm w-full space-y-4 shadow-2xl text-xs font-sans">
              <h3 className="text-base font-black font-serif text-[#171513] dark:text-white">Confirmer l'achat</h3>
              <p className="text-gray-300 light:text-gray-700 leading-relaxed">
                Tu veux acheter <strong className="text-[#D4AF37]">{packToConfirm.label}</strong> pour Raphaël ?
              </p>
              <div className="p-3 rounded-2xl bg-black/40 light:bg-gray-50 border border-[#D4AF37]/30 space-y-1 font-mono">
                <div className="flex justify-between"><span className="text-gray-400">Prix :</span><strong className="text-white light:text-black">{packToConfirm.priceTokens.toLocaleString('fr-FR')} {currency}</strong></div>
                <div className="flex justify-between"><span className="text-gray-400">Ton solde :</span><strong className="text-white light:text-black">{balance.toLocaleString('fr-FR')} {currency}</strong></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPackToConfirm(null)}
                  disabled={Boolean(buyingPackId)}
                  className="min-h-[48px] rounded-xl border border-gray-500/40 text-gray-300 light:text-gray-700 font-bold"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const p = packToConfirm;
                    await handleBuyPack(p.id, p.priceTokens, p.label);
                    setPackToConfirm(null);
                  }}
                  disabled={Boolean(buyingPackId)}
                  className="min-h-[48px] rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-500 text-black font-black disabled:opacity-60"
                >
                  {buyingPackId ? '…' : 'Confirmer'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* FICHE D'UNE COMPÉTENCE : nom, prix, détails, Acheter / Annuler (au milieu de l'écran) */}
        {detailSkill && (() => {
          const sk = detailSkill;
          const isOwned = Boolean(progress?.skills && progress.skills[sk.id] === true);
          const price = sk.price || 0;
          const canAfford = balance >= price;
          const canBuy = !isOwned && sk.enabled && !sk.partnershipRequired;
          return (
            <div data-desktop-overlay="true" data-testid="raphael-skill-detail" className="fixed inset-0 z-[10000] bg-black/80 backdrop-blur-lg flex items-center justify-center p-4 animate-in fade-in" onClick={() => { if (!purchasing) setDetailSkill(null); }}>
              <div role="dialog" aria-label={sk.name} onClick={(e) => e.stopPropagation()} className="bg-[#141414] light:bg-white border-2 border-[#D4AF37] rounded-3xl p-5 max-w-sm w-full max-h-[85vh] overflow-y-auto space-y-3 shadow-2xl text-xs font-sans">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/25 mb-1.5">{React.createElement(skillIconFor(sk.id, sk.branch), { className: 'w-3.5 h-3.5' })}{(RAPHAEL_BRANCHES.find((b) => b.id === sk.branch)?.shortLabel || sk.branch).toUpperCase()} • Rang {sk.rank || 1}</span>
                    <h3 className="text-base font-black font-serif text-[#171513] dark:text-white">{sk.name}</h3>
                  </div>
                  <div className="shrink-0 font-mono font-black text-sm text-[#D4AF37]">{price.toLocaleString('fr-FR')} {currency}</div>
                </div>
                <p className="text-xs text-[#57524D] dark:text-gray-300 leading-relaxed">{sk.description}</p>
                {sk.impactDetail && (
                  <div className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/20 text-xs font-mono text-purple-700 dark:text-purple-300 flex items-start gap-1.5">
                    <Zap className="w-3.5 h-3.5 shrink-0 mt-0.5" /><span>{sk.impactDetail}</span>
                  </div>
                )}
                {sk.partnershipRequired && (
                  <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs font-mono text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 shrink-0" /><span className="font-bold">Partenariat requis {sk.partnerName ? `(${sk.partnerName})` : ''}</span>
                  </div>
                )}
                {canBuy && (
                  <div className="flex justify-between font-mono text-xs pt-2 border-t border-[#2A2A2A] light:border-gray-200">
                    <span className="text-gray-400">Solde après achat</span>
                    <strong className={canAfford ? 'text-[#D4AF37]' : 'text-rose-500'}>{canAfford ? `${(balance - price).toLocaleString('fr-FR')} ${currency}` : 'Solde insuffisant'}</strong>
                  </div>
                )}
                {errorMessage && <p className="text-xs font-bold text-rose-500" role="alert">{errorMessage}</p>}
                {isOwned && <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400">✓ Tu possèdes déjà cette compétence.</p>}
                {!isOwned && !sk.enabled && <p className="text-xs font-bold text-gray-400">Bientôt disponible.</p>}
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button type="button" onClick={() => setDetailSkill(null)} disabled={purchasing} className="min-h-[44px] px-4 rounded-xl font-bold text-gray-500 dark:text-gray-300 cursor-pointer">{canBuy ? 'Annuler' : 'Fermer'}</button>
                  {canBuy && (
                    <button
                      type="button"
                      data-testid="raphael-skill-buy"
                      disabled={purchasing || !canAfford}
                      onClick={() => {
                        if (isPhysicalSafetySkill(sk) || sk.isPhysicalSafety !== false) { setErrorMessage("Interdit : cette compétence touche à la sécurité physique et ne peut être achetée."); setDetailSkill(null); return; }
                        handleConfirmPurchase(sk);
                      }}
                      className="min-h-[44px] px-5 rounded-xl font-mono font-bold bg-[#D4AF37] hover:bg-amber-400 text-black shadow-md flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50"
                    >
                      {purchasing ? (<><RefreshCw className="w-4 h-4 animate-spin" /><span>Achat…</span></>) : (<><ShoppingBag className="w-4 h-4" /><span>Acheter</span></>)}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

      </div>
    </div>
  );
};
