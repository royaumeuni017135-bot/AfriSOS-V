import React from 'react';
import { Languages } from 'lucide-react';
import { useProLanguage } from '../../context/ProLanguageContext';

/**
 * Réglage de langue dédié à l'Espace Pro séparé uniquement (/espace-pro).
 * N'apparaît nulle part ailleurs dans l'application.
 */
export const ProLanguageToggle: React.FC = () => {
  const { lang, setLang } = useProLanguage();

  return (
    <div
      role="group"
      aria-label="Langue de l'Espace Pro / Espace Pro language"
      data-testid="pro-language-toggle"
      className="w-full mb-2 flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#121620] border border-[#D4AF37]/40 text-[#171513] dark:text-white"
    >
      <span className="flex items-center gap-1.5 text-xs font-bold text-[#57524D] dark:text-[#CBD5E1]">
        <Languages className="w-3.5 h-3.5 shrink-0" />
        {lang === 'en' ? 'Language' : 'Langue'}
      </span>
      <div className="flex rounded-lg overflow-hidden border border-[#D4AF37]/40">
        <button
          type="button"
          data-testid="pro-language-fr"
          aria-pressed={lang === 'fr'}
          onClick={() => setLang('fr')}
          className={`min-h-[32px] px-3 text-xs font-black cursor-pointer ${
            lang === 'fr' ? 'bg-[#D4AF37] text-[#0A0D14]' : 'bg-transparent text-[#57524D] dark:text-[#CBD5E1]'
          }`}
        >
          FR
        </button>
        <button
          type="button"
          data-testid="pro-language-en"
          aria-pressed={lang === 'en'}
          onClick={() => setLang('en')}
          className={`min-h-[32px] px-3 text-xs font-black cursor-pointer ${
            lang === 'en' ? 'bg-[#D4AF37] text-[#0A0D14]' : 'bg-transparent text-[#57524D] dark:text-[#CBD5E1]'
          }`}
        >
          EN
        </button>
      </div>
    </div>
  );
};
