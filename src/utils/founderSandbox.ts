import { FOUNDER_EMAIL } from '../services/SentinelService';
import { SentinelleUser } from '../types';
import { auth } from '../config/firebase';

export interface SandboxSimulationState {
  enabled: boolean;
  bypassedSteps: string[];
  simulatedData: Record<string, any>;
}

const SANDBOX_STORAGE_KEY = 'afrisos_founder_sandbox_v1';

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
    const target2 = 'royaumeuni017135@gmail.com';

    const userEmail = (user?.email || '').toLowerCase().trim();
    if (userEmail && (userEmail === target1 || userEmail === target2)) return true;

    const fbEmail = (firebaseUser?.email || '').toLowerCase().trim();
    if (fbEmail && (fbEmail === target1 || fbEmail === target2)) return true;

    const currentAuthEmail = (auth?.currentUser?.email || '').toLowerCase().trim();
    if (currentAuthEmail && (currentAuthEmail === target1 || currentAuthEmail === target2)) return true;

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
}
