import React, { useEffect, useState } from 'react';
import { Users, Check } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { FamilyService } from '../../services/FamilyService';
import type { FamilyCircle } from '../../types';
import type { TripAlertChoice } from '../../services/FamilyTripAlertService';

/**
 * « Prévenir mes proches » : affiché au départ d'un trajet, seulement si le module est actif et si la personne
 * a un Cercle familial avec d'autres membres. Rien n'est coché par défaut : la personne choisit.
 */
interface Props {
  onChange: (choice: TripAlertChoice | null) => void;
  /** Ouvre la page Famille (pour créer le Cercle familial) */
  onOpenFamily?: () => void;
}

export const FamilyTripShare: React.FC<Props> = ({ onChange, onOpenFamily }) => {
  const { firebaseUser, isGuest } = useAuth();
  const { isModuleVisible, isSuperFounder } = useModuleRegistry();
  const enabled = !isGuest && !!firebaseUser && isModuleVisible('family_trip_alerts');
  const [circle, setCircle] = useState<FamilyCircle | null>(null);
  const [circleLoaded, setCircleLoaded] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [arrival, setArrival] = useState(true);
  const [watch, setWatch] = useState(false);
  const [simStep, setSimStep] = useState<0 | 1 | 2 | 3>(0);
  const [simPicked, setSimPicked] = useState<string[]>(['Aya']);

  useEffect(() => {
    let alive = true;
    if (!enabled || !firebaseUser?.uid) { setCircle(null); return; }
    FamilyService.getUserCircle(firebaseUser.uid)
      .then((c) => { if (alive) { setCircle(c); setCircleLoaded(true); } })
      .catch(() => { if (alive) { setCircle(null); setCircleLoaded(true); } });
    return () => { alive = false; };
  }, [enabled, firebaseUser?.uid]);

  const others = (circle?.members || []).filter((m) => m.userId && m.userId !== firebaseUser?.uid && m.status === 'ACTIVE');

  useEffect(() => {
    if (!circle || picked.length === 0) { onChange(null); return; }
    onChange({ circleId: circle.id, recipientIds: picked, notifyArrival: arrival, safetyWatch: watch });
  }, [circle?.id, picked, arrival, watch]);

  if (isSuperFounder && !isGuest && (!enabled || !circle || others.length === 0)) {
    const names = ['Aya', 'Koffi', 'Mariam'];
    const simToggle = (n: string) => setSimPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n]));
    return (
      <div className="rounded-2xl border border-dashed border-[#D4AF37] bg-amber-50 dark:bg-black/30 p-3 space-y-2 text-left">
        <p className="text-xs font-black text-gray-900 dark:text-white">🧪 Simulateur Fondateur : Prévenir mes proches</p>
        <p className="text-[11px] text-gray-600 dark:text-gray-400">Faux cercle, rien n'est envoyé pour de vrai.</p>
        {simStep === 0 && (
          <button type="button" onClick={() => setSimStep(1)} className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-black text-xs font-black cursor-pointer">Lancer la simulation</button>
        )}
        {simStep >= 1 && (
          <div className="flex flex-wrap gap-2">
            {names.map((n) => (
              <button key={n} type="button" onClick={() => simStep === 1 && simToggle(n)} aria-pressed={simPicked.includes(n)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold border ${simPicked.includes(n) ? 'bg-[#D4AF37] border-[#D4AF37] text-black' : 'border-gray-300 dark:border-gray-700 text-gray-800 dark:text-gray-200'}`}>
                {simPicked.includes(n) && <Check className="inline w-3 h-3 mr-1" />}{n}
              </button>
            ))}
          </div>
        )}
        {simStep === 1 && (
          <button type="button" disabled={simPicked.length === 0} onClick={() => setSimStep(2)} className="w-full min-h-[44px] rounded-xl bg-white text-[#171513] border border-[#171513]/25 hover:bg-[#FAF7F0] dark:bg-[#121620] dark:text-white dark:border-white/25 dark:hover:bg-[#1A2030] text-xs font-black cursor-pointer disabled:opacity-40">Étape 2 : je pars</button>
        )}
        {simStep >= 2 && (
          <div className="rounded-xl bg-white dark:bg-[#0B1020] border border-gray-200 dark:border-gray-700 p-2 text-[11px] text-gray-900 dark:text-gray-100">
            <p className="font-black">Ce que {simPicked.join(', ')} reçoit :</p>
            <p>🛡️ Fondateur est en route — a quitté Cocody pour aller au Plateau.</p>
          </div>
        )}
        {simStep === 2 && (
          <button type="button" onClick={() => setSimStep(3)} className="w-full min-h-[44px] rounded-xl bg-white text-[#171513] border border-[#171513]/25 hover:bg-[#FAF7F0] dark:bg-[#121620] dark:text-white dark:border-white/25 dark:hover:bg-[#1A2030] text-xs font-black cursor-pointer">Étape 3 : j'arrive</button>
        )}
        {simStep === 3 && (
          <div className="rounded-xl bg-white dark:bg-[#0B1020] border border-gray-200 dark:border-gray-700 p-2 text-[11px] text-gray-900 dark:text-gray-100">
            <p>🏁 Fondateur est bien arrivé(e) au Plateau.</p>
          </div>
        )}
        {simStep > 0 && (
          <button type="button" onClick={() => { setSimStep(0); setSimPicked(['Aya']); }} className="w-full min-h-[40px] rounded-xl border border-gray-400 text-xs font-bold text-gray-800 dark:text-gray-200 cursor-pointer">Recommencer</button>
        )}
      </div>
    );
  }

  if (enabled && circleLoaded && (!circle || others.length === 0)) {
    // Petit message d'aide : pas de Cercle familial (ou personne d'autre dedans) = personne à prévenir
    const alone = !!circle;
    return (
      <div data-testid="family-trip-hint" className="rounded-2xl border border-[#D4AF37]/40 bg-white dark:bg-black/30 p-3 space-y-2 text-left">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
          <p className="text-xs font-black text-gray-900 dark:text-white">Prévenir mes proches</p>
        </div>
        <p className="text-xs text-gray-700 dark:text-gray-300">
          {alone
            ? 'Invite un proche dans ton Cercle familial pour pouvoir le prévenir quand tu pars.'
            : 'Crée un Cercle familial pour prévenir tes proches quand tu pars en trajet.'}
        </p>
        {onOpenFamily && (
          <button type="button" onClick={onOpenFamily} data-testid="family-trip-hint-open" className="w-full min-h-[44px] rounded-xl bg-[#D4AF37] text-black text-xs font-black cursor-pointer">
            {alone ? 'Ouvrir mon Cercle familial' : 'Créer mon Cercle familial'}
          </button>
        )}
      </div>
    );
  }

  if (!enabled || !circle || others.length === 0) return null;

  const toggle = (uid: string) => setPicked((p) => (p.includes(uid) ? p.filter((x) => x !== uid) : [...p, uid].slice(0, 10)));

  return (
    <div className="rounded-2xl border border-[#D4AF37]/40 bg-white dark:bg-black/30 p-3 space-y-2 text-left">
      <div className="flex items-center gap-2">
        <Users className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
        <p className="text-xs font-black text-gray-900 dark:text-white">Prévenir mes proches</p>
      </div>
      <p className="text-[11px] text-gray-600 dark:text-gray-400">Ils recevront un message quand tu pars. Personne n'est prévenu sans ton choix.</p>
      <div className="flex flex-wrap gap-2">
        {others.map((m) => {
          const on = picked.includes(m.userId);
          return (
            <button
              key={m.userId}
              type="button"
              onClick={() => toggle(m.userId)}
              aria-pressed={on}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border flex items-center gap-1 ${on ? 'bg-[#D4AF37] border-[#D4AF37] text-black' : 'border-gray-300 dark:border-gray-700 text-gray-800 dark:text-gray-200'}`}
            >
              {on && <Check className="w-3 h-3" />}{(m.name || 'Proche').split(' ')[0]}
            </button>
          );
        })}
      </div>
      {picked.length > 0 && (
        <label className="flex items-center gap-2 text-[11px] text-gray-800 dark:text-gray-200 cursor-pointer">
          <input type="checkbox" checked={arrival} onChange={(e) => setArrival(e.target.checked)} className="accent-[#D4AF37]" />
          Les prévenir aussi quand j'arrive
        </label>
      )}
      {picked.length > 0 && (
        <label className="flex items-start gap-2 text-[11px] text-gray-800 dark:text-gray-200 cursor-pointer" data-testid="safety-watch-consent">
          <input type="checkbox" checked={watch} onChange={(e) => setWatch(e.target.checked)} className="accent-[#D4AF37] mt-0.5" />
          <span>Les prévenir si je m'arrête longtemps (15 min) ou si mon téléphone ne répond plus. Ta position n'est jamais envoyée. Décoché par défaut.</span>
        </label>
      )}
    </div>
  );
};
