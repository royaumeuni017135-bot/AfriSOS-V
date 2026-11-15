/**
 * Dossier prestataire : liste des pièces, classification automatique et contrôles de cohérence.
 * Partagé entre le formulaire (client) et le serveur : la classification officielle est
 * toujours recalculée côté serveur.
 */

export type ProviderType = 'INDIVIDUAL' | 'COMPANY';
export type LocationType = 'FIXED' | 'MOBILE' | 'BOTH';
export type DossierTier = 'INCOMPLETE' | 'BRONZE' | 'ARGENT' | 'OR';

export const ID_TYPES: Array<{ id: string; label: string }> = [
  { id: 'CNI', label: "Carte nationale d'identité (CNI)" },
  { id: 'PASSPORT', label: 'Passeport' },
  { id: 'RESIDENT', label: 'Carte de résident / consulaire' },
  { id: 'PERMIS', label: 'Permis de conduire' },
  { id: 'ATTESTATION', label: "Attestation d'identité" },
];
export const ID_TYPE_IDS = ID_TYPES.map(t => t.id);

export const LEGAL_FORMS: Array<{ id: string; label: string }> = [
  { id: 'ENTREPRENANT', label: 'Entreprenant / auto-entrepreneur' },
  { id: 'INFORMEL', label: 'Activité informelle (pas encore de RCCM)' },
  { id: 'ETS', label: 'Entreprise individuelle (Ets)' },
  { id: 'SARL', label: 'SARL / SARLU' },
  { id: 'SA', label: 'SA / SAS' },
  { id: 'ASSOCIATION', label: 'Association / GIE / coopérative' },
];
export const LEGAL_FORM_IDS = LEGAL_FORMS.map(t => t.id);

export const PAYMENT_METHODS: Array<{ id: string; label: string }> = [
  { id: 'CASH', label: 'Espèces' },
  { id: 'WAVE', label: 'Wave' },
  { id: 'ORANGE', label: 'Orange Money' },
  { id: 'MTN', label: 'MTN Money' },
  { id: 'MOOV', label: 'Moov Money' },
  { id: 'CARD', label: 'Carte bancaire' },
];
export const PAYMENT_IDS = PAYMENT_METHODS.map(t => t.id);

export const LANGUAGES = ['Français', 'Anglais', 'Dioula', 'Baoulé', 'Bété', 'Sénoufo', 'Arabe'];

export interface DossierDocDef {
  id: string;
  label: string;
  hint: string;
  points: number;
  /** true = bloquant pour la validation */
  required: boolean;
  /** Condition d'affichage */
  when?: 'RCCM' | 'FIXED' | 'COMPANY';
}

export const DOSSIER_DOCS: DossierDocDef[] = [
  { id: 'id_front', label: "Pièce d'identité — recto", hint: 'CNI, passeport ou permis, photo nette, lisible', points: 14, required: true },
  { id: 'id_back', label: "Pièce d'identité — verso", hint: 'Verso de la CNI / permis', points: 6, required: false },
  { id: 'selfie', label: 'Selfie avec la pièce en main', hint: 'Visage et pièce visibles sur la même photo', points: 12, required: true },
  { id: 'rccm', label: 'Extrait RCCM (récent)', hint: 'Extrait délivré par le greffe / CEPICI, de moins de 3 mois', points: 12, required: false, when: 'RCCM' },
  { id: 'dfe', label: 'Attestation fiscale (DFE / NCC)', hint: 'Déclaration fiscale d\'existence ou attestation de régularité', points: 6, required: false, when: 'RCCM' },
  { id: 'statuts', label: 'Statuts / pouvoir du dirigeant', hint: 'Pour une société : statuts ou PV de nomination', points: 4, required: false, when: 'COMPANY' },
  { id: 'proof_address', label: 'Justificatif de domicile', hint: 'Facture CIE/SODECI, quittance, attestation de résidence', points: 8, required: false },
  { id: 'location_photo', label: 'Photo du lieu de service', hint: 'Façade, enseigne ou atelier (lieu fixe)', points: 8, required: false, when: 'FIXED' },
  { id: 'casier', label: 'Extrait de casier judiciaire (B3)', hint: 'De moins de 3 mois — vivement conseillé (sécurité, serrurerie…)', points: 8, required: false },
  { id: 'diploma', label: 'Diplôme / carte professionnelle / agrément', hint: 'Toute preuve de compétence', points: 5, required: false },
  { id: 'insurance', label: 'Assurance professionnelle', hint: 'Responsabilité civile ou assurance véhicule', points: 4, required: false },
  { id: 'vehicle', label: 'Carte grise / permis du véhicule', hint: 'Si vous vous déplacez en véhicule', points: 3, required: false },
  { id: 'activity_proof', label: "Autre justificatif d'activité", hint: 'Facture, carte pro, photo de réalisations…', points: 3, required: false },
];
export const DOSSIER_DOC_IDS = DOSSIER_DOCS.map(d => d.id);

