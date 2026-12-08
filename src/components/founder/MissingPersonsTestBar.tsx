import React, { useState } from 'react';
import { FlaskConical, Check, X, Flag, Copy } from 'lucide-react';

export type TestVerdict = 'OK' | 'KO' | 'A_SOUMETTRE';

export const MISSING_TEST_STEPS: Array<{ id: string; label: string; how: string }> = [
  { id: 'list', label: 'Liste des avis', how: 'Tu vois 3 fiches « TEST » (enfant, aîné, non identifié).' },
  { id: 'filters', label: 'Filtres et recherche', how: 'Choisis une catégorie, change le tri, tape un mot (ex : boubou).' },
  { id: 'empty', label: 'Message « aucun résultat »', how: 'Tape un mot qui n\'existe pas : un message clair + bouton Déclarer.' },
  { id: 'detail', label: 'Page détail', how: 'Appuie sur « Voir la fiche » : toutes les infos et les conseils.' },
  { id: 'seen', label: 'Bouton « Je l\'ai vu(e) »', how: 'Ouvre le formulaire : l\'avertissement anti-arnaque est visible.' },
  { id: 'scam', label: 'Avertissement anti-arnaque', how: 'Texte lisible, clair en mode clair ET sombre.' },
  { id: 'guide', label: 'Guide premières heures', how: 'Le bloc se déplie avec les conseils et numéros.' },
  { id: 'alert', label: 'Alerte par commune', how: 'Choisis une commune : simulation, rien n\'est enregistré.' },
  { id: 'wall', label: 'Mur « Retrouvés »', how: 'Le compteur et les prénoms d\'exemple s\'affichent.' },
  { id: 'poster', label: 'Affiche partageable', how: 'Le bouton Affiche apparaît sur chaque fiche.' }
];

interface Props {
  verdicts: Record<string, TestVerdict>;
  onVerdict: (stepId: string, v: TestVerdict) => void;
  onReset: () => void;
  onNotify?: (m: string) => void;
}

const VB: Array<{ v: TestVerdict; label: string; Icon: typeof Check; cls: string }> = [
  { v: 'OK', label: 'Bon', Icon: Check, cls: 'bg-emerald-600 text-white' },
  { v: 'KO', label: 'Pas bon', Icon: X, cls: 'bg-red-600 text-white' },
  { v: 'A_SOUMETTRE', label: 'À soumettre', Icon: Flag, cls: 'bg-amber-500 text-[#171513]' }
];

export const MissingPersonsTestBar: React.FC<Props> = ({ verdicts, onVerdict, onReset, onNotify }) => {
  const [open, setOpen] = useState(true);
  const done = MISSING_TEST_STEPS.filter((s) => verdicts[s.id]).length;

  const copyReport = async () => {
    const txt =
      'Rapport test — Personnes disparues\n' +
      MISSING_TEST_STEPS.map((s) => {
        const v = verdicts[s.id];
        const t = v === 'OK' ? 'BON' : v === 'KO' ? 'PAS BON' : v === 'A_SOUMETTRE' ? 'À SOUMETTRE' : 'non testé';
        return `- ${s.label} : ${t}`;
      }).join('\n');
    try {
      await navigator.clipboard.writeText(txt);
      onNotify?.('Rapport copié. Colle-le dans la discussion.');
    } catch {
      onNotify?.('Copie impossible sur cet appareil.');
    }
  };

  return (
    <div className="p-4 rounded-3xl bg-amber-50 dark:bg-[#121620] border-2 border-[#D4AF37] shadow-md space-y-3" data-testid="missing-test-bar">
      <button type="button" onClick={() => setOpen((o) => !o)} className="w-full flex items-center justify-between gap-2 text-left">
        <span className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-[#171513] dark:text-white">
          <FlaskConical className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
          Mode test — {done}/{MISSING_TEST_STEPS.length} vérifiés
        </span>
        <span className="text-[10px] bg-[#D4AF37] text-[#171513] font-black px-2.5 py-0.5 rounded-full">Fondateur</span>
      </button>
      <p className="text-[11px] text-[#171513] dark:text-gray-300">Fiches d'exemple : rien n'est enregistré ni envoyé.</p>
      {open && (
        <div className="space-y-2">
          {MISSING_TEST_STEPS.map((s, i) => (
            <div key={s.id} className="p-2.5 rounded-2xl bg-white dark:bg-black/30 border border-[#E5E0D5] dark:border-white/10 space-y-1.5">
              <div className="text-xs font-black text-[#171513] dark:text-white">{i + 1}. {s.label}</div>
              <div className="text-[11px] text-[#171513] dark:text-gray-300">{s.how}</div>
              <div className="grid grid-cols-3 gap-1.5">
                {VB.map(({ v, label, Icon, cls }) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => onVerdict(s.id, v)}
                    aria-pressed={verdicts[s.id] === v}
                    className={`min-h-[40px] rounded-xl text-[11px] font-black flex items-center justify-center gap-1 border ${
                      verdicts[s.id] === v ? `${cls} border-black/30 ring-2 ring-offset-1 ring-[#D4AF37]` : 'bg-transparent border-[#E5E0D5] dark:border-white/20 text-[#171513] dark:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={copyReport} className="min-h-[44px] rounded-xl bg-[#D4AF37] text-[#171513] text-xs font-black flex items-center justify-center gap-1.5">
              <Copy className="w-4 h-4" /> Copier le rapport
            </button>
            <button type="button" onClick={onReset} className="min-h-[44px] rounded-xl bg-white text-[#171513] border border-[#171513]/25 hover:bg-[#FAF7F0] dark:bg-[#121620] dark:text-white dark:border-white/25 dark:hover:bg-[#1A2030] text-xs font-black">Tout effacer</button>
          </div>
        </div>
      )}
    </div>
  );
};
