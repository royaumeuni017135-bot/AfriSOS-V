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
}

export const FamilyTripShare: React.FC<Props> = ({ onChange }) => {
  const { firebaseUser, isGuest } = useAuth();
  const { isModuleVisible } = useModuleRegistry();
  const enabled = !isGuest && !!firebaseUser && isModuleVisible('family_trip_alerts');
  const [circle, setCircle] = useState<FamilyCircle | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [arrival, setArrival] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!enabled || !firebaseUser?.uid) { setCircle(null); return; }
    FamilyService.getUserCircle(firebaseUser.uid).then((c) => { if (alive) setCircle(c); }).catch(() => { if (alive) setCircle(null); });
    return () => { alive = false; };
  }, [enabled, firebaseUser?.uid]);

  const others = (circle?.members || []).filter((m) => m.userId && m.userId !== firebaseUser?.uid && m.status === 'ACTIVE');

  useEffect(() => {
    if (!circle || picked.length === 0) { onChange(null); return; }
    onChange({ circleId: circle.id, recipientIds: picked, notifyArrival: arrival });
  }, [circle?.id, picked, arrival]);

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
    </div>
  );
};
