// Pages publiques (vraies pages web pour Google). Même liste que server/seoPages.ts (un test vérifie l'accord).
export const PUBLIC_SEO_PAGES: ReadonlyArray<{ path: string; label: string }> = [
  { path: '/a-propos', label: 'À propos' },
  { path: '/comment-ca-marche', label: 'Comment ça marche' },
  { path: '/faq', label: 'Questions fréquentes (FAQ)' },
  { path: '/politique-de-confidentialite', label: 'Confidentialité' }
];
