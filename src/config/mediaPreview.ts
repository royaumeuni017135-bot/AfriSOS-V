/**
 * Aperçu des vidéos qui n'ont PAS d'image d'aperçu (affiche).
 * Avant : l'accueil téléchargeait la vidéo entière pour en tirer une image (jusqu'à 25 Mo, plusieurs fois).
 * true  = on voit l'aperçu (première image) même sans affiche, mais la vidéo est téléchargée (lourd si le fichier est gros).
 * false = cadre sombre avec bouton lecture ; la vidéo ne se charge qu'au toucher.
 * Choix du Fondateur : true (les aperçus doivent toujours s'afficher ; les vidéos lourdes seront remplacées).
 */
export const PREVIEW_POSTERLESS_VIDEOS = true;
