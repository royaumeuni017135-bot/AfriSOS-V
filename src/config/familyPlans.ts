import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { isSupremeFounder } from './founder';

export interface FamilyPlanInfo {
  id: 'FREE' | 'PLUS' | 'PRO' | 'MAX';
  name: string;
  tagline: string;
  priceMonthlyXof: number;
  priceYearlyXof: number;
  currency: string;
  maxMembers: number;
  features: string[];
  isRecommended?: boolean;
  badge?: string;
  badgeColor?: string;
}

export const FAMILY_TRIAL_MIN_DAYS = 1;
export const FAMILY_TRIAL_MAX_DAYS = 30;
export const FAMILY_TRIAL_DEFAULT_DAYS = 7;
export const FAMILY_TRIAL_PLAN_ID: 'PLUS' = 'PLUS';

export function isFamilySubscriptionExpired(
  circle: { plan?: string; expiryDate?: string | null } | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!circle || !circle.plan || circle.plan === 'FREE') return false;
  if (!circle.expiryDate) return false;
  const expMs = new Date(circle.expiryDate).getTime();
  if (!Number.isFinite(expMs)) return false;
  return expMs <= nowMs;
}

export const DEFAULT_FAMILY_PLANS: Record<'FREE' | 'PLUS' | 'PRO' | 'MAX', FamilyPlanInfo> = {
  FREE: {
    id: 'FREE',
    name: 'Family Free',
    tagline: 'Pour commencer',
    priceMonthlyXof: 0,
    priceYearlyXof: 0,
    currency: 'FCFA',
    maxMembers: 2,
    features: [
      'Jusqu’à 2 membres dans le cercle',
      'Alerte SOS partagée avec la famille',
      'Dernière position d’urgence lors d’un SOS',
      'Journal d’activité du cercle'
    ],
    badge: '🆓 Pour commencer',
    badgeColor: 'bg-gray-800 text-gray-300 border-gray-700'
  },
  PLUS: {
    id: 'PLUS',
    name: 'Family Plus',
    tagline: 'Le meilleur équilibre',
    priceMonthlyXof: 1500,
    priceYearlyXof: 15000,
    currency: 'FCFA',
    maxMembers: 5,
    features: [
      'Jusqu’à 5 membres dans le cercle',
      'Alerte SOS partagée avec toute la famille',
      'Dernière position d’urgence lors d’un SOS',
      'Journal d’activité du cercle'
    ],
    isRecommended: true,
    badge: '⭐ Recommandé',
    badgeColor: 'bg-amber-500/20 text-amber-400 border-amber-500/40'
  },
  PRO: {
    id: 'PRO',
    name: 'Family Pro',
    tagline: 'Pour les familles nombreuses',
    priceMonthlyXof: 3000,
    priceYearlyXof: 30000,
    currency: 'FCFA',
    maxMembers: 10,
    features: [
      'Jusqu’à 10 membres dans le cercle',
      'Alerte SOS partagée avec toute la famille',
      'Dernière position d’urgence lors d’un SOS',
      'Journal d’activité du cercle'
    ],
    badge: '👑 Famille Nombreuse',
    badgeColor: 'bg-purple-500/20 text-purple-300 border-purple-500/40'
  },
  MAX: {
    id: 'MAX',
    name: 'Family Max',
    tagline: 'Capacité maximale',
    priceMonthlyXof: 5000,
    priceYearlyXof: 50000,
    currency: 'FCFA',
    maxMembers: 15,
    features: [
      'Jusqu’à 15 membres dans le cercle',
      'Alerte SOS partagée avec toute la famille',
      'Dernière position d’urgence lors d’un SOS',
      'Journal d’activité du cercle'
    ],
    badge: '💎 Capacité Maximale',
    badgeColor: 'bg-sky-500/20 text-sky-300 border-sky-500/40'
  }
};

export let FAMILY_PLANS: Record<'FREE' | 'PLUS' | 'PRO' | 'MAX', FamilyPlanInfo> = {
  ...DEFAULT_FAMILY_PLANS
};

type FamilyPlansSubscriber = (plans: Record<'FREE' | 'PLUS' | 'PRO' | 'MAX', FamilyPlanInfo>) => void;
const subscribers: Set<FamilyPlansSubscriber> = new Set();

let isListenerActive = false;

export function subscribeFamilyPlans(callback: FamilyPlansSubscriber): () => void {
  subscribers.add(callback);
  // Emit current state immediately
  callback(FAMILY_PLANS);

  if (!isListenerActive && db) {
    isListenerActive = true;
    try {
      const planRef = doc(db, 'pricing_config', 'family_plans');
      onSnapshot(planRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data && data.plans) {
            FAMILY_PLANS = {
              FREE: { ...DEFAULT_FAMILY_PLANS.FREE, ...(data.plans.FREE || {}) },
              PLUS: { ...DEFAULT_FAMILY_PLANS.PLUS, ...(data.plans.PLUS || {}) },
              PRO: { ...DEFAULT_FAMILY_PLANS.PRO, ...(data.plans.PRO || {}) },
              MAX: { ...DEFAULT_FAMILY_PLANS.MAX, ...(data.plans.MAX || {}) }
            };
            subscribers.forEach(sub => sub(FAMILY_PLANS));
          }
        } else if (isSupremeFounder()) {
          // Initialize if document does not exist yet (Founder only)
          setDoc(planRef, {
            plans: DEFAULT_FAMILY_PLANS,
            updatedAt: new Date().toISOString(),
            updatedBy: 'SYSTEM'
          }).catch(() => {});
        }
      }, (err) => {
        console.warn('[FamilyPlans] Error listening to pricing_config/family_plans:', err?.message);
      });
    } catch (e) {
      console.warn('[FamilyPlans] Failed to initialize listener:', e);
    }
  }

  return () => {
    subscribers.delete(callback);
  };
}

export async function saveFamilyPlansToFirestore(
  updatedPlans: Record<'FREE' | 'PLUS' | 'PRO' | 'MAX', FamilyPlanInfo>,
  founderEmail: string
): Promise<boolean> {
  try {
    if (!db) return false;
    const planRef = doc(db, 'pricing_config', 'family_plans');
    await setDoc(planRef, {
      plans: updatedPlans,
      updatedAt: new Date().toISOString(),
      updatedBy: founderEmail
    }, { merge: true });

    FAMILY_PLANS = { ...updatedPlans };
    subscribers.forEach(sub => sub(FAMILY_PLANS));
    return true;
  } catch (err) {
    console.error('[FamilyPlans] Error saving family plans to Firestore:', err);
    return false;
  }
}