export interface DossierInput {
  providerType?: string;
  legalForm?: string;
  hasRccm?: boolean;
  rccmNumber?: string;
  rccmDate?: string;
  nccNumber?: string;
  fullName?: string;
  birthDate?: string;
  nationality?: string;
  idType?: string;
  idNumber?: string;
  idExpiry?: string;
  homeAddress?: string;
  phone?: string;
  whatsapp?: string;
  proEmail?: string;
  emergencyName?: string;
  emergencyPhone?: string;
  address?: string;
  commune?: string;
  landmark?: string;
  locationType?: string;
  radiusKm?: number;
  lat?: number | null;
  lng?: number | null;
  gpsAccuracy?: number | null;
  available247?: boolean;
  hours?: string;
  teamSize?: number;
  equipment?: string;
  priceInfo?: string;
  languages?: string[];
  payments?: string[];
  certifications?: string;
  references?: Array<{ name?: string; phone?: string; relation?: string }>;
  social?: string;
  experienceYears?: number;
  description?: string;
  docs?: Record<string, string | undefined | null>;
  verification?: { identity?: boolean; rccm?: boolean; location?: boolean; documents?: boolean } | null;
}

export interface ChecklistItem {
  id: string;
  label: string;
  ok: boolean;
  required: boolean;
}

export interface DossierClassification {
  tier: DossierTier;
  score: number; // 0..100
  checklist: ChecklistItem[];
  missingRequired: string[];
  flags: string[];
  verified: { identity: boolean; rccm: boolean; location: boolean };
}

export const TIER_LABELS: Record<DossierTier, string> = {
  INCOMPLETE: 'À compléter',
  BRONZE: 'Bronze',
  ARGENT: 'Argent',
  OR: 'Or',
};

/**
 * Format RCCM ivoirien le plus courant : CI-ABJ-2019-B-12345 (pays-ville-année-type-numéro).
 * Contrôle de forme UNIQUEMENT : ne prouve rien. Seul le greffe / CEPICI peut confirmer.
 */
export function rccmLooksPlausible(raw: string): boolean {
  const v = String(raw || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!v) return false;
  return /^(CI[-/]?)?[A-Z]{2,4}[-/]?(19|20)\d{2}[-/]?[A-Z][-/]?\d{1,7}$/.test(v);
}

/** Zone approximative de la Côte d'Ivoire. */
export function insideCoteDIvoire(lat: number, lng: number): boolean {
  return lat >= 4.2 && lat <= 10.8 && lng >= -8.7 && lng <= -2.4;
}

const filled = (v: unknown, min = 1): boolean => typeof v === 'string' && v.trim().length >= min;

