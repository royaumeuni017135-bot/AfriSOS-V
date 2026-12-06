import React, { useEffect, useState } from 'react';
import { Route, X, Check, CheckCircle2, AlertCircle } from 'lucide-react';
import { TRIP_PASS_OPTIONS, TripPassOption } from '../config/tripPass';
import { priceWithFees } from '../config/securityPacks';
import { payOfferWithSaspay } from '../services/offerCheckout';
import { useAuth } from '../context/AuthContext';
import { useModuleRegistry } from '../context/ModuleRegistryContext';
import { FamilyService } from '../services/FamilyService';
import { assertEmailVerifiedForAction } from '../utils/emailVerificationGuard';

interface TripPassModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const BENEFITS = [
  'Suivi de ton trajet jusqu\'à 72 h (au lieu de 12 h)',
  'Si tu n\'es pas arrivé(e) à l\'heure prévue (+15 min), tes proches choisis sont prévenus',
  'Marche avec le partage de trajet de ton Cercle familial',
  'Aucune position envoyée : seulement « pas arrivé(e) »'
];

/** Pass Trajet : une seule fenêtre : avantages, durée, prix final, puis paiement direct Mobile Money. */
export const TripPassModal: React.FC<TripPassModalProps> = ({ isOpen, onClose }) => {
  const { firebaseUser, isGuest, triggerAuthRequiredModal } = useAuth();
  const { isSuperFounder } = useModuleRegistry();
  const [hasRelatives, setHasRelatives] = useState<boolean | null>(null);
  const [selected, setSelected] = useState<TripPassOption['id']>('TRIP_PASS_7D');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (!isOpen || !firebaseUser?.uid || isGuest) { setHasRelatives(null); return; }
    FamilyService.getUserCircle(firebaseUser.uid)
      .then((c) => { if (alive) setHasRelatives(!!c && (c.members || []).some((m: any) => m.userId && m.userId !== firebaseUser.uid && m.status === 'ACTIVE')); })
      .catch(() => { if (alive) setHasRelatives(null); });
    return () => { alive = false; };
  }, [isOpen, firebaseUser?.uid, isGuest]);

  if (!isOpen) return null;
  // Le Pass prévient les proches du Cercle familial : sans proche dans le cercle, il ne servirait à rien (le fondateur peut tout tester).
  const needsRelatives = hasRelatives === false && !isSuperFounder;

  const buy = async () => {
    setError(null);
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal('Pour acheter le Pass Trajet, connecte-toi avec ton compte Google.');
      return;
    }
    if (!assertEmailVerifiedForAction({ user: firebaseUser })) return;
    const opt = TRIP_PASS_OPTIONS.find((o) => o.id === selected);
    if (!opt) return;
    setBusy(true);
    try {
      await payOfferWithSaspay(
        { type: 'TRIP_PASS', itemId: opt.id },
        priceWithFees(opt.netXof),
        {
          onWaiting: () => setDone("Page de paiement ouverte. Ton Pass s'active tout seul dès que le paiement est reçu."),
          onPaid: () => setDone(`C'est fait : ton ${opt.label} est actif.`),
          onError: (m) => { setDone(null); setError(m); }
        }
      );
    } catch (e: any) {
      setError(e?.message || 'Erreur lors du lancement du paiement.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-desktop-overlay="true" data-testid="trip-pass-modal" className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div role="dialog" aria-label="Pass Trajet" className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#0E0E0E] light:bg-[#FFFDF8] text-white light:text-[#171513] border border-[#D4AF37]/50 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 p-4 border-b border-white/10 light:border-[#E5E0D5]">
          <div className="flex items-center gap-2">
            <Route className="w-5 h-5 text-[#D4AF37] light:text-[#A98720]" />
            <h2 className="text-sm font-black">Pass Trajet</h2>
          </div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-gray-300 light:text-[#57524D] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 space-y-3">
          <ul className="space-y-1.5">
            {BENEFITS.map((b) => (
              <li key={b} className="flex items-start gap-2 text-xs text-gray-200 light:text-[#171513]">
                <Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-400 light:text-emerald-700" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Durée du Pass">
            {TRIP_PASS_OPTIONS.map((o) => {
              const active = o.id === selected;
              return (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => setSelected(o.id)}
                  data-testid={`trip-pass-option-${o.days}`}
                  className={`min-h-[64px] p-3 rounded-2xl border text-left cursor-pointer ${active ? 'border-[#D4AF37] bg-[#D4AF37]/15' : 'border-white/15 light:border-[#E5E0D5] bg-white/5 light:bg-white'}`}
                >
                  <p className="text-xs font-black text-[#E6C75A] light:text-[#A98720]">{o.days === 1 ? '1 jour' : `${o.days} jours`}</p>
                  <p className="text-sm font-black">{priceWithFees(o.netXof).toLocaleString('fr-FR')} FCFA</p>
                </button>
              );
            })}
          </div>
          {needsRelatives && (
            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/40 text-amber-200 light:text-amber-900 text-xs" data-testid="trip-pass-needs-relatives">
              Pour que le Pass serve, ajoute d'abord au moins un proche à ton Cercle familial (menu Famille). Ensuite reviens ici.
            </div>
          )}
          <p className="text-xs text-gray-400 light:text-[#57524D]">Paiement direct par Mobile Money. Le prix affiché est le prix final.</p>
          {error && (
            <div className="p-3 rounded-2xl bg-red-950/80 light:bg-red-50 border border-red-500/50 text-red-300 light:text-red-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /><span className="font-semibold">{error}</span>
            </div>
          )}
          {done && (
            <div className="p-3 rounded-2xl bg-emerald-950/80 light:bg-emerald-50 border border-emerald-500/50 text-emerald-300 light:text-emerald-800 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" /><span className="font-semibold">{done}</span>
            </div>
          )}
          <button
            type="button"
            onClick={buy}
            disabled={busy || needsRelatives}
            data-testid="trip-pass-buy"
            className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-black font-black text-sm disabled:opacity-50 cursor-pointer"
          >
            {busy ? 'Ouverture du paiement…' : 'Acheter'}
          </button>
        </div>
      </div>
    </div>
  );
};
