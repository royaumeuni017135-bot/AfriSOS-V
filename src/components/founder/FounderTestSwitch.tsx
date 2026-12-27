import React, { useState, useEffect } from 'react';
import { FlaskConical } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { FounderSandboxService } from '../../utils/founderSandbox';

export type FounderTestPageKey = 'sentinel' | 'pro' | 'family' | 'partner' | 'missing';

export interface FounderTestModePreferences {
  sentinel: boolean;
  pro: boolean;
  family: boolean;
  partner: boolean;
  missing: boolean;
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
        family: parsed.family !== false,
        partner: parsed.partner !== false,
        missing: parsed.missing !== false
      };
    }
  } catch {}
  return { sentinel: true, pro: true, family: true, partner: true, missing: true };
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
 * Interrupteur Mode Test pour le compte Fondateur (variante compacte Android-first).
 * - Visible UNIQUEMENT si FounderSandboxService.isFounder.
 * - Rond visible de 28 px : blanc (dark : #121620), bordure #D4AF37.
 * - Icône de fiole de 16 px : #171513 (dark : blanc), aucune opacity.
 * - Pastille d'état de 8 px : vert (#10B981) si activé, gris (#9CA3AF) si désactivé.
 * - Zone tactile de 44 px obtenue par un padding invisible sans agrandir le visuel.
 * - Message temporaire discret de 2 secondes en bas sans décalage.
 */
export const FounderTestSwitch: React.FC<FounderTestSwitchProps> = ({
  page,
  isActive,
  onToggle,
  className = ''
}) => {
  const { user, firebaseUser } = useAuth();
  const isFounder = FounderSandboxService.isFounder(user, firebaseUser);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => {
      setToastMessage(null);
    }, 2000);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  // RÈGLE ABSOLUE : Visible UNIQUEMENT si l'utilisateur est le fondateur officiel
  // N'apparaît JAMAIS pour un citoyen ordinaire
  if (!isFounder) {
    return null;
  }

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    const nextState = !isActive;
    setFounderTestModeForPage(page, nextState);
    onToggle(nextState);
    setToastMessage(nextState ? 'Mode test activé' : 'Mode test désactivé');
  };

  // Le bouton est toujours flottant en bas à droite (au-dessus du bouton Déclarer / des actions flottantes),
  // pour ne jamais gêner la lecture de l'en-tête des pages. Visible uniquement pour le Fondateur (voir plus haut).
  return (
    <>
      <div className="fixed right-4 bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+16px+56px+8px)] z-30">
      <button
        type="button"
        aria-label={`Mode test fondateur : ${isActive ? 'activé' : 'désactivé'}`}
        aria-pressed={isActive}
        onClick={handleToggle}
        className={`w-11 h-11 min-w-[44px] min-h-[44px] inline-flex items-center justify-center p-0 bg-transparent border-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-full select-none shrink-0 ${className}`}
      >
        {/* Rond visible de 28 px */}
        <span
          className="relative w-7 h-7 min-w-[28px] min-h-[28px] max-w-[28px] max-h-[28px] rounded-full bg-white dark:bg-[#121620] border border-[#D4AF37] flex items-center justify-center shadow-xs transition-colors"
          aria-hidden="true"
        >
          {/* Icône de fiole 16 px : texte #171513 en clair, blanc en sombre, aucune opacity */}
          <FlaskConical
            className="w-4 h-4 text-[#171513] dark:text-white"
            strokeWidth={2.2}
          />

          {/* Pastille d'état de 8 px : vert (#10B981) = activé, gris (#9CA3AF) = désactivé */}
          <span
            className={`absolute -top-0.5 -right-0.5 w-2 h-2 min-w-[8px] min-h-[8px] rounded-full border border-white dark:border-[#121620] ${
              isActive
                ? 'bg-[#10B981]'
                : 'bg-[#9CA3AF] dark:bg-[#6B7280]'
            }`}
          />
        </span>
      </button>
      </div>

      {/* Message court de 2 secondes en bas, sans fenêtre ni décalage de mise en page */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] px-4 py-2 rounded-full bg-[#171513] dark:bg-white text-white dark:text-[#171513] text-xs font-bold shadow-xl border border-[#D4AF37]/50 pointer-events-none transition-all duration-200 animate-in fade-in"
        >
          {toastMessage}
        </div>
      )}
    </>
  );
};
