/**
 * Assistant automatique du Support (sans IA, sans coût) : menu numéroté 1, 2, 3…
 * L'utilisateur écrit « bonjour » ou touche un numéro ; la réponse vient toute seule, à partir de la FAQ de l'Aide.
 * Tout ce qui n'est ni une salutation ni un numéro part vers l'équipe, comme avant.
 */
export interface BotItem { question: string; answer: string }
export interface BotCategory { id: string; title: string; items: BotItem[] }
export type BotState = { level: 'menu' } | { level: 'cat'; cat: number } | { level: 'human' };
export interface BotLine { id: number; from: 'bot' | 'user'; text: string }

const GREETINGS = ['bonjour', 'bonsoir', 'salut', 'salam', 'hello', 'hi', 'coucou', 'menu', 'aide', 'help', 'start', 'demarrer', 'accueil'];

export function normalizeBotText(s: string): string {
  return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function isGreeting(text: string): boolean {
  const t = normalizeBotText(text);
  if (!t) return false;
  const first = t.split(' ')[0];
  return t.split(' ').length <= 3 && (GREETINGS.includes(t) || GREETINGS.includes(first));
}

export function menuText(cats: BotCategory[]): string {
  const lines = cats.map((c, i) => `${i + 1}. ${c.title}`);
  lines.push(`${cats.length + 1}. Parler à un conseiller`);
  return `Bonjour ! Je suis l’assistant automatique d’AfriSOS. Choisissez un sujet en touchant ou en tapant son numéro :\n\n${lines.join('\n')}`;
}

export function categoryText(cat: BotCategory): string {
  const lines = cat.items.map((it, i) => `${i + 1}. ${it.question}`);
  return `${cat.title}\nChoisissez votre question :\n\n${lines.join('\n')}\n\n0. Retour au menu`;
}

const HUMAN_TEXT = 'D’accord. Écrivez votre message dans la barre en bas : l’équipe AfriSOS vous répondra dès qu’un conseiller le prend en charge. Écrivez « bonjour » pour revenir au menu.';

export interface BotResult { handled: boolean; state: BotState; replies: string[] }

/** Traite un message tapé. handled=false : ce n'est pas pour le robot, le message doit partir à l'équipe. */
export function botHandle(state: BotState, rawText: string, cats: BotCategory[]): BotResult {
  const t = normalizeBotText(rawText);
  if (isGreeting(rawText) || (t === '0' && state.level !== 'human')) {
    return { handled: true, state: { level: 'menu' }, replies: [menuText(cats)] };
  }
  if (/^\d{1,2}$/.test(t) && state.level !== 'human') {
    const n = Number(t);
    if (state.level === 'menu') {
      if (n >= 1 && n <= cats.length) return { handled: true, state: { level: 'cat', cat: n - 1 }, replies: [categoryText(cats[n - 1])] };
      if (n === cats.length + 1) return { handled: true, state: { level: 'human' }, replies: [HUMAN_TEXT] };
    } else if (state.level === 'cat') {
      const cat = cats[state.cat];
      if (cat && n >= 1 && n <= cat.items.length) {
        return {
          handled: true, state,
          replies: [`${cat.items[n - 1].answer}\n\nTapez un autre numéro de cette rubrique, 0 pour le menu, ou écrivez-nous pour parler à un conseiller.`],
        };
      }
    }
    return { handled: true, state, replies: ['Ce numéro n’existe pas. Choisissez un numéro de la liste, ou tapez 0 pour revenir au menu.'] };
  }
  // Message libre : il part vers l'équipe, le robot se met en retrait
  return { handled: false, state: { level: 'human' }, replies: [] };
}

/** Rubriques proposées : celles dont le module est visible, avec au moins une question (jamais Sentinelle, réservée). */
export function buildBotCategories(
  cats: Array<{ id: string; title: string; enabled?: boolean; items?: Array<{ id: string; question: string; answer: string }> }>,
  isModuleVisible: (id: string) => boolean,
  itemModules: Record<string, string>
): BotCategory[] {
  const catModule = (id: string): boolean => {
    if (id === 'wallet') return isModuleVisible('wallet');
    if (id === 'business' || id === 'pro') return isModuleVisible('monetization') || isModuleVisible('pro_dashboard');
    if (id === 'trajet') return isModuleVisible('trip_protection');
    if (id === 'carte') return isModuleVisible('map');
    return true;
  };
  return cats
    .filter(c => c.enabled !== false && c.id !== 'sentinelle' && catModule(c.id))
    .map(c => ({
      id: c.id,
      title: c.title,
      items: (c.items || [])
        .filter(it => { const m = itemModules[it.id]; return !m || isModuleVisible(m); })
        .map(it => ({ question: it.question, answer: it.answer })),
    }))
    .filter(c => c.items.length > 0)
    .slice(0, 9);
}
