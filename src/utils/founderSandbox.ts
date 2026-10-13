import { FOUNDER_EMAIL } from '../config/founder';
import { SentinelleUser } from '../types';
import { auth } from '../config/firebase';

export interface SandboxSimulationState {
  enabled: boolean;
  bypassedSteps: string[];
  simulatedData: Record<string, any>;
}

export interface FamilyCitizenTestModeState {
  active: boolean;
  step: 1 | 2 | 3 | 4 | 5 | 6;
  circleCreated: boolean;
  inviteSent: boolean;
  inviteAccepted: boolean;
  planUpgraded?: boolean;
  simulatedPlan?: 'FREE' | 'PLUS' | 'PRO' | 'MAX';
  sosTriggered: boolean;
}

export type SimulatedPlanId = 'FREE' | 'PREMIUM_CHAUFFEUR' | 'PRO' | 'ENTERPRISE';

export interface PlanSimulationState {
  planId: SimulatedPlanId;
  createdAt: number;
  expiresAt: number;
}

const SANDBOX_STORAGE_KEY = 'afrisos_founder_sandbox_v1';
const FAMILY_TEST_MODE_STORAGE_KEY = 'afrisos_founder_family_test_mode_v1';
const PLAN_SIMULATION_STORAGE_KEY = 'afrisos_founder_plan_sim_v1';
const PLAN_SIMULATION_DURATION_MS = 4 * 60 * 60 * 1000; // 4 heures


