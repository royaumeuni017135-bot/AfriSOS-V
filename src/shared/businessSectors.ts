/**
 * Secteurs de l'espace entreprise et vocabulaire adapté.
 * - Les 6 secteurs d'origine gardent EXACTEMENT les mêmes mots qu'avant (aucun changement pour les transporteurs).
 * - Les nouveaux secteurs (école, santé, gardiennage, commerce, association, chantier, agriculture) ne sont proposés
 *   que lorsque le module « business_sectors » est actif (caché par défaut) ; le serveur vérifie la même chose.
 * - Aucune donnée d'enfant ni de patient n'est collectée : on ne gère que des « unités » (bus, ambulances, postes…),
 *   des responsables et des alertes, comme pour les transporteurs.
 */
export const BASE_PRO_SECTORS = ['Transport', 'Livraison', 'VTC', 'Taxi', 'Logistique', 'Autre'] as const;
export const NEW_PRO_SECTORS = ['Ecole', 'Sante', 'Gardiennage', 'Commerce', 'Association', 'BTP', 'Agriculture'] as const;
export const ALL_PRO_SECTORS: string[] = [...BASE_PRO_SECTORS, ...NEW_PRO_SECTORS];

export const BASE_VEHICLE_TYPES = ['Taxi', 'VTC', 'Moto', 'Voiture', 'Camion', 'Livraison', 'Autre'] as const;
export const NEW_VEHICLE_TYPES = ['Bus', 'Ambulance', 'Poste', 'Boutique', 'Groupe', 'Engin', 'Parcelle'] as const;
export const ALL_VEHICLE_TYPES: string[] = [...BASE_VEHICLE_TYPES, ...NEW_VEHICLE_TYPES];

export function isNewProSector(sector: unknown): boolean {
  return typeof sector === 'string' && (NEW_PRO_SECTORS as readonly string[]).includes(sector);
}

/**
 * Nom de secteur écrit par l'utilisateur (secteur « Autre »). 40 caractères max, texte simple.
 * Retourne { ok:true, value } (value null = vide), ou { ok:false, error } si le texte contient un contact (téléphone, e-mail, lien).
 */
export function cleanSectorLabel(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  const text = String(raw ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  if (!text) return { ok: true, value: null };
  if (text.length < 2) return { ok: false, error: 'Le nom du secteur est trop court.' };
  if (/@|https?:|www\.|\.(com|net|org|ci)\b/i.test(text) || /(?:\d[\s.-]*){6,}/.test(text)) {
    return { ok: false, error: 'Le nom du secteur ne doit contenir ni numéro, ni e-mail, ni lien.' };
  }
  return { ok: true, value: text };
}

/** Texte affiché pour le secteur d'une entreprise (les 6 secteurs d'origine gardent leur affichage). */
export function displaySector(sector?: string | null, sectorLabel?: string | null): string {
  if (sector === 'Autre' && sectorLabel) return sectorLabel;
  if (sector && (NEW_PRO_SECTORS as readonly string[]).includes(sector)) return SECTOR_VOCAB[sector].label;
  return sector || '';
}

/** Nombre maximum de secteurs en plus du secteur principal. */
export const MAX_EXTRA_SECTORS = 4;

/** Nettoie la liste des secteurs supplémentaires : valeurs connues seulement, sans doublon, sans le secteur principal, 4 maximum. */
export function cleanExtraSectors(raw: unknown, primary?: string | null): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v !== 'string' || !ALL_PRO_SECTORS.includes(v) || v === primary || out.includes(v)) continue;
    out.push(v);
    if (out.length >= MAX_EXTRA_SECTORS) break;
  }
  return out;
}

export function isNewVehicleType(type: unknown): boolean {
  return typeof type === 'string' && (NEW_VEHICLE_TYPES as readonly string[]).includes(type);
}

