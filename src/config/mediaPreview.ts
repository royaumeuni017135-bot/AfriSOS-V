/**
 * Aperçu des vidéos qui n'ont PAS d'image d'aperçu (affiche).
 * Avant : l'accueil téléchargeait la vidéo entière pour en tirer une image (jusqu'à 25 Mo, plusieurs fois).
 * Maintenant : un cadre sombre avec le bouton lecture ; la vidéo ne se charge qu'au toucher.
 * Remettre à true pour retrouver l'ancien comportement.
 */
export const PREVIEW_POSTERLESS_VIDEOS = false;
