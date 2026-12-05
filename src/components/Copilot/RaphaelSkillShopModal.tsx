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

  const handleConfirmPurchase = async () => {
    if (!selectedSkillForConfirm) return;

    // Double vérification solde
    const price = selectedSkillForConfirm.price || 0;
    if (balance < price) {
      setErrorMessage(`Solde insuffisant. Vous disposez de ${balance.toLocaleString('fr-FR')} ${currency} mais ${price.toLocaleString('fr-FR')} ${currency} sont requis.`);
      setSelectedSkillForConfirm(null);
      return;
    }

    setPurchasing(true);
    setErrorMessage(null);

    const idempotencyKey = `skill_buy_${selectedSkillForConfirm.id}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    try {
      const res = await buyFromRaphaelShop('skill', selectedSkillForConfirm.id, idempotencyKey);

      if (res.success) {
        setPurchaseSuccessItem(selectedSkillForConfirm);
        setSelectedSkillForConfirm(null);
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
    <div data-desktop-overlay={embedded ? undefined : "true"} className={embedded ? "w-full select-none" : "fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-3 sm:p-5 animate-in fade-in select-none"}>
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {purchasableSkills.map(node => {
                const isOwned = Boolean(progress?.skills && progress.skills[node.id] === true);
                const price = node.price || 0;
                const canAfford = balance >= price;

                return (
                  <div
                    key={node.id}
                    style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 190px' }}
                    className={`p-4 rounded-2xl border transition-colors flex flex-col justify-between gap-3 ${
                      isOwned 
                        ? 'bg-emerald-500/5 border-emerald-500/30' 
                        : 'bg-[#141414] light:bg-[#FAF8F5] border-[#2A2A2A] light:border-[#E5DFD5] hover:border-[#D4AF37]/50'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/25">
                          {node.branch.toUpperCase()} • Rang {node.rank || 1}
                        </span>
                        
                        <div className="flex items-center gap-1 font-mono font-bold text-xs text-[#D4AF37]">
                          <span>{price.toLocaleString('fr-FR')}</span>
                          <span className="text-[10px] opacity-80">{currency}</span>
                        </div>
                      </div>

                      <h3 className="text-sm font-bold font-serif text-[#171513] dark:text-white">
                        {node.name}
                      </h3>

                      {node.partnershipRequired && (
                        <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] font-mono text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 shrink-0" />
                          <span className="font-bold">
                            Partenariat requis {node.partnerName ? `(${node.partnerName})` : ''}
                          </span>
                        </div>
                      )}

                      <p className="text-xs text-[#57524D] dark:text-gray-400 leading-relaxed line-clamp-3">
                        {node.description}
                      </p>

                      {node.impactDetail && (
                        <div className="p-2 rounded-xl bg-purple-500/10 border border-purple-500/20 text-[10px] font-mono text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                          <Zap className="w-3 h-3 shrink-0" />
                          <span className="truncate">{node.impactDetail}</span>
                        </div>
                      )}
                    </div>

                    <div className="pt-2 border-t border-[#2A2A2A] light:border-[#E5DFD5] flex items-center justify-between gap-2">
                      {isOwned ? (
                        <div className="min-h-[44px] sm:min-h-[48px] w-full px-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 font-mono font-bold text-xs flex items-center justify-center gap-1.5">
                          <Check className="w-4 h-4 stroke-[3]" />
                          <span>DÉJÀ ACQUISE</span>
                        </div>
                      ) : !node.enabled ? (
                        <div className="min-h-[44px] sm:min-h-[48px] w-full px-3 rounded-xl bg-gray-500/15 border border-gray-500/30 text-gray-500 dark:text-gray-400 font-mono font-bold text-xs flex items-center justify-center gap-2 select-none">
                          <Lock className="w-3.5 h-3.5" />
                          <span>BIENTÔT DISPONIBLE</span>
                        </div>
                      ) : node.partnershipRequired ? (
                        <div className="min-h-[44px] sm:min-h-[48px] w-full px-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 font-mono font-bold text-xs flex items-center justify-center gap-1.5 cursor-not-allowed">
                          <Lock className="w-3.5 h-3.5" />
                          <span>PARTENARIAT REQUIS</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleStartPurchase(node)}
                          disabled={!canAfford}
                          className={`min-h-[44px] sm:min-h-[48px] w-full px-4 rounded-xl font-mono font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95 ${
                            canAfford 
                              ? 'bg-gradient-to-r from-[#D4AF37] to-amber-500 hover:from-amber-400 hover:to-yellow-500 text-black shadow-md' 
                              : 'bg-gray-500/20 text-gray-500 border border-gray-500/30 cursor-not-allowed opacity-60'
                          }`}
                        >
                          <ShoppingBag className="w-4 h-4" />
                          <span>
                            {canAfford ? `Débloquer (${price} ${currency})` : `Solde insuffisant`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* CONFIRMATION D'ACHAT DE REQUÊTES : rien n'est débité avant « Confirmer » */}
        {packToConfirm && (
          <div data-desktop-overlay="true" className="fixed inset-0 z-60 bg-black/90 flex items-center justify-center p-4 animate-in fade-in">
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

        {/* MODALE DE CONFIRMATION DE DÉPENSE */}
        {selectedSkillForConfirm && (
          <div data-desktop-overlay="true" className="fixed inset-0 z-60 bg-black/90 flex items-center justify-center p-4 animate-in fade-in">
            <div className="bg-[#141414] light:bg-white border-2 border-[#D4AF37] rounded-3xl p-5 sm:p-6 max-w-md w-full space-y-4 shadow-2xl text-xs font-sans">
              <div className="flex items-center gap-3 text-[#D4AF37]">
                <div className="w-10 h-10 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37] flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-5 h-5 text-[#D4AF37]" />
                </div>
                <div>
                  <h3 className="text-base font-black font-serif text-[#171513] dark:text-white">
                    Confirmer l'acquisition
                  </h3>
                  <span className="text-[10px] font-mono text-gray-400">Transaction sécurisée</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-black/40 light:bg-gray-50 border border-[#D4AF37]/30 space-y-2">
                <p className="text-gray-300 light:text-gray-700 leading-relaxed">
                  Vous vous apprêtez à débloquer définitivement la technique :
                </p>
                <p className="text-sm font-black font-serif text-[#D4AF37]">
                  « {selectedSkillForConfirm.name} »
                </p>
                <div className="pt-2 border-t border-[#2A2A2A] light:border-gray-200 flex justify-between font-mono text-xs">
                  <span className="text-gray-400">Montant débité :</span>
                  <strong className="text-white light:text-black">
                    {selectedSkillForConfirm.price?.toLocaleString('fr-FR')} {currency}
                  </strong>
                </div>
                <div className="flex justify-between font-mono text-[11px]">
                  <span className="text-gray-400">Solde après achat :</span>
                  <strong className="text-[#D4AF37]">
                    {(balance - (selectedSkillForConfirm.price || 0)).toLocaleString('fr-FR')} {currency}
                  </strong>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedSkillForConfirm(null)}
                  disabled={purchasing}
                  className="min-h-[44px] px-4 rounded-xl font-bold text-gray-400 hover:text-white cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPurchase}
                  disabled={purchasing}
                  className="min-h-[44px] sm:min-h-[48px] px-6 rounded-xl font-mono font-bold bg-[#D4AF37] hover:bg-amber-400 text-black shadow-md flex items-center gap-2 cursor-pointer active:scale-95 disabled:opacity-50"
                >
                  {purchasing ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Débit en cours...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4 stroke-[3]" />
                      <span>Valider & Débloquer</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