export interface SectorVocab {
  /** Libellé dans la liste de choix */
  label: string;
  fleetTitle: string;
  unitSingular: string;
  unitPlural: string;
  addUnit: string;
  emptyTitle: string;
  emptyHint: string;
  idLabel: string;
  idPlaceholder: string;
  typeLabel: string;
  typeOptions: Array<{ value: string; label: string }>;
  defaultType: string;
  memberRole: string;
  assignLabel: string;
  noAssign: string;
  unitPrefix: string;
  limitsLabel: string;
  /** Thème de la page du secteur */
  emoji: string;
  accent: string;
  tagline: string;
}

const DEFAULT_VOCAB: SectorVocab = {
  label: 'Transport & Taxis',
  fleetTitle: 'Véhicules de la flotte',
  unitSingular: 'véhicule',
  unitPlural: 'véhicules',
  addUnit: 'Ajouter un véhicule',
  emptyTitle: 'Aucun véhicule enregistré',
  emptyHint: "Ajoutez vos camions, taxis, citernes ou véhicules d'équipe pour le suivi d'activité.",
  idLabel: 'Identifiant du véhicule *',
  idPlaceholder: 'Ex: Camion Fret Abidjan 02 ou VTC VIP',
  typeLabel: 'Type de véhicule',
  typeOptions: [
    { value: 'Camion', label: 'Camion de transport / Poids lourd' },
    { value: 'Voiture', label: 'Mini-car / Gbaka de transport' },
    { value: 'VTC', label: 'VTC / Berline VIP' },
    { value: 'Taxi', label: 'Taxi communal / Compteur' },
    { value: 'Livraison', label: 'Fourgonnette de livraison' },
    { value: 'Moto', label: 'Moto / Courrier rapide' },
    { value: 'Autre', label: 'Autre' }
  ],
  defaultType: 'Camion',
  memberRole: 'Chauffeur / Agent',
  assignLabel: 'Chauffeur :',
  noAssign: '— Aucun chauffeur —',
  unitPrefix: 'Véhicule : ',
  limitsLabel: 'Véhicules',
  emoji: '🚚',
  accent: '#D4AF37',
  tagline: 'Suivez vos véhicules et vos chauffeurs.'
};

const v = (over: Partial<SectorVocab>): SectorVocab => ({ ...DEFAULT_VOCAB, ...over });

