import { BusinessAccount, Fleet, Vehicle, BusinessMember, SubscriptionPlanId } from '../types';
import { PLAN_LIMITS } from '../shared/proLimits';

export type ProSimulationState = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface ProSimulationData {
  state: ProSimulationState;
  businessAccount: BusinessAccount | null;
  fleets: Fleet[];
  vehicles: Vehicle[];
  members: BusinessMember[];
  effectivePlanId: SubscriptionPlanId;
  isInvitedMemberView?: boolean;
  pendingRequest?: {
    reference: string;
    amount: number;
    delay: string;
  };
}

const STORAGE_KEY = 'afrisos_pro_simulation_v1';

export const ProSimulationService = {
  getSimulationState(): ProSimulationState | null {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (parseInt(raw, 10) as ProSimulationState) : null;
  },

  setSimulationState(state: ProSimulationState | null) {
    if (state === null) {
      sessionStorage.removeItem(STORAGE_KEY);
    } else {
      sessionStorage.setItem(STORAGE_KEY, state.toString());
    }
    window.dispatchEvent(new CustomEvent('afrisos_pro_sim_changed'));
  },

  clearSimulation() {
    this.setSimulationState(null);
  },

  isActive(): boolean {
    return this.getSimulationState() !== null;
  },

  getState(): ProSimulationState | null {
    return this.getSimulationState();
  },

  getData(): ProSimulationData | null {
    const s = this.getSimulationState();
    return s ? this.getMockData(s) : null;
  },

  getMockData(state: ProSimulationState): ProSimulationData {
    const now = new Date().toISOString();
    const bizId = 'biz_demo_123';
    const ownerUid = 'usr_demo_owner';
    
    let businessAccount: BusinessAccount | null = null;
    let fleets: Fleet[] = [];
    let vehicles: Vehicle[] = [];
    let members: BusinessMember[] = [];
    let effectivePlanId: SubscriptionPlanId = 'FREE';
    let isInvitedMemberView = false;
    let pendingRequest = undefined;

    if (state >= 3) {
      businessAccount = {
        id: bizId,
        companyName: 'Équipe Démo',
        sector: 'Logistique',
        rccm: undefined,
        fleetSize: 1,
        contactEmail: 'demo_at_equipe.test',
        ownerUserId: ownerUid,
        status: 'active',
        verificationStatus: 'none',
        createdAt: now,
        updatedAt: now,
      };

      fleets = [{
        id: 'fl_demo_1',
        businessId: bizId,
        name: 'Flotte Principale',
        vehiclesCount: 0,
        driversCount: 1,
        adminUserId: ownerUid,
        activeZone: 'Zone Démo',
      }];

      members = [{
        id: 'mem_owner',
        businessId: bizId,
        userId: ownerUid,
        name: 'Fondateur Démo',
        email: 'fondateur_at_demo.test',
        role: 'OWNER',
        status: 'active',
        createdAt: now,
      }];
    }

    if (state >= 4) {
      members = [
        ...members,
        { id: 'mem_1', businessId: bizId, userId: 'u1', name: 'Membre 1', email: 'm1_at_demo.test', role: 'MEMBER', status: 'active', createdAt: now },
        { id: 'mem_2', businessId: bizId, userId: 'u2', name: 'Membre 2', email: 'm2_at_demo.test', role: 'MEMBER', status: 'active', createdAt: now },
      ];
    }

    if (state === 5) {
      pendingRequest = {
        reference: 'REF-DEMO-999',
        amount: 10000,
        delay: '24 h',
      };
    }

    if (state >= 6) {
      effectivePlanId = 'PRO';
      if (businessAccount) businessAccount.verificationStatus = 'verified';
    }

    if (state >= 7) {
      effectivePlanId = 'ENTERPRISE';
      isInvitedMemberView = true;
    }

    return {
      state,
      businessAccount,
      fleets,
      vehicles,
      members,
      effectivePlanId,
      isInvitedMemberView,
      pendingRequest,
    };
  }
};
