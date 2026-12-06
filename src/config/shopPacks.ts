/**
 * Packs de la Boutique : des lots d'avantages RÉELS (droits datés) que le Fondateur compose, affiche ou masque.
 * Un pack ne peut contenir que des composants que le code sait vraiment livrer : les avantages affichés sont générés
 * à partir de ces composants (impossible de promettre autre chose).
 */
export const PACKS_DOC = { collection: 'appSettings', id: 'boutiquePacks' } as const;

export type PackStatus = 'HIDDEN' | 'ACTIVE' | 'MAINTENANCE' | 'COMING_SOON';
export const PACK_STATUSES: Array<{ value: PackStatus; label: string; hint: string }> = [
  { value: 'ACTIVE', label: 'Actif', hint: 'Visible et achetable par tous' },
  { value: 'MAINTENANCE', label: 'Maintenance', hint: 'Visible, achat suspendu' },
  { value: 'COMING_SOON', label: 'Bientôt', hint: 'Visible, achat impossible' },
  { value: 'HIDDEN', label: 'Masqué', hint: 'Invisible pour les citoyens' }
];

/** Composants livrables. Chacun correspond à un droit daté déjà géré par le serveur. */
export type PackComponentKind = 'trip_pass' | 'aines';
export const PACK_COMPONENTS: Record<PackComponentKind, { entitlementDoc: string; label: string; describe: (days: number) => string }> = {
  trip_pass: {
    entitlementDoc: 'tripPass',
    label: 'Pass Trajet',
    describe: (d) => `Pass Trajet pendant ${d} jours : suivi de trajet jusqu'à 72 h et alerte à tes proches si tu n'arrives pas à l'heure`
  },
  aines: {
    entitlementDoc: 'aines',
    label: 'Pack Aînés',
    describe: (d) => `Pack Aînés pendant ${d} jours : « Je vais bien » quotidien et alerte famille si ton parent ne répond pas`
  }
};

export interface PackComponent { kind: PackComponentKind; days: number }
export interface ShopPack {
  id: string;
  title: string;
  tagline: string;
  priceNetXof: number;
  audience: 'all' | 'student';
  status: PackStatus;
  components: PackComponent[];
}

export const MAX_PACKS = 30;
export const MIN_PACK_NET_XOF = 200;
export const MAX_PACK_NET_XOF = 200000;
export const MAX_COMPONENT_DAYS = 365;

/** Packs proposés au départ. Tous MASQUÉS : le Fondateur décide quand les montrer. */
export const DEFAULT_PACKS: ShopPack[] = [
  {
    id: 'pack_etudiant', title: 'Pack Étudiant', tagline: 'Rentre tranquille le soir : tes proches sont prévenus si tu n\'arrives pas.',
    priceNetXof: 2500, audience: 'student', status: 'HIDDEN', components: [{ kind: 'trip_pass', days: 90 }]
  },
  {
    id: 'pack_famille_tout_compris', title: 'Pack Famille tout compris', tagline: 'Un seul paiement pour protéger tes trajets et tes parents.',
    priceNetXof: 3000, audience: 'all', status: 'HIDDEN', components: [{ kind: 'trip_pass', days: 30 }, { kind: 'aines', days: 30 }]
  }
];

const clip = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const STATUS_SET = new Set<string>(PACK_STATUSES.map((s) => s.value));

export function sanitizePacks(raw: unknown): ShopPack[] {
  const list: any[] = Array.isArray((raw as any)?.packs) ? (raw as any).packs : [];
  const out: ShopPack[] = [];
  const seen = new Set<string>();
  for (const p of list) {
    const id = clip(p?.id, 60).replace(/[^A-Za-z0-9_-]/g, '_');
    const title = clip(p?.title, 50);
    const price = Number(p?.priceNetXof);
    if (!id || !title || seen.has(id) || !Number.isInteger(price) || price < MIN_PACK_NET_XOF || price > MAX_PACK_NET_XOF) continue;
    const components: PackComponent[] = (Array.isArray(p?.components) ? p.components : [])
      .map((c: any) => ({ kind: c?.kind as PackComponentKind, days: Math.round(Number(c?.days)) }))
      .filter((c: PackComponent) => c.kind in PACK_COMPONENTS && Number.isFinite(c.days) && c.days >= 1 && c.days <= MAX_COMPONENT_DAYS);
    // Un même composant ne peut pas être listé deux fois.
    const uniq = components.filter((c, i) => components.findIndex((x) => x.kind === c.kind) === i);
    if (uniq.length === 0) continue;
    seen.add(id);
    out.push({
      id, title, tagline: clip(p?.tagline, 120), priceNetXof: price,
      audience: p?.audience === 'student' ? 'student' : 'all',
      status: STATUS_SET.has(String(p?.status)) ? p.status : 'HIDDEN',
      components: uniq
    });
    if (out.length >= MAX_PACKS) break;
  }
  return out;
}

/** Catalogue effectif : celui du Fondateur s'il existe, sinon les packs de départ (masqués). */
export function effectivePacks(raw: unknown): ShopPack[] {
  const hasDoc = Array.isArray((raw as any)?.packs);
  return hasDoc ? sanitizePacks(raw) : DEFAULT_PACKS;
}

/** Avantages affichés : générés à partir des composants réels. */
export function packBenefits(pack: ShopPack): string[] {
  return pack.components.map((c) => PACK_COMPONENTS[c.kind].describe(c.days));
}

/** Adresse d'école ou d'université (simple contrôle de forme : .edu, .ac.xx, univ…, étudiant). */
export function isStudentEmail(email: unknown): boolean {
  const e = String(email ?? '').trim().toLowerCase();
  const m = e.match(/^[^@\s]+@([^@\s]+)$/);
  if (!m) return false;
  const host = m[1];
  return /(^|\.)edu(\.[a-z]{2})?$/.test(host) || /(^|\.)ac\.[a-z]{2}$/.test(host) || /(^|[.-])(univ|university|universite|etudiant|etudiants|student|students)[a-z0-9-]*\./.test(host + '.');
}

export function packVisibleToCitizen(p: ShopPack): boolean { return p.status !== 'HIDDEN'; }
export function packBuyable(p: ShopPack): boolean { return p.status === 'ACTIVE'; }
/** Packs affichés dans la Boutique : le Fondateur (Mode Fondateur) voit tout, y compris les packs masqués ; un citoyen, ou le Fondateur en Mode utilisateur, ne voit que les packs non masqués. */
export function packsToShow(packs: ShopPack[], asFounder: boolean): ShopPack[] {
  return asFounder ? packs : packs.filter(packVisibleToCitizen);
}
