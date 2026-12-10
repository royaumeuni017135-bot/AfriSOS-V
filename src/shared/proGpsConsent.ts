/** Consentement GPS de l'Espace Pro : texte unique (fenêtre d'accord + information à l'invitation) et numéro de version. */
export const GPS_CONSENT_VERSION = 2;
export const GPS_CONSENT_TITLE = 'Partager ma position ?';
export const GPS_CONSENT_POINTS: string[] = [
  'Seulement quand vous êtes « en service ». Hors service, votre position n\'est plus partagée et elle est supprimée.',
  'Elle est vue par le patron, les administrateurs et les chefs de terrain de votre équipe. Un simple chauffeur ne voit que lui-même.',
  'Une position n\'est jamais utilisée au-delà de 30 jours.',
  'Vous pouvez retirer votre accord à tout moment : la position en direct est alors supprimée.',
  'Si vous déclenchez vous-même une alerte SOS ou accident, votre position y est jointe même sans accord de partage, pour qu\'on puisse vous porter secours.'
];
export const GPS_CONSENT_JOIN_INFO =
  'Votre position n\'est partagée avec votre responsable que si vous l\'acceptez, et seulement quand vous êtes en service. Vous pouvez retirer votre accord à tout moment.';
/** Alertes où la position est toujours jointe (action volontaire en cas d'urgence). Les autres types exigent l'accord. */
export const GPS_ALERT_TYPES_WITHOUT_CONSENT = ['SOS', 'ACCIDENT'];
