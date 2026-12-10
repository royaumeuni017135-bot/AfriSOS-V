import React, { useState } from 'react';
import { ClipboardCopy } from 'lucide-react';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';

/**
 * Bouton Fondateur (lecture seule) : copie l'état réel de tous les modules en texte
 * (identifiant | statut | visible pour les citoyens | nom), pour le coller dans une conversation.
 */
export const FounderCopyModules: React.FC = () => {
  const { modulesList } = useModuleRegistry();
  const [msg, setMsg] = useState('');
  const [text, setText] = useState('');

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
    setText(t);
    try { await navigator.clipboard.writeText(t); setMsg(`✅ ${modulesList.length} modules copiés. Colle-les dans la conversation.`); }
    catch { setMsg('Copie automatique refusée : sélectionne le texte ci-dessous et copie-le.'); }
  };

  return (
    <section className="rounded-2xl border border-dashed border-[#D4AF37]/60 p-3 space-y-2" data-testid="founder-copy-modules">
      <button type="button" onClick={copy} className="w-full min-h-[44px] flex items-center justify-center gap-2 text-sm font-bold text-[#8A6A12] dark:text-[#D4AF37] cursor-pointer">
        <ClipboardCopy className="w-4 h-4" aria-hidden="true" /> Copier l'état des modules
      </button>
      {msg && <p role="status" className="text-xs font-bold text-gray-800 dark:text-gray-100">{msg}</p>}
      {text && <textarea readOnly value={text} onFocus={(e) => e.currentTarget.select()} className="w-full h-40 rounded-xl border border-[#D4AF37]/40 bg-transparent p-2 text-[11px] font-mono" />}
    </section>
  );
};
