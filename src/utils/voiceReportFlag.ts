// Petit drapeau : « ce texte vient du bouton micro de la carte ».
// Le formulaire de signalement l'utilise une seule fois pour deviner tout seul
// le type et la gravité (sans rien envoyer).
let pending = false;
export const markVoiceReport = () => { pending = true; };
export const consumeVoiceReport = (): boolean => { const v = pending; pending = false; return v; };