export function classifyDossier(input: DossierInput, duplicates: string[] = [], now: Date = new Date()): DossierClassification {
  const docs = input.docs || {};
  const hasRccm = input.hasRccm === true || filled(input.rccmNumber, 4);
  const isCompany = input.providerType === 'COMPANY';
  const fixed = input.locationType === 'FIXED' || input.locationType === 'BOTH';
  const hasGps = Number.isFinite(Number(input.lat)) && Number.isFinite(Number(input.lng)) && input.lat !== null && input.lng !== null;

  const checklist: ChecklistItem[] = [];
  let points = 0;
  let max = 0;

  for (const def of DOSSIER_DOCS) {
    if (def.when === 'RCCM' && !hasRccm) continue;
    if (def.when === 'COMPANY' && !isCompany) continue;
    if (def.when === 'FIXED' && !fixed) continue;
    const ok = !!docs[def.id];
    checklist.push({ id: `doc:${def.id}`, label: def.label, ok, required: def.required });
    max += def.points;
    if (ok) points += def.points;
  }

  const fieldChecks: Array<[string, string, boolean, number, boolean]> = [
    ['f:identity', 'Identité complète (nom, type et n° de pièce)', filled(input.fullName, 3) && !!input.idType && filled(input.idNumber, 4), 8, true],
    ['f:birth', 'Date de naissance', filled(input.birthDate, 8), 2, false],
    ['f:home', 'Adresse du domicile', filled(input.homeAddress, 5), 3, false],
    ['f:rccm', 'N° RCCM renseigné', !hasRccm || filled(input.rccmNumber, 6), 4, false],
    ['f:ncc', 'N° de compte contribuable (NCC)', !hasRccm || filled(input.nccNumber, 5), 2, false],
    ['f:address', 'Adresse du service (ou zone couverte)', filled(input.address, 5) || filled(input.commune, 2), 4, true],
    ['f:gps', 'Position GPS enregistrée', hasGps, 5, false],
    ['f:contact', 'WhatsApp ou e-mail professionnel', filled(input.whatsapp, 8) || filled(input.proEmail, 5), 2, false],
    ['f:emergency', "Personne à prévenir en cas d'urgence", filled(input.emergencyName, 2) && filled(input.emergencyPhone, 8), 2, false],
    ['f:refs', 'Au moins 1 référence (client ou employeur)', (input.references || []).some(r => filled(r?.name, 2) && filled(r?.phone, 8)), 3, false],
    ['f:activity', 'Matériel, tarifs et horaires précisés', filled(input.equipment, 3) && (filled(input.priceInfo, 3) || filled(input.hours, 3) || input.available247 === true), 3, false],
    ['f:payments', 'Moyens de paiement acceptés', (input.payments || []).length > 0, 1, false],
    ['f:experience', 'Expérience / compétences', Number(input.experienceYears) > 0 || filled(input.certifications, 3), 1, false],
  ];
  for (const [id, label, ok, pts, required] of fieldChecks) {
    checklist.push({ id, label, ok, required });
    max += pts;
    if (ok) points += pts;
  }

  const score = max > 0 ? Math.round((points / max) * 100) : 0;
  const missingRequired = checklist.filter(c => c.required && !c.ok).map(c => c.label);

  const flags: string[] = [];
  if (input.hasRccm && !filled(input.rccmNumber, 4)) flags.push('RCCM annoncé mais numéro manquant');
  if (hasRccm && filled(input.rccmNumber, 4) && !rccmLooksPlausible(input.rccmNumber || '')) {
    flags.push('Format du n° RCCM inhabituel : à vérifier auprès du greffe / CEPICI');
  }
  if (hasRccm && !docs.rccm) flags.push("RCCM déclaré mais extrait non joint");
  if (hasGps && !insideCoteDIvoire(Number(input.lat), Number(input.lng))) flags.push("Position GPS hors de Côte d'Ivoire");
  if (hasGps && Number(input.gpsAccuracy) > 500) flags.push('GPS peu précis (> 500 m)');
  if (!hasGps && fixed) flags.push('Lieu fixe sans position GPS');
  if (input.idExpiry) {
    const t = Date.parse(input.idExpiry);
    if (Number.isFinite(t) && t < now.getTime()) flags.push("Pièce d'identité expirée");
  }
  if (input.birthDate) {
    const t = Date.parse(input.birthDate);
    if (Number.isFinite(t)) {
      const age = (now.getTime() - t) / (365.25 * 24 * 3600 * 1000);
      if (age < 18) flags.push('Candidat mineur (< 18 ans)');
    }
  }
  if (duplicates.length > 0) flags.push(`Mêmes coordonnées (pièce / RCCM / NCC / téléphone) que ${duplicates.length} autre(s) dossier(s)`);

  const v = input.verification || {};
  const verified = { identity: v.identity === true, rccm: v.rccm === true, location: v.location === true };

  let tier: DossierTier;
  if (missingRequired.length > 0) tier = 'INCOMPLETE';
  else if (score >= 80 && verified.identity && flags.length === 0) tier = 'OR';
  else if (score >= 55) tier = 'ARGENT';
  else tier = 'BRONZE';
  // Un dossier signalé ne peut pas dépasser Argent.
  if (tier === 'OR' && flags.length > 0) tier = 'ARGENT';

  return { tier, score, checklist, missingRequired, flags, verified };
}

export type ReputationLevel = 'NEW' | 'RELIABLE' | 'VERY_RELIABLE' | 'EXCELLENT';
export const REPUTATION_LABELS: Record<ReputationLevel, string> = {
  NEW: 'Nouveau',
  RELIABLE: 'Fiable',
  VERY_RELIABLE: 'Très fiable',
  EXCELLENT: 'Excellent',
};

export interface ReputationInput {
  completedJobsCount?: number;
  rating?: number; // 0..5
  reviewCount?: number;
  cancellationRate?: number; // 0..100
  dossierTier?: string | null;
}

/**
 * Niveau de réputation évolutif : il monte avec les interventions réussies et les notes,
 * et ne peut pas dépasser « Fiable » tant que le dossier n'est pas au moins Argent.
 */
export function computeReputation(p: ReputationInput): { level: ReputationLevel; label: string; jobs: number } {
  const jobs = Math.max(0, Math.round(Number(p.completedJobsCount) || 0));
  const reviews = Math.max(0, Math.round(Number(p.reviewCount) || 0));
  const rating = Number(p.rating) || 0;
  const cancel = Number(p.cancellationRate) || 0;
  const tierOk = p.dossierTier === 'ARGENT' || p.dossierTier === 'OR';
  let level: ReputationLevel = 'NEW';
  const goodRating = reviews < 3 ? true : rating >= 4;
  if (jobs >= 3 && goodRating && cancel <= 30) level = 'RELIABLE';
  if (tierOk && jobs >= 10 && reviews >= 5 && rating >= 4.2 && cancel <= 20) level = 'VERY_RELIABLE';
  if (p.dossierTier === 'OR' && jobs >= 30 && reviews >= 15 && rating >= 4.6 && cancel <= 10) level = 'EXCELLENT';
  return { level, label: REPUTATION_LABELS[level], jobs };
}
