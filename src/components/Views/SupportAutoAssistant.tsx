import React, { useEffect, useRef } from 'react';
import { Bot, ChevronDown, ChevronUp } from 'lucide-react';
import { BotCategory, BotLine, BotState } from '../../utils/supportBot';

interface Props {
  log: BotLine[];
  state: BotState;
  cats: BotCategory[];
  open: boolean;
  onToggle: () => void;
  onChoose: (text: string) => void;
}

/** Assistant automatique du Support : bulles + boutons numérotés (touchables ou à taper). */
export const SupportAutoAssistant: React.FC<Props> = ({ log, state, cats, open, onToggle, onChoose }) => {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (open) endRef.current?.scrollIntoView({ block: 'nearest' }); }, [log, open]);

  let chips: string[] = [];
  if (state.level === 'menu') chips = Array.from({ length: cats.length + 1 }, (_, i) => String(i + 1));
  else if (state.level === 'cat') chips = ['0', ...Array.from({ length: cats[state.cat]?.items.length || 0 }, (_, i) => String(i + 1))];

  return (
    <section data-testid="support-auto-assistant" className="rounded-3xl bg-white dark:bg-[#0E0E0E] border border-[#E5E0D5] dark:border-gray-800 shadow-xs overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="w-full min-h-[44px] px-4 py-2 flex items-center justify-between gap-2 text-left cursor-pointer"
      >
        <span className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#171513] dark:text-white">
          <span className="w-7 h-7 rounded-xl bg-[#D4AF37]/15 text-[#D4AF37] flex items-center justify-center"><Bot className="w-4 h-4" /></span>
          Assistant automatique
        </span>
        {open ? <ChevronUp className="w-4 h-4 text-[#6B6661] dark:text-gray-400" /> : <ChevronDown className="w-4 h-4 text-[#6B6661] dark:text-gray-400" />}
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-2">
          <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
            {log.map(l => (
              <div key={l.id} className={`flex ${l.from === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[92%] px-3 py-2 rounded-2xl text-xs leading-relaxed whitespace-pre-line break-words ${
                  l.from === 'user'
                    ? 'bg-[#D4AF37] text-black font-medium'
                    : 'bg-[#FAF7F0] dark:bg-[#141417] text-[#171513] dark:text-[#F5F1E6] border border-[#E5E0D5] dark:border-gray-800'
                }`}>
                  {l.text}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>
          <div className="flex flex-wrap gap-2" data-testid="support-bot-chips">
            {chips.map(c => (
              <button
                key={c}
                type="button"
                onClick={() => onChoose(c)}
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/10 text-xs font-black text-[#171513] dark:text-white cursor-pointer active:scale-95"
                aria-label={c === '0' ? 'Retour au menu' : `Choisir ${c}`}
              >
                {c === '0' ? '0 · Menu' : c}
              </button>
            ))}
            {state.level === 'human' && (
              <button
                type="button"
                onClick={() => onChoose('menu')}
                className="min-h-[44px] px-3 rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/10 text-xs font-black text-[#171513] dark:text-white cursor-pointer active:scale-95"
              >
                Revenir au menu
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