export class FounderSandboxService {
  private static getStoredState(): SandboxSimulationState {
    try {
      const raw = localStorage.getItem(SANDBOX_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          enabled: parsed.enabled ?? true,
          bypassedSteps: Array.isArray(parsed.bypassedSteps) ? parsed.bypassedSteps : [],
          simulatedData: parsed.simulatedData || {}
        };
      }
    } catch (e) {
      console.warn('[FounderSandbox] Error reading sandbox state:', e);
    }
    return { enabled: true, bypassedSteps: [], simulatedData: {} };
  }

  private static saveState(state: SandboxSimulationState) {
    try {
      localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.warn('[FounderSandbox] Error saving sandbox state:', e);
    }
  }

  /**
   * Check if current user is the official Founder
   */
  static isFounder(user?: SentinelleUser | { email?: string; role?: string; displayRole?: string; isFounder?: boolean; isCoFounder?: boolean } | null, firebaseUser?: { email?: string | null } | null): boolean {
    const target1 = FOUNDER_EMAIL.toLowerCase().trim();

    const userEmail = (user?.email || '').toLowerCase().trim();
    if (userEmail && userEmail === target1) return true;

    const fbEmail = (firebaseUser?.email || '').toLowerCase().trim();
    if (fbEmail && fbEmail === target1) return true;

    const currentAuthEmail = (auth?.currentUser?.email || '').toLowerCase().trim();
    if (currentAuthEmail && currentAuthEmail === target1) return true;

    if (
      user?.role === 'FOUNDER' || 
      (user as any)?.displayRole === 'COFOUNDER' || 
      (user as any)?.isCoFounder === true || 
      (user as any)?.isFounder === true
    ) {
      return true;
    }

    return false;
  }

  static getCitizenTestMode(): { active: boolean; eligibilitySimulated: boolean; formSent: boolean; approvedSimulated: boolean } {
    try {
      const raw = localStorage.getItem('afrisos_founder_citizen_test_mode_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          active: Boolean(parsed.active),
          eligibilitySimulated: Boolean(parsed.eligibilitySimulated),
          formSent: Boolean(parsed.formSent),
          approvedSimulated: Boolean(parsed.approvedSimulated)
        };
      }
    } catch {}
    return { active: false, eligibilitySimulated: false, formSent: false, approvedSimulated: false };
  }

  static saveCitizenTestMode(state: { active: boolean; eligibilitySimulated: boolean; formSent: boolean; approvedSimulated: boolean }) {
    try {
      localStorage.setItem('afrisos_founder_citizen_test_mode_v1', JSON.stringify(state));
    } catch {}
  }

  static resetCitizenTestMode() {
    try {
      localStorage.removeItem('afrisos_founder_citizen_test_mode_v1');
    } catch {}
  }

  static getFamilyCitizenTestMode(): FamilyCitizenTestModeState {
    try {
      const raw = localStorage.getItem(FAMILY_TEST_MODE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          active: Boolean(parsed.active),
          step: (parsed.step >= 1 && parsed.step <= 6) ? parsed.step : 1,
          circleCreated: Boolean(parsed.circleCreated),
          inviteSent: Boolean(parsed.inviteSent),
          inviteAccepted: Boolean(parsed.inviteAccepted),
          planUpgraded: Boolean(parsed.planUpgraded),
          simulatedPlan: parsed.simulatedPlan || 'FREE',
          sosTriggered: Boolean(parsed.sosTriggered)
        };
      }
    } catch {}
    return {
      active: false,
      step: 1,
      circleCreated: false,
      inviteSent: false,
      inviteAccepted: false,
      planUpgraded: false,
      simulatedPlan: 'FREE',
      sosTriggered: false
    };
  }

  static saveFamilyCitizenTestMode(state: FamilyCitizenTestModeState) {
    try {
      localStorage.setItem(FAMILY_TEST_MODE_STORAGE_KEY, JSON.stringify(state));
    } catch {}
  }

  static resetFamilyCitizenTestMode() {
    try {
      localStorage.removeItem(FAMILY_TEST_MODE_STORAGE_KEY);
    } catch {}
  }

  /**
   * Check if sandbox mode is enabled for Founder
   */
  static isSandboxActive(user?: SentinelleUser | { email?: string } | null, firebaseUser?: { email?: string | null } | null): boolean {
    return this.isFounder(user, firebaseUser) && this.getStoredState().enabled;
  }

  /**
   * Generic check whether a restriction/step can be bypassed by Founder
   */
  static canBypassRestriction(
    restrictionId: string,
    user?: SentinelleUser | { email?: string } | null,
    firebaseUser?: { email?: string | null } | null
  ): boolean {
    if (!this.isFounder(user, firebaseUser)) return false;
    const state = this.getStoredState();
    if (!state.enabled) return false;
    // Founder can bypass any restriction automatically if sandbox is active, or if step is in bypassed list
    return true;
  }

  /**
   * Toggle bypass state for a specific step
   */
  static toggleStepBypass(restrictionId: string, bypass: boolean) {
    const state = this.getStoredState();
    const set = new Set(state.bypassedSteps);
    if (bypass) {
      set.add(restrictionId);
    } else {
      set.delete(restrictionId);
    }
    state.bypassedSteps = Array.from(set);
    this.saveState(state);
  }

  /**
   * Toggle global sandbox mode for Founder
   */
  static setSandboxEnabled(enabled: boolean) {
    const state = this.getStoredState();
    state.enabled = enabled;
    this.saveState(state);
  }

  /**
   * Wraps and tags simulated payloads so they are isolated from real data
   */
  static markPayloadAsSimulation<T extends object>(payload: T): T & { isSimulation: boolean; simulationTag: string } {
    return {
      ...payload,
      isSimulation: true,
      simulationTag: 'FOUNDER_SANDBOX_TEST'
    };
  }

  /**
   * Get simulated plan for Founder (Centralized across Espace Pro, Intelligence, etc.)
   * Automatically expires after 4 hours.
   */
  static getSimulatedPlan(user?: any, firebaseUser?: any): SimulatedPlanId | null {
    if (!this.isFounder(user, firebaseUser)) return null;
    try {
      const raw = localStorage.getItem(PLAN_SIMULATION_STORAGE_KEY);
      if (!raw) return null;
      const parsed: PlanSimulationState = JSON.parse(raw);
      if (!parsed || !parsed.planId || !parsed.expiresAt) return null;
      if (Date.now() >= parsed.expiresAt) {
        this.clearSimulatedPlan();
        return null;
      }
      return parsed.planId;
    } catch {
      return null;
    }
  }

  /**
   * Set simulated plan for Founder
   */
  static setSimulatedPlan(planId: SimulatedPlanId | null, user?: any, firebaseUser?: any): void {
    if (user || firebaseUser) {
      if (!this.isFounder(user, firebaseUser)) return;
    }
    if (!planId) {
      this.clearSimulatedPlan();
      return;
    }
    const state: PlanSimulationState = {
      planId,
      createdAt: Date.now(),
      expiresAt: Date.now() + PLAN_SIMULATION_DURATION_MS
    };
    try {
      localStorage.setItem(PLAN_SIMULATION_STORAGE_KEY, JSON.stringify(state));
      window.dispatchEvent(new Event('afrisos_plan_sim_changed'));
    } catch (e) {
      console.warn('[FounderSandbox] Error saving simulated plan:', e);
    }
  }

  /**
   * Clear active simulated plan
   */
  static clearSimulatedPlan(): void {
    try {
      localStorage.removeItem(PLAN_SIMULATION_STORAGE_KEY);
      window.dispatchEvent(new Event('afrisos_plan_sim_changed'));
    } catch {}
  }
}

