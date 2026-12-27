/** « Comment réaliser cette mission » : texte simple affiché quand on touche une mission. */
export interface MissionGuide { steps: readonly string[]; tip?: string }

const G = {
  vote: { steps: [
    'Ouvre la Carte ou le fil et choisis un signalement de ta zone.',
    'Si tu as vu la même chose ou si tu es sûr que c\'est vrai, touche le pouce « Confirmer » (le like).',
    'Recommence avec d\'autres signalements jusqu\'à atteindre le nombre demandé.',
  ], tip: 'Ne confirme que ce qui est vrai : les confirmations servent à vérifier les alertes. Pour un incendie, un accident ou une inondation, sois sur place (à moins de 500 m) avec la position du téléphone activée. Ton e-mail ou ton téléphone doit être vérifié.' },
  chat: { steps: [
    'Ouvre Raphaël AI depuis le menu.',
    'Écris ta question dans la zone de message et envoie-la.',
    'Reviens parler à Raphaël jusqu\'à atteindre le nombre d\'échanges demandé aujourd\'hui.',
  ] },
  summary: { steps: [
    'Ouvre le menu latéral.',
    'Touche « Sommaire du jour ».',
    'Lis-le, puis ferme avec la croix en haut à droite.',
  ] },
  safety: { steps: [
    'Ouvre Raphaël AI depuis le menu.',
    'Choisis une action de sécurité (par exemple une analyse de situation ou un conseil de trajet).',
    'Lis la réponse de Raphaël : la vérification compte pour la mission.',
  ] },
  received: { steps: [
    'Publie un signalement vrai et utile avec une photo claire si possible.',
    'Attends que d\'autres personnes vérifiées le confirment.',
  ], tip: 'Tu ne peux pas te confirmer toi-même. Plus ton signalement est précis (lieu, heure), plus il sera confirmé.' },
  receivedLong: { steps: [
    'Publie régulièrement des signalements vrais et précis.',
    'Les comptes vérifiés qui voient la même chose les confirment : chaque confirmation fait avancer la barre.',
  ], tip: 'C\'est une mission longue : il n\'y a pas de limite de temps.' },
  given: { steps: [
    'Confirme les signalements d\'autres citoyens quand tu as la certitude qu\'ils sont vrais.',
    'Chaque confirmation donnée fait avancer la barre.',
  ], tip: 'Mission longue : sans limite de temps. Ne confirme jamais au hasard, et reste sur place (moins de 500 m) pour les signalements physiques.' },
  days: { steps: [
    'Ouvre Raphaël AI et pose-lui une question.',
    'Recommence un autre jour : seuls les jours différents comptent (une seule fois par jour).',
  ], tip: 'Mission longue : reviens quand tu veux, la progression est gardée.' },
} as const;

export function missionGuide(id: string, kind: string): MissionGuide {
  if (id.startsWith('d_vote')) return G.vote;
  if (id.startsWith('d_chat')) return G.chat;
  if (id === 'd_summary') return G.summary;
  if (id === 'd_safety') return G.safety;
  if (id === 'd_recv1') return G.received;
  if (id.startsWith('l_recv') || id.startsWith('g_recv')) return G.receivedLong;
  if (id === 'l_val50') return G.given;
  if (id === 'l_days7' || id === 'g_days30') return G.days;
  return { steps: ['Touche « Récupérer » quand la barre est pleine.'], tip: kind === 'daily' ? 'Cette mission disparaît à minuit.' : undefined };
}
