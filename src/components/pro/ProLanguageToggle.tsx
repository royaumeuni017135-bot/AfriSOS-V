import React, { useEffect, useRef, useState } from 'react';
import { Languages, ChevronDown } from 'lucide-react';
import { useProLanguage } from '../../context/ProLanguageContext';

/**
 * Choix de langue de l'Espace Pro séparé (/espace-pro) uniquement : un petit carré fixe posé PAR-DESSUS l'entête, en haut à droite (il ne décale rien et suit l'entête collé en haut)
 * qui se déplie légèrement au toucher pour proposer Français / English.
 */
export const ProLanguageToggle: React.FC = () => {
  const { lang, setLang } = useProLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: Event) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const pick = (l: 'fr' | 'en') => { setLang(l); setOpen(false); };
  const item = (l: 'fr' | 'en', label: string) => (
    <button type="button" role="option" aria-selected={lang === l} data-testid={`pro-language-${l}`} onClick={() => pick(l)}
      className={`w-full min-h-[40px] px-3 text-left text-xs font-bold cursor-pointer ${lang === l ? 'bg-[#D4AF37] text-[#0A0D14]' : 'text-[#171513] dark:text-white hover:bg-[#D4AF37]/15'}`}>
      {label}
    </button>
  );

  return (
    <div ref={ref} className="fixed right-2 z-50" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 8px)' }} data-testid="pro-language-toggle">
      <button type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={(lang === 'en' ? 'Language: ' : 'Langue : ') + lang.toUpperCase()} data-testid="pro-language-button" onClick={() => setOpen((o) => !o)}
        className="w-10 h-10 rounded-lg bg-white/90 dark:bg-[#121620]/90 border border-[#D4AF37]/50 text-[#171513] dark:text-white flex flex-col items-center justify-center gap-0 cursor-pointer shadow-sm">
        <Languages className="w-3.5 h-3.5 text-[#8A6A12] dark:text-[#D4AF37]" />
        <span className="text-[10px] font-black leading-tight flex items-center">{lang.toUpperCase()}<ChevronDown className={`w-2.5 h-2.5 transition-transform ${open ? 'rotate-180' : ''}`} /></span>
      </button>
      {open && (
        <div role="listbox" className="absolute right-0 top-full mt-1 z-50 w-32 rounded-lg overflow-hidden border border-[#D4AF37]/50 bg-white dark:bg-[#121620] shadow-lg animate-in fade-in duration-150">
          {item('fr', 'Français')}
          {item('en', 'English')}
        </div>
      )}
    </div>
  );
};
