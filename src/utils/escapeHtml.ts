/**
 * Échappe un texte avant de l'insérer dans du HTML construit à la main
 * (ex : contenu des bulles Leaflet `bindPopup` / `setPopupContent` / `L.divIcon({ html })`),
 * pour empêcher qu'un nom, un message ou un titre venant d'un utilisateur ou de la base
 * ne soit interprété comme des balises (XSS).
 *
 * Utiliser aussi avec des valeurs numériques/dates déjà sûres ne pose aucun problème :
 * la fonction les laisse telles quelles.
 */
export function escapeHtml(value: unknown): string {
  return String(value ?? '').replace(/[&<>"']/g, (c) => {
    switch (c) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      case "'": return '&#39;';
      default: return c;
    }
  });
}
