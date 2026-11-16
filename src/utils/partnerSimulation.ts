import { classifyDossier } from '../shared/partnerDossier';
import {
  DEFAULT_PARTNER_PLANS,
  PARTNER_JOB_TRANSITIONS,
  PARTNER_PLAN_IDS,
  computePartnerCommission,
} from '../shared/partnerPlans';

/**
 * Simulation PAGE PAR PAGE de l'espace prestataire (Fondateur uniquement).
 * Aucune écriture, aucun appel serveur : tout vit en mémoire et disparaît en quittant la page.
 * Même principe que le mode test de l'Espace Pro : une barre fait avancer d'étape en étape,
 * et la vraie page affiche ce que verrait un prestataire à chaque étape.
 */
export type PartnerSimState = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const PARTNER_SIM_LAST: PartnerSimState = 7;

export const PARTNER_SIM_DESCRIPTIONS: Record<PartnerSimState, string> = {
  1: "Découverte : le citoyen voit « Devenir prestataire »",
  2: 'Candidature envoyée : page « en cours d\'examen »',
  3: 'Validé par le Fondateur : tableau de bord vide',
  4: 'Une demande arrive dans mes services',
  5: 'Intervention acceptée : étapes en cours',
  6: 'Intervention terminée : commission en attente du client',
  7: 'Offre Pro active (commission réduite)',
};

export const PARTNER_SIM_NEXT: Record<number, string> = {
  1: "Simuler l'envoi de ma candidature",
  2: 'Simuler la validation par le Fondateur',
  3: "Simuler l'arrivée d'une demande",
  4: "Simuler l'acceptation de la demande",
  5: "Simuler la fin de l'intervention",
  6: "Simuler le passage à l'offre Pro",
};

let state: PartnerSimState | null = null;
let availability: 'AVAILABLE' | 'BUSY' | 'OFFLINE' = 'OFFLINE';
let planId: 'BASIC' | 'PRO' | 'PREMIUM' = 'BASIC';
let open: any[] = [];
let mine: any[] = [];
let profile: any = {};
let submitted: any = null;
let submittedAt = 0;
const SIM_EDIT_HOURS = 6;
const SIM_FACTS = { experienceYears: 5, languages: ['Français', 'Dioula'], payments: ['CASH', 'WAVE', 'ORANGE'], providerType: 'INDIVIDUAL', memberSince: new Date().toISOString() };

