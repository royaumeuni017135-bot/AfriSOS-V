import '@testing-library/jest-dom';

if (typeof window !== 'undefined' && !window.localStorage) {
  const storage: Record<string, string> = {};
  Object.defineProperty(window, 'localStorage', {
    value: {
      getItem: (key: string) => storage[key] || null,
      setItem: (key: string, value: string) => { storage[key] = value; },
      removeItem: (key: string) => { delete storage[key]; },
      clear: () => { Object.keys(storage).forEach(k => delete storage[k]); }
    },
    writable: true
  });
}

// Mode Fondateur : les tests existants supposent un Fondateur « actif » (le nouveau test de l'interrupteur met ce drapeau à false).
(globalThis as any).__AFRISOS_FOUNDER_MODE_TEST__ = true;
