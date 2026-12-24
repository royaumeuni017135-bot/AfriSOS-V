/**
 * Feuilles de style externes (polices Google et style de la carte Leaflet).
 * Elles étaient dans index.html et bloquaient l'affichage de toute la page.
 * Ici elles sont ajoutées par le code : l'appli s'affiche d'abord, et ces styles arrivent juste après
 * (les polices utilisent déjà display=swap, la police par défaut de l'appli est celle du téléphone).
 */
const FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;700&family=Caveat:wght@600;700&family=Dancing+Script:wght@600;700&family=Great+Vibes&family=Inter:wght@400;600;700&family=Kalam:wght@400;700&family=Marck+Script&family=Pacifico&family=Playfair+Display:wght@600;700&family=Plus+Jakarta+Sans:wght@500;700&family=Roboto:wght@400;500;700&family=Sacramento&family=Satisfy&display=swap';
const LEAFLET_HREF = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
const LEAFLET_INTEGRITY = 'sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=';

function addStylesheet(href: string, integrity?: string): void {
  if (typeof document === 'undefined') return;
  if (document.querySelector(`link[rel="stylesheet"][href="${href}"]`)) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = href;
  if (integrity) {
    link.integrity = integrity;
    link.crossOrigin = '';
  }
  document.head.appendChild(link);
}

export function loadDeferredStyles(): void {
  try {
    addStylesheet(LEAFLET_HREF, LEAFLET_INTEGRITY);
    addStylesheet(FONTS_HREF);
  } catch {
    // Si l'ajout échoue, l'appli reste utilisable avec les polices du téléphone.
  }
}