const SAMPLE_JOB = {
  requestId: 'SIM-0001',
  category: 'MECHANIC',
  urgency: 'HIGH',
  estimatedPrice: 10000,
  description: 'Voiture en panne (démarrage impossible). Simulation.',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

function commissionRate(): number {
  return DEFAULT_PARTNER_PLANS.plans[planId].commissionRate;
}

function pendingCommission(price: number) {
  const { commission, partnerNet } = computePartnerCommission(price, commissionRate());
  return {
    amountXof: price,
    ratePercent: commissionRate(),
    commissionXof: commission,
    partnerNetXof: partnerNet,
    planId,
    status: 'PENDING_CONFIRMATION',
  };
}

function rebuild(s: PartnerSimState) {
  profile = {};
  if (s <= 1) { submitted = null; submittedAt = 0; }
  availability = s >= 4 ? 'AVAILABLE' : 'OFFLINE';
  planId = s === 7 ? 'PRO' : 'BASIC';
  open = [];
  mine = [];
  if (s === 4) open = [{ ...SAMPLE_JOB, status: 'SEARCHING', area: 'Yopougon, Abidjan' }];
  if (s === 5) mine = [{ ...SAMPLE_JOB, status: 'ACCEPTED', address: 'Yopougon Niangon, rue 12 (simulation)', clientPhone: '07 00 00 00 00', chosenByClient: true }];
  if (s >= 6) mine = [{ ...SAMPLE_JOB, status: 'COMPLETED', address: 'Yopougon Niangon, rue 12 (simulation)', commission: pendingCommission(SAMPLE_JOB.estimatedPrice) }];
}

function plansPayload() {
  return PARTNER_PLAN_IDS.map(id => DEFAULT_PARTNER_PLANS.plans[id]);
}

function partnerPayload() {
  const plan = DEFAULT_PARTNER_PLANS.plans[planId];
  const done = state !== null && state >= 6 ? 1 : 0;
  return {
    partnerId: 'sim_partner',
    businessName: 'Garage Test (simulation)',
    displayName: 'Garage Test (simulation)',
    serviceCategories: ['MECHANIC', 'AUTO_ASSISTANCE'],
    status: 'ACTIVE',
    availability,
    rating: done ? 4.8 : 0,
    reviewCount: done ? 1 : 0,
    completedJobsCount: done,
    planId,
    planExpiresAt: planId === 'BASIC' ? null : new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
    commissionRate: plan.commissionRate,
    maxActiveJobs: plan.maxActiveJobs,
    badge: plan.badge,
    dossierTier: 'ARGENT',
  };
}

export const PartnerSimulation = {
  getState(): PartnerSimState | null {
    return state;
  },
  isActive(): boolean {
    return state !== null;
  },
  set(next: PartnerSimState | null) {
    state = next;
    if (next !== null) rebuild(next);
  },

  /** Remplace les appels serveur de l'espace prestataire pendant la simulation. */
  handle(path: string, init?: { method?: string; body?: any }): any {
    const method = (init?.method || 'GET').toUpperCase();
    const body = init?.body || {};

    if (path === '/api/partner/me') {
      const s = state as PartnerSimState;
      if (s <= 1) return { success: true, partner: null, application: null, plans: plansPayload(), periodDays: DEFAULT_PARTNER_PLANS.periodDays };
      if (s === 2) {
        return {
          success: true,
          partner: null,
          application: submitted
            ? { status: 'PENDING', businessName: submitted.businessName, rejectionReason: null, tier: submitted.__tier, editableUntil: new Date(submittedAt + SIM_EDIT_HOURS * 3600 * 1000).toISOString() }
            : { status: 'PENDING', businessName: 'Garage Test (simulation)', rejectionReason: null, tier: 'ARGENT', editableUntil: new Date(Date.now() + SIM_EDIT_HOURS * 3600 * 1000).toISOString() },
          plans: plansPayload(),
          periodDays: DEFAULT_PARTNER_PLANS.periodDays,
        };
      }
      return { success: true, partner: partnerPayload(), application: null, plans: plansPayload(), periodDays: DEFAULT_PARTNER_PLANS.periodDays };
    }

    if (path === '/api/partner/application') {
      if (!submitted) return { success: false, error: 'Mode simulation : aucun dossier envoyé.' };
      const { __tier, ...rest } = submitted;
      return { success: true, application: rest };
    }

    if (path === '/api/partner/apply' && method === 'POST') {
      // Mêmes contrôles que le vrai envoi : le dossier doit être réellement rempli.
      if (String(body.businessName || '').trim().length < 2) return { success: false, error: "Indiquez le nom de votre activité." };
      if (!Array.isArray(body.categories) || body.categories.length === 0) return { success: false, error: 'Choisissez au moins un service.' };
      if (String(body.description || '').trim().length < 20) return { success: false, error: 'Décrivez vos services (20 caractères minimum).' };
      if (String(body.fullName || '').trim().length < 3) return { success: false, error: 'Indiquez votre nom complet.' };
      if (!body.docs?.id_front || !body.docs?.selfie) return { success: false, error: "Ajoutez votre pièce d'identité (recto) et un selfie avec la pièce." };
      if (!body.acceptTerms) return { success: false, error: 'Acceptez les conditions pour envoyer.' };
      const c = classifyDossier({ ...body } as any, []);
      const keep = submittedAt;
      PartnerSimulation.set(2);
      submitted = { ...body, __tier: c.tier };
      submittedAt = keep && submitted ? keep : Date.now();
      return { success: true };
    }

    if (path === '/api/partner/availability' && method === 'POST') {
      const a = String(body.availability || '');
      if (a === 'AVAILABLE' || a === 'BUSY' || a === 'OFFLINE') availability = a;
      return { success: true };
    }

    if (path === '/api/partner/requests') {
      return { success: true, open: open.map(j => ({ ...j })), mine: mine.map(j => ({ ...j })) };
    }

    if (path === '/api/partner/requests/action' && method === 'POST') {
      const id = String(body.requestId || '');
      const action = String(body.action || '');
      if (action === 'DECLINE') {
        mine = mine.filter(j => j.requestId !== id);
        return { success: true, status: 'SEARCHING' };
      }
      if (action === 'ACCEPT') {
        const idx = open.findIndex(j => j.requestId === id);
        const j = idx >= 0 ? open[idx] : mine.find(x => x.requestId === id);
        if (!j) return { success: false, error: 'Demande introuvable (simulation).' };
        open = open.filter(x => x.requestId !== id);
        mine = [...mine.filter(x => x.requestId !== id), { ...j, status: 'ACCEPTED', address: 'Yopougon Niangon, rue 12 (simulation)', clientPhone: '07 00 00 00 00' }];
        return { success: true, status: 'ACCEPTED' };
      }
      const t = PARTNER_JOB_TRANSITIONS[action];
      const job = mine.find(j => j.requestId === id);
      if (!t || !job || !t.from.includes(job.status)) return { success: false, error: "Cette étape n'est pas possible maintenant." };
      job.status = t.to;
      if (action === 'COMPLETE') {
        job.commission = pendingCommission(Number(job.estimatedPrice) || 0);
        return { success: true, status: t.to, commission: job.commission };
      }
      return { success: true, status: t.to };
    }

    if (path === '/api/partner/plan/subscribe' && method === 'POST') {
      const id = String(body.planId || '');
      if (id === 'PRO' || id === 'PREMIUM') {
        planId = id;
        return { success: true };
      }
      return { success: false, error: 'Offre inconnue (simulation).' };
    }

    if (path === '/api/partner/profile') {
      if (method === 'POST') profile = { ...body };
      return { success: true, profile: { ...profile, facts: SIM_FACTS } };
    }

    if (path === '/api/partner/stats') {
      const done = state !== null && state >= 6;
      const c = done ? pendingCommission(SAMPLE_JOB.estimatedPrice) : null;
      return {
        success: true,
        stats: {
          completed: done ? 1 : 0,
          inProgress: state === 5 ? 1 : 0,
          last30: done ? 1 : 0,
          earnedNet: c ? c.partnerNetXof : 0,
          commissionPaid: 0,
          commissionPending: c ? c.commissionXof : 0,
          rating: done ? 4.8 : 0,
          reviewCount: done ? 1 : 0,
          criteria: done ? { punctuality: 5, quality: 5, price: 4, courtesy: 5 } : { punctuality: 0, quality: 0, price: 0, courtesy: 0 },
          reviews: done ? [{ stars: 5, comment: 'Arrivé vite, travail propre. Merci ! (simulation)', createdAt: new Date().toISOString() }] : [],
        },
      };
    }

    return { success: false, error: 'Action non disponible en simulation.' };
  },
};
