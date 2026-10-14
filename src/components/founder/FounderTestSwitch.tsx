import React from 'react';
import { FlaskConical, ShieldAlert, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { FounderSandboxService } from '../../utils/founderSandbox';

export type FounderTestPageKey = 'sentinel' | 'pro' | 'family';

export interface FounderTestModePreferences {
  sentinel: boolean;
  pro: boolean;
  family: boolean;
}

const STORAGE_KEY = 'afrisos_founder_test_mode_v1';

/**
 * Lit les préférences de mode test par page depuis localStorage.
 * Valeur par défaut : true pour chaque page (essai de l'appareil seulement).
 */
export function getFounderTestModePrefs(): FounderTestModePreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        sentinel: parsed.sentinel !== false,
        pro: parsed.pro !== false,
        family: parsed.family !== false
      };
    }
  } catch {}
  return { sentinel: true, pro: true, family: true };
}

/**
 * Lit l'état du mode test pour une page donnée ('sentinel' | 'pro' | 'family').
 */
export function getFounderTestModeForPage(page: FounderTestPageKey): boolean {
  return getFounderTestModePrefs()[page];
}

/**
 * Enregistre l'état du mode test pour une page donnée dans localStorage.
 */
export function setFounderTestModeForPage(page: FounderTestPageKey, enabled: boolean): void {
  try {
    const current = getFounderTestModePrefs();
    current[page] = enabled;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    window.dispatchEvent(
      new CustomEvent('afrisos_founder_test_mode_changed', {
        detail: { page, enabled }
      })
    );
  } catch (e) {
    console.warn('[FounderTestSwitch] Erreur enregistrement test mode:', e);
  }
}

interface FounderTestSwitchProps {
  page: FounderTestPageKey;
  isActive: boolean;
  onToggle: (newActive: boolean) => void;
  className?: string;
}

/**
 * Interrupteur Mode Test pour le compte Fondateur.
 * - Visible UNIQUEMENT si FounderSandboxService.isFounder.
 * - Interrupteur de 44 px tactile (min-h-[44px]).
 * - Libellé "Mode test" et état "Activé" / "Désactivé" parfaitement contrastés en thèmes Noir et Ivoire.
 * - Placé dans le flux sous l'en-tête de la page, jamais dans l'en-tête.
 */
export const FounderTestSwitch: React.FC<FounderTestSwitchProps> = ({
  page,
  isActive,
  onToggle,
  className = ''
}) => {
  const { user, firebaseUser } = useAuth();
  const isFounder = FounderSandboxService.isFounder(user, firebaseUser);

  // Visible UNIQUEMENT si l'utilisateur est le fondateur officiel
  if (!isFounder) {
    return null;
  }

  const handleToggle = () => {
    const nextState = !isActive;
    setFounderTestModeForPage(page, nextState);
    onToggle(nextState);
  };

  return (
    <div
      className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#0A0D14] border border-gray-200 dark:border-gray-800 shadow-sm flex items-center justify-between gap-3 transition-colors ${className}`}
    >
      {/* Label & Description */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
            isActive
              ? 'bg-amber-100 dark:bg-amber-950/80 text-[#8C7322] dark:text-[#D4AF37]'
              : 'bg-gray-100 dark:bg-gray-800 text-[#57524D] dark:text-[#A1A1AA]'
          }`}
        >
          <FlaskConical className="w-4 h-4" />
        </div>
        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#171513] dark:text-white">
              Mode test
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                isActive
                  ? 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-800'
                  : 'bg-gray-100 dark:bg-gray-800 text-[#57524D] dark:text-[#A1A1AA] border border-gray-300 dark:border-gray-700'
              }`}
            >
              {isActive ? 'Activé' : 'Désactivé'}
            </span>
          </div>
          <span className="text-[10px] text-[#57524D] dark:text-[#CBD5E1] truncate">
            {isActive
              ? 'Outils de test et simulations visibles'
              : 'Affichage identique aux citoyens — Écritures réelles'}
          </span>
        </div>
      </div>

      {/* Switch Button (44px min tap target) */}
      <button
        type="button"
        role="switch"
        aria-checked={isActive}
        aria-label={`Mode test ${isActive ? 'activé' : 'désactivé'}`}
        onClick={handleToggle}
        className="min-h-[44px] min-w-[56px] flex items-center justify-center cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#D4AF37] rounded-full"
      >
        <span
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
            isActive ? 'bg-[#D4AF37]' : 'bg-[#D9D5CC] dark:bg-[#2A2F3A]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
              isActive ? 'translate-x-5' : 'translate-x-0'
            }`}
          />
        </span>
      </button>
    </div>
  );
};
