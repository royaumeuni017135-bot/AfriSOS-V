import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

/**
 * Langue dédiée à l'Espace Pro séparé (/espace-pro) UNIQUEMENT.
 * N'affecte jamais le reste de l'application citoyenne : ce contexte n'est monté
 * que par src/ProApp.tsx. Tout composant utilisant useProLanguage() en dehors de
 * ce provider reçoit une valeur par défaut (français, aucun changement de comportement).
 */

export type ProLanguage = 'fr' | 'en';

const STORAGE_KEY = 'afrisos_pro_lang';

interface ProLanguageContextValue {
  lang: ProLanguage;
  setLang: (lang: ProLanguage) => void;
  /** t(texte français, texte anglais) → renvoie l'anglais si la langue Pro est 'en', sinon le français. */
  t: (fr: string, en: string) => string;
}

const defaultValue: ProLanguageContextValue = {
  lang: 'fr',
  setLang: () => undefined,
  t: (fr: string) => fr
};

const ProLanguageContext = createContext<ProLanguageContextValue>(defaultValue);

const readStoredLang = (): ProLanguage => {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === 'en' ? 'en' : 'fr';
  } catch {
    return 'fr';
  }
};

export const ProLanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<ProLanguage>(() => readStoredLang());

  const setLang = useCallback((next: ProLanguage) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* stockage indisponible : la préférence ne survit pas au rechargement, sans effet bloquant */
    }
  }, []);

  const t = useCallback((fr: string, en: string) => (lang === 'en' ? en : fr), [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <ProLanguageContext.Provider value={value}>{children}</ProLanguageContext.Provider>;
};

export function useProLanguage(): ProLanguageContextValue {
  return useContext(ProLanguageContext);
}
