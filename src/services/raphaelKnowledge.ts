import { CANONICAL_DEFAULT_MODULES } from '../config/defaultModules';

/**
 * Connaissance de l'application pour Raphaël AI.
 * Générée à partir du registre officiel des modules : Raphaël ne connaît QUE les fonctions
 * réellement disponibles pour l'utilisateur (jamais un module masqué, en maintenance ou verrouillé).
 */
const KNOWLEDGE_MODULE_IDS = [
  'home', 'map', 'report', 'alerts', 'sos', 'profile', 'publications', 'inbox',
  'intelligence', 'copilot', 'trip_protection', 'family', 'shared_position',
  'sentinel', 'missing_persons', 'community_trust', 'referral', 'arrival_confirm',
  'neighborhood_groups', 'transparency_report', 'services', 'explore',
  'wallet', 'monetization', 'security_pack', 'avatar_shop', 'custom_watcher_numbers',
  'support', 'support_chat', 'settings', 'about', 'pro_dashboard', 'pro_verification'
] as const;

export function buildRaphaelAppKnowledgeBlock(
  isModuleOperationalForUser: (moduleId: string) => boolean
): string {
  const lines: string[] = [];
  for (const id of KNOWLEDGE_MODULE_IDS) {
    if (!isModuleOperationalForUser(id)) continue;
    const mod = CANONICAL_DEFAULT_MODULES.find((m) => m.id === id);
    if (!mod) continue;
    lines.push(`- ${mod.name} : ${mod.shortDescription}`);
  }
  if (lines.length === 0) return '';
  return (
    `\n\nGUIDE DE L'APPLICATION AFRISOS (fonctions réellement disponibles pour cet utilisateur) :\n` +
    lines.join('\n') +
    `\n- Les menus se trouvent dans le menu latéral (icône ≡) et dans la barre du bas. Pour une question de type "comment faire ?", explique en 2 à 5 étapes courtes et, si possible, ouvre directement la bonne page avec performAppAction.\n`
  );
}