export const SECTOR_VOCAB: Record<string, SectorVocab> = {
  Transport: DEFAULT_VOCAB,
  Livraison: { ...DEFAULT_VOCAB, label: 'Livraison & Messagerie' },
  VTC: { ...DEFAULT_VOCAB, label: 'VTC & Chauffeurs VIP' },
  Taxi: { ...DEFAULT_VOCAB, label: 'Taxi' },
  Logistique: { ...DEFAULT_VOCAB, label: 'Logistique & Fret' },
  Autre: { ...DEFAULT_VOCAB, label: 'Autre métier (tous secteurs)', emoji: '🧩', tagline: 'Un espace souple pour tout autre métier.' },
  Ecole: v({
    label: 'École & Transport scolaire',
    emoji: '🚌', accent: '#2563EB', tagline: 'Sécurisez le ramassage et les trajets scolaires.',
    fleetTitle: "Bus de l'établissement", unitSingular: 'bus', unitPlural: 'bus', addUnit: 'Ajouter un bus',
    emptyTitle: 'Aucun bus enregistré', emptyHint: 'Ajoutez vos bus ou minibus scolaires pour suivre les trajets de ramassage.',
    idLabel: 'Identifiant du bus *', idPlaceholder: 'Ex: Bus 3 — ramassage Cocody',
    typeLabel: 'Type de bus', typeOptions: [{ value: 'Bus', label: 'Bus scolaire' }, { value: 'Voiture', label: 'Minibus / Gbaka scolaire' }, { value: 'Autre', label: 'Autre' }],
    defaultType: 'Bus', memberRole: 'Chauffeur / Responsable', assignLabel: 'Chauffeur :', noAssign: '— Aucun chauffeur —', unitPrefix: 'Bus : ', limitsLabel: 'Bus'
  }),
  Sante: v({
    label: 'Santé (cliniques, ambulances)',
    emoji: '🚑', accent: '#DC2626', tagline: 'Coordonnez vos ambulances et vos équipes.',
    fleetTitle: 'Véhicules médicaux', unitSingular: 'ambulance', unitPlural: 'ambulances', addUnit: 'Ajouter une ambulance',
    emptyTitle: 'Aucune ambulance enregistrée', emptyHint: 'Ajoutez vos ambulances et véhicules médicaux pour coordonner les interventions.',
    idLabel: "Identifiant de l'ambulance *", idPlaceholder: 'Ex: Ambulance 1 — Clinique du Plateau',
    typeLabel: 'Type de véhicule', typeOptions: [{ value: 'Ambulance', label: 'Ambulance' }, { value: 'Voiture', label: 'Véhicule de service' }, { value: 'Moto', label: 'Moto de liaison' }, { value: 'Autre', label: 'Autre' }],
    defaultType: 'Ambulance', memberRole: 'Ambulancier / Responsable', assignLabel: 'Responsable :', noAssign: '— Aucun responsable —', unitPrefix: 'Ambulance : ', limitsLabel: 'Ambulances'
  }),
  Gardiennage: v({
    label: 'Gardiennage & Sécurité privée',
    emoji: '🛡️', accent: '#475569', tagline: 'Coordonnez vos agents et vos postes de garde.',
    fleetTitle: 'Postes et sites gardés', unitSingular: 'poste', unitPlural: 'postes', addUnit: 'Ajouter un poste',
    emptyTitle: 'Aucun poste enregistré', emptyHint: 'Ajoutez vos sites ou postes de garde pour coordonner vos agents.',
    idLabel: 'Nom du poste *', idPlaceholder: 'Ex: Poste Résidence Les Palmiers',
    typeLabel: 'Type de poste', typeOptions: [{ value: 'Poste', label: 'Site / poste fixe' }, { value: 'Voiture', label: 'Véhicule de patrouille' }, { value: 'Moto', label: 'Moto de patrouille' }, { value: 'Autre', label: 'Autre' }],
    defaultType: 'Poste', memberRole: 'Agent de sécurité', assignLabel: 'Agent responsable :', noAssign: '— Aucun agent —', unitPrefix: 'Poste : ', limitsLabel: 'Postes'
  }),
  Commerce: v({
    label: 'Commerce & Marchés',
    emoji: '🏪', accent: '#EA580C', tagline: 'Alertez-vous entre commerçants du marché.',
    fleetTitle: 'Boutiques et étals', unitSingular: 'boutique', unitPlural: 'boutiques', addUnit: 'Ajouter une boutique',
    emptyTitle: 'Aucune boutique enregistrée', emptyHint: "Ajoutez les boutiques ou étals de votre marché pour s'alerter entre commerçants.",
    idLabel: 'Nom de la boutique *', idPlaceholder: 'Ex: Étal poissons — Marché de Cocovico',
    typeLabel: "Type d'activité", typeOptions: [{ value: 'Boutique', label: 'Boutique / étal' }, { value: 'Livraison', label: 'Livraison' }, { value: 'Autre', label: 'Autre' }],
    defaultType: 'Boutique', memberRole: 'Commerçant / Responsable', assignLabel: 'Responsable :', noAssign: '— Aucun responsable —', unitPrefix: 'Boutique : ', limitsLabel: 'Boutiques'
  }),
  Association: v({
    label: 'Association & Comité de quartier',
    emoji: '🤝', accent: '#7C3AED', tagline: 'Gardez votre quartier vigilant, ensemble.',
    fleetTitle: 'Groupes et zones', unitSingular: 'groupe', unitPlural: 'groupes', addUnit: 'Ajouter un groupe',
    emptyTitle: 'Aucun groupe enregistré', emptyHint: 'Ajoutez vos groupes de vigilance ou zones de quartier.',
    idLabel: 'Nom du groupe *', idPlaceholder: 'Ex: Vigilance Rue 12 — Yopougon',
    typeLabel: 'Type de groupe', typeOptions: [{ value: 'Groupe', label: 'Groupe de vigilance / zone' }, { value: 'Autre', label: 'Autre' }],
    defaultType: 'Groupe', memberRole: 'Membre / Responsable de zone', assignLabel: 'Responsable :', noAssign: '— Aucun responsable —', unitPrefix: 'Groupe : ', limitsLabel: 'Groupes'
  }),
  BTP: v({
    label: 'Chantier & BTP',
    emoji: '🏗️', accent: '#CA8A04', tagline: 'Suivez vos engins et vos équipes de chantier.',
    fleetTitle: 'Engins et véhicules de chantier', unitSingular: 'engin', unitPlural: 'engins', addUnit: 'Ajouter un engin',
    emptyTitle: 'Aucun engin enregistré', emptyHint: 'Ajoutez vos engins, camions et véhicules de chantier.',
    idLabel: "Identifiant de l'engin *", idPlaceholder: 'Ex: Pelleteuse 2 — Chantier Bingerville',
    typeLabel: "Type d'engin", typeOptions: [{ value: 'Engin', label: 'Engin de chantier' }, { value: 'Camion', label: 'Camion / benne' }, { value: 'Voiture', label: 'Véhicule de service' }, { value: 'Autre', label: 'Autre' }],
    defaultType: 'Engin', memberRole: 'Conducteur / Chef d\'équipe', assignLabel: 'Conducteur :', noAssign: '— Aucun conducteur —', unitPrefix: 'Engin : ', limitsLabel: 'Engins'
  }),
  Agriculture: v({
    label: 'Agriculture & Coopérative',
    emoji: '🌾', accent: '#16A34A', tagline: 'Suivez vos parcelles et vos récoltes.',
    fleetTitle: 'Parcelles et véhicules', unitSingular: 'parcelle', unitPlural: 'parcelles', addUnit: 'Ajouter une parcelle',
    emptyTitle: 'Aucune parcelle enregistrée', emptyHint: 'Ajoutez vos parcelles et véhicules agricoles.',
    idLabel: 'Nom de la parcelle ou du véhicule *', idPlaceholder: 'Ex: Parcelle cacao Nord',
    typeLabel: 'Type', typeOptions: [{ value: 'Parcelle', label: 'Parcelle / plantation' }, { value: 'Camion', label: 'Camion de récolte' }, { value: 'Moto', label: 'Moto' }, { value: 'Autre', label: 'Autre' }],
    defaultType: 'Parcelle', memberRole: 'Producteur / Responsable', assignLabel: 'Responsable :', noAssign: '— Aucun responsable —', unitPrefix: 'Parcelle : ', limitsLabel: 'Parcelles'
  })
};

/** Choix pour le « conteneur » de création : cartes avec emoji. */
export function sectorCards(newSectorsEnabled: boolean, current?: string | null) {
  return sectorChoices(newSectorsEnabled, current).map((o) => ({ ...o, emoji: SECTOR_VOCAB[o.value].emoji, tagline: SECTOR_VOCAB[o.value].tagline, accent: SECTOR_VOCAB[o.value].accent }));
}

export function getSectorVocab(sector?: string | null): SectorVocab {
  return (sector && SECTOR_VOCAB[sector]) || DEFAULT_VOCAB;
}

/** Choix proposés dans les formulaires : les 6 d'origine (comme avant), + les nouveaux si le module est actif ou si c'est déjà le secteur de l'entreprise. */
export function sectorChoices(newSectorsEnabled: boolean, current?: string | null): Array<{ value: string; label: string }> {
  const base = ['Transport', 'VTC', 'Livraison', 'Logistique', 'Autre'];
  const list = [...base];
  if (current === 'Taxi') list.push('Taxi');
  for (const s of NEW_PRO_SECTORS) if (newSectorsEnabled || current === s) list.push(s);
  return list.map((value) => ({ value, label: SECTOR_VOCAB[value].label }));
}
