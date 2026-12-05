import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { HeartPulse, X, Check, AlertCircle, CheckCircle2 } from 'lucide-react';
import { AINES_OPTIONS } from '../../config/aines';
import { priceWithFees } from '../../config/securityPacks';
import { payOfferWithSaspay } from '../../services/offerCheckout';
import { EldersService, EldersState } from '../../services/EldersService';
import { useAuth } from '../../context/AuthContext';
import { useFamilyCircle } from '../../hooks/useFamilyCircle';
import { assertEmailVerifiedForAction } from '../../utils/emailVerificationGuard';

const BENEFITS = [
  'Ton parent appuie chaque jour sur « Je vais bien »',
  "S'il n'a pas répondu 2 h après son heure limite, ta famille est prévenue (une fois par jour)",
  "Il accepte le suivi lui-même et peut l'arrêter quand il veut",
  "Aucune position n'est envoyée"
];

interface Props { isOpen: boolean; onClose: () => void }

/** Pack Aînés : acheter, puis choisir quels membres du cercle sont suivis. */
export const AinesModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const { user, firebaseUser, isGuest, triggerAuthRequiredModal } = useAuth();
  const circleUser = useMemo(() => {
    if (!firebaseUser) return null;
    return {
      uid: firebaseUser.uid,
      id: firebaseUser.uid,
      name: user?.name || firebaseUser.displayName || 'Citoyen AfriSOS',
      email: firebaseUser.email || user?.email || '',
      phone: (user as any)?.phone || ''
    };
  }, [firebaseUser?.uid, firebaseUser?.displayName, firebaseUser?.email, user?.name, user?.email, (user as any)?.phone]);
  const { circle } = useFamilyCircle(circleUser);
  const [state, setState] = useState<EldersState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const load = useCallback(async () => { if (firebaseUser) setState(await EldersService.mine()); }, [firebaseUser]);
  useEffect(() => { if (isOpen) void load(); }, [isOpen, load]);

  if (!isOpen) return null;
  const opt = AINES_OPTIONS[0];
  const isOwner = !!circle && !!firebaseUser && circle.ownerId === firebaseUser.uid;
  const followedIds = new Set((state?.asBuyer || []).map((b) => b.elderUid));
  const candidates = (circle?.members || []).filter((m: any) => m.userId && m.userId !== firebaseUser?.uid && m.status !== 'PENDING' && !followedIds.has(m.userId));

  const buy = async () => {
    setError(null);
    if (isGuest || !firebaseUser) { triggerAuthRequiredModal('Pour acheter le Pack Aînés, connecte-toi avec ton compte Google.'); return; }
    if (!assertEmailVerifiedForAction({ user: firebaseUser })) return;
    setBusy(true);
    try {
      await payOfferWithSaspay({ type: 'AINES_PACK', itemId: opt.id }, priceWithFees(opt.netXof), {
        onWaiting: () => setInfo("Page de paiement ouverte. Le Pack s'active tout seul dès que le paiement est reçu."),
        onPaid: () => { setInfo('Ton Pack Aînés est actif.'); void load(); },
        onError: (m) => { setInfo(null); setError(m); }
      });
    } catch (e: any) { setError(e?.message || 'Erreur lors du lancement du paiement.'); }
    finally { setBusy(false); }
  };

  const act = async (fn: () => Promise<{ ok: boolean; data: any }>, okMsg: string) => {
    setError(null); setBusy(true);
    const r = await fn();
    if (r.ok) setInfo(okMsg); else setError(r.data?.error || 'Action impossible.');
    await load();
    setBusy(false);
  };

  return (
    <div data-desktop-overlay="true" data-testid="aines-modal" className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div role="dialog" aria-label="Pack Aînés" className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#0E0E0E] light:bg-[#FFFDF8] text-white light:text-[#171513] border border-[#D4AF37]/50 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-2 p-4 border-b border-white/10 light:border-[#E5E0D5]">
          <div className="flex items-center gap-2"><HeartPulse className="w-5 h-5 text-[#D4AF37] light:text-[#A98720]" /><h2 className="text-sm font-black">Pack Aînés / Parents</h2></div>
          <button type="button" onClick={onClose} aria-label="Fermer" className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-gray-300 light:text-[#57524D] cursor-pointer"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4 space-y-3">
          <ul className="space-y-1.5">
            {BENEFITS.map((b) => (
              <li key={b} className="flex items-start gap-2 text-xs text-gray-200 light:text-[#171513]"><Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-emerald-400 light:text-emerald-700" /><span>{b}</span></li>
            ))}
          </ul>

          {!state?.packActive ? (
            <>
              <p className="text-sm font-black text-[#E6C75A] light:text-[#7A5F00]">{priceWithFees(opt.netXof).toLocaleString('fr-FR')} FCFA pour 30 jours</p>
              <p className="text-xs text-gray-400 light:text-[#57524D]">Paiement direct par Mobile Money. Prix final.</p>
              <button type="button" onClick={buy} disabled={busy} data-testid="aines-buy" className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#E6C65A] via-[#D4AF37] to-[#C59F2D] text-black font-black text-sm disabled:opacity-50 cursor-pointer">{busy ? 'Ouverture du paiement…' : 'Acheter'}</button>
            </>
          ) : (
            <div className="space-y-3" data-testid="aines-manage">
              {!isOwner && <p className="text-xs text-amber-300 light:text-amber-800">Seul le responsable du Cercle familial peut choisir les parents suivis.</p>}
              {(state.asBuyer || []).map((b) => (
                <div key={b.elderUid} className="p-3 rounded-2xl bg-white/5 light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-black">{b.elderName}</p>
                    <p className="text-xs text-gray-300 light:text-[#57524D]">{b.consent ? `Suivi actif · limite ${b.deadlineHour} h` : "En attente de son accord"}</p>
                  </div>
                  <button type="button" disabled={busy} onClick={() => act(() => EldersService.stop(b.elderUid), 'Suivi arrêté.')} className="min-h-[44px] px-3 text-xs underline text-gray-300 light:text-[#57524D] cursor-pointer">Arrêter</button>
                </div>
              ))}
              {isOwner && circle && candidates.length > 0 && (state.asBuyer || []).length < 3 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-gray-200 light:text-[#171513]">Choisir un parent à rassurer :</p>
                  {candidates.map((m: any) => (
                    <button key={m.userId} type="button" disabled={busy} onClick={() => act(() => EldersService.invite(circle.id, m.userId), 'Invitation envoyée : il doit accepter dans son application.')} data-testid={`aines-invite-${m.userId}`} className="w-full min-h-[48px] rounded-2xl border border-[#D4AF37]/40 text-sm font-bold text-left px-3 cursor-pointer">{m.name || 'Membre'}</button>
                  ))}
                </div>
              )}
              {isOwner && candidates.length === 0 && (state.asBuyer || []).length === 0 && (
                <p className="text-xs text-gray-300 light:text-[#57524D]">Ajoute d'abord ton parent à ton Cercle familial (menu Famille), puis reviens ici.</p>
              )}
            </div>
          )}

          {error && <div className="p-3 rounded-2xl bg-red-950/80 light:bg-red-50 border border-red-500/50 text-red-300 light:text-red-800 text-xs flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /><span className="font-semibold">{error}</span></div>}
          {info && <div className="p-3 rounded-2xl bg-emerald-950/80 light:bg-emerald-50 border border-emerald-500/50 text-emerald-300 light:text-emerald-800 text-xs flex items-center gap-2"><CheckCircle2 className="w-4 h-4 shrink-0" /><span className="font-semibold">{info}</span></div>}
        </div>
      </div>
    </div>
  );
};
