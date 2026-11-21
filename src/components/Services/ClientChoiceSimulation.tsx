import React, { useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import ChoiceRulesModal from './ChoiceRulesModal';
import ChoiceTrackingPanel, { TrackTab } from './ChoiceTrackingPanel';
import { DEFAULT_CHOICE_SETTINGS, choicePriceFor, choiceWindowMs, isUrgentLevel, URGENCY_NOTICE } from '../../shared/partnerChoice';
import { computeReputation, TIER_LABELS } from '../../shared/partnerDossier';

type Step = 'LIST' | 'CHOSEN' | 'OPEN';
type Outcome = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';

const MOCK = [
  { id: 'm1', name: 'Kouassi Dépannage', km: 1.2, plan: 'PRO', phone: '07 11 22 33 44', p: { completedJobsCount: 42, reviewCount: 30, rating: 4.8, cancellationRate: 4, dossierTier: 'OR' } },
  { id: 'm2', name: 'Atelier Traoré', km: 2.8, plan: 'BASIC', phone: '05 55 66 77 88', p: { completedJobsCount: 6, reviewCount: 4, rating: 4.4, cancellationRate: 8, dossierTier: 'ARGENT' } },
  { id: 'm3', name: 'Nouveau Service Plus', km: 4.5, plan: 'BASIC', phone: '01 02 03 04 05', p: { completedJobsCount: 0, reviewCount: 0, rating: 0, cancellationRate: 0, dossierTier: 'BRONZE' } },
];

/** Mode client (test Fondateur) : parcours complet du choix payant avec les vrais écrans, sans rien écrire en base ni dépenser de jetons. */
export default function ClientChoiceSimulation({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState<Step>('LIST');
  const [urgent, setUrgent] = useState(false);
  const [target, setTarget] = useState<typeof MOCK[number] | null>(null);
  const [chosen, setChosen] = useState<typeof MOCK[number] | null>(null);
  const [outcome, setOutcome] = useState<Outcome>('PENDING');
  const [tab, setTab] = useState<TrackTab>('suivi');
  const [startedAt, setStartedAt] = useState(0);
  const [balance, setBalance] = useState(500);
  const [openAccepted, setOpenAccepted] = useState<typeof MOCK[number] | null>(null);
  const msgs = useRef<any[]>([]);

  const settings = DEFAULT_CHOICE_SETTINGS;
  const windowMs = choiceWindowMs(urgent ? 'HIGH' : 'NORMAL', settings);
  const priceOf = (m: typeof MOCK[number]) => choicePriceFor(computeReputation(m.p as any).level, settings);

  const request = useMemo(() => {
    if (!chosen) return null;
    const created = new Date(startedAt).toISOString();
    return {
      requestId: 'sim-1', createdAt: created,
      status: outcome === 'ACCEPTED' ? 'ACCEPTED' : 'SEARCHING',
      chosenPartnerId: chosen.id, chosenPartnerName: chosen.name,
      choiceStatus: outcome === 'ACCEPTED' ? 'ACCEPTED' : outcome,
      choiceExpiresAt: new Date(outcome === 'EXPIRED' ? startedAt - 1000 : startedAt + windowMs).toISOString(),
      partnerPhone: chosen.phone,
    };
  }, [chosen, outcome, startedAt, windowMs]);

  // Messagerie simulée (en mémoire) : le « prestataire » répond tout seul.
  const call = async (path: string, init?: { method?: string; body?: any }) => {
    if (init?.method === 'POST') {
      msgs.current = [...msgs.current, { id: `c${msgs.current.length}`, from: 'CLIENT', text: init.body.text, createdAt: new Date().toISOString() }];
      setTimeout(() => { msgs.current = [...msgs.current, { id: `p${msgs.current.length}`, from: 'PARTNER', text: "Bonjour, je suis disponible. Pouvez-vous m'envoyer l'adresse exacte ?", createdAt: new Date().toISOString() }]; }, 1800);
      return { success: true };
    }
    return { success: true, messages: msgs.current };
  };

  const pay = () => {
    if (!target) return;
    setBalance(b => b - priceOf(target).tokens);
    setChosen(target); setTarget(null); setOutcome('PENDING'); setTab('suivi'); setStartedAt(Date.now()); msgs.current = []; setStep('CHOSEN');
  };
  const reset = () => { setStep('LIST'); setOpenAccepted(null); setChosen(null); setOutcome('PENDING'); setBalance(500); msgs.current = []; };

  return (
    <div data-testid="client-choice-sim" className="fixed inset-0 z-[110] bg-[#0A0A0A] light:bg-[#F6F1E7] text-[#F5F1E6] light:text-[#2D2821] overflow-y-auto">
      <div className="max-w-md mx-auto p-4 space-y-4">
        <div className="flex items-center justify-between">
          <p className="font-extrabold text-sm">🧪 Mode client — simulation</p>
          <button type="button" onClick={onClose} className="p-2 rounded-full bg-white/10" aria-label="Fermer"><X className="w-4 h-4" /></button>
        </div>
        <p className="text-[11px] opacity-80 leading-snug">Ce sont les vrais écrans que verra un client. Rien n'est écrit en base et aucun vrai jeton n'est dépensé (solde fictif : {balance} jetons).</p>

        {step === 'LIST' && (
          <div className="space-y-3">
            <div className="p-3 rounded-2xl border border-white/10 space-y-2">
              <p className="text-xs font-bold">Niveau d'urgence de la demande</p>
              <div className="grid grid-cols-2 gap-2">
                {[false, true].map(u => (
                  <button key={String(u)} type="button" onClick={() => setUrgent(u)} className={`py-2 rounded-xl text-xs font-extrabold border ${urgent === u ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'border-white/15'}`}>
                    {u ? '🚨 Critique' : 'Normale'}
                  </button>
                ))}
              </div>
              <p className="text-[10px] opacity-80">{URGENCY_NOTICE}</p>
            </div>
            {MOCK.map(m => {
              const price = priceOf(m);
              const rep = computeReputation(m.p as any);
              return (
                <div key={m.id} className="p-3 rounded-2xl border border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      {m.plan !== 'BASIC' && <span className="inline-block mr-1 px-2 py-0.5 rounded-md text-[9px] font-extrabold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">⭐ Recommandé</span>}
                      <p className="font-extrabold text-sm truncate">{m.name}</p>
                      <p className="text-[10px] opacity-80">{m.km} km · {rep.label} · dossier {(TIER_LABELS as any)[m.p.dossierTier] || m.p.dossierTier}</p>
                    </div>
                  </div>
                  <p className="text-[10px] opacity-70">📞 Le numéro s'affiche dès que vous le choisissez ou qu'il accepte.</p>
                  <button type="button" data-testid="sim-choose" onClick={() => setTarget(m)} className="w-full py-2 rounded-xl border border-[#D4AF37]/50 text-[#D4AF37] text-[11px] font-extrabold">
                    ⭐ Choisir ce prestataire · {price.crossedTokens > 0 && <s className="opacity-60 mr-1">{price.crossedTokens}</s>}{price.tokens} jetons
                  </button>
                </div>
              );
            })}
            <p className="text-[11px] opacity-80 px-1">Sans choisir, la demande part à tous les prestataires proches, gratuitement : le premier qui accepte la prend.</p>
            <button type="button" data-testid="sim-send-all" onClick={() => { setOpenAccepted(null); setTab('suivi'); msgs.current = []; setStep('OPEN'); }} className="w-full py-3 rounded-xl bg-[#D4AF37] text-black text-xs font-extrabold">
              Envoyer ma demande à tous les prestataires proches (gratuit)
            </button>
          </div>
        )}

        {step === 'CHOSEN' && request && (
          <div className="space-y-3">
            <ChoiceTrackingPanel request={request} tab={tab} setTab={setTab} call={call} />
            {tab === 'suivi' && outcome === 'ACCEPTED' && <p className="p-3 rounded-2xl border border-emerald-500/30 text-xs">La suite (en route, arrivé, intervention, confirmation, avis) s'affiche comme sur la page de suivi habituelle.</p>}
            <div className="p-3 rounded-2xl border border-dashed border-white/20 space-y-2">
              <p className="text-[10px] font-mono uppercase opacity-70">Fondateur : simuler la suite</p>
              <div className="grid grid-cols-1 gap-2">
                <button type="button" data-testid="sim-accept" onClick={() => setOutcome('ACCEPTED')} className="py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">Le prestataire accepte dans l'application</button>
                <button type="button" onClick={() => setOutcome('DECLINED')} className="py-2 rounded-xl border border-white/20 text-xs font-bold">Le prestataire refuse → ouvert à tous</button>
                <button type="button" onClick={() => setOutcome('EXPIRED')} className="py-2 rounded-xl border border-white/20 text-xs font-bold">Le délai est écoulé → ouvert à tous</button>
                <button type="button" onClick={reset} className="py-2 rounded-xl border border-white/20 text-xs font-bold">Recommencer</button>
              </div>
            </div>
          </div>
        )}
      </div>

      {step === 'OPEN' && (
        <div className="max-w-md mx-auto px-4 pb-8 space-y-3">
          {!openAccepted ? (
            <div className="p-4 rounded-2xl border border-white/10 space-y-2" data-testid="sim-open-waiting">
              <p className="text-sm font-extrabold">Demande envoyée à tous 📡</p>
              <p className="text-[11px] opacity-80 leading-snug">3 prestataires proches et disponibles l'ont reçue. Le premier qui accepte la prend. Vous serez prévenu tout de suite.</p>
            </div>
          ) : (
            <ChoiceTrackingPanel
              request={{ requestId: 'sim-2', createdAt: new Date().toISOString(), status: 'ACCEPTED', assignedPartnerId: openAccepted.id, partnerName: openAccepted.name, partnerPhone: openAccepted.phone }}
              tab={tab} setTab={setTab} call={call}
            />
          )}
          <div className="p-3 rounded-2xl border border-dashed border-white/20 space-y-2">
            <p className="text-[10px] font-mono uppercase opacity-70">Fondateur : simuler la suite</p>
            <button type="button" data-testid="sim-open-accept" onClick={() => setOpenAccepted(MOCK[1])} className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold">Un prestataire accepte</button>
            <button type="button" onClick={reset} className="w-full py-2 rounded-xl border border-white/20 text-xs font-bold">Recommencer</button>
          </div>
        </div>
      )}

      {target && (
        <ChoiceRulesModal
          partnerName={target.name}
          price={priceOf(target)}
          balance={balance}
          urgent={isUrgentLevel(urgent ? 'HIGH' : 'NORMAL')}
          windowMin={Math.round(windowMs / 60000)}
          onConfirm={pay}
          onClose={() => setTarget(null)}
        />
      )}
    </div>
  );
}
