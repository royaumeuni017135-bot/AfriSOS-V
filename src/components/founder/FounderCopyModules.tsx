import React, { useState } from 'react';
import { ClipboardCopy, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';

/**
 * Petit bouton Fondateur (lecture seule) : copie l'état réel de tous les modules en texte
 * (identifiant | statut | visible pour les citoyens | nom), pour le coller dans une conversation.
 * Si la copie automatique est refusée, une fenêtre affiche le texte à copier à la main.
 */
export const FounderCopyModules: React.FC = () => {
  const { modulesList } = useModuleRegistry();
  const [done, setDone] = useState(false);
  const [fallback, setFallback] = useState('');

  const build = () => {
    const rows = [...modulesList].sort((a, b) => a.id.localeCompare(b.id));
    return [
      `État des modules (${rows.length}) — ${new Date().toLocaleString('fr-FR')}`,
      'id | statut | visible citoyens | nom',
      ...rows.map((m) => `${m.id} | ${m.status} | ${m.isCitizenVisible ? 'oui' : 'non'} | ${m.name}`)
    ].join('\n');
  };

  const copy = async () => {
    const t = build();
    try {
      await navigator.clipboard.writeText(t);
      setDone(true);
      window.setTimeout(() => setDone(false), 2500);
    } catch { setFallback(t); }
  };

  return (
    <>
      <button type="button" onClick={copy} data-testid="founder-copy-modules" className="flex-none min-h-[48px] px-3 rounded-2xl border border-dashed border-[var(--gold)]/70 text-[var(--gold)] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer" aria-label="Copier l'état des modules">
        <ClipboardCopy className="w-4 h-4" aria-hidden="true" /> {done ? `✅ ${modulesList.length} copiés` : 'Modules'}
      </button>
      {fallback && createPortal(
        <div className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-lg flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#101624] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="font-black text-sm text-gray-900 dark:text-white">État des modules</p>
              <button type="button" onClick={() => setFallback('')} aria-label="Fermer" className="min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer text-gray-700 dark:text-gray-200"><X className="w-5 h-5" /></button>
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-300">Copie automatique refusée : touche le texte, sélectionne tout et copie.</p>
            <textarea readOnly value={fallback} onFocus={(e) => e.currentTarget.select()} className="w-full h-64 rounded-xl border border-[#D4AF37]/40 bg-transparent p-2 text-[11px] font-mono text-gray-900 dark:text-gray-100" />
          </div>
        </div>,
        document.body
      )}
    </>
  );
};
