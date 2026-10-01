import { BusinessAccount, Fleet, Vehicle, BusinessMember, SectorType, VehicleType, MemberRole } from '../types';
import { getCachedUserPlan } from '../hooks/useUserPlan';

const BUSINESS_ACCOUNT_KEY = 'afrisos_pro_business_account_v1';
const FLEETS_KEY = 'afrisos_pro_fleets_v1';
const VEHICLES_KEY = 'afrisos_pro_vehicles_v1';
const MEMBERS_KEY = 'afrisos_pro_members_v1';

export function getStoredBusinessAccount(): BusinessAccount | null {
  try {
    const raw = localStorage.getItem(BUSINESS_ACCOUNT_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to load business account', e);
  }
  return null;
}

export function saveBusinessAccount(account: BusinessAccount): void {
  try {
    localStorage.setItem(BUSINESS_ACCOUNT_KEY, JSON.stringify(account));
  } catch (e) {
    console.error('Failed to save business account', e);
  }
}

export function createBusinessAccount(
  companyName: string,
  sector: SectorType,
  contactEmail: string,
  ownerUserId: string,
  rccm?: string
): BusinessAccount {
  const plan = getCachedUserPlan();
  const isProOrEnterprise = plan.planId === 'PRO' || plan.planId === 'ENTERPRISE';

  const newAccount: BusinessAccount = {
    id: `biz_${Date.now()}`,
    companyName,
    sector,
    rccm: rccm || 'RCCM-CI-2026-B-12345',
    fleetSize: 1,
    contactEmail,
    ownerUserId,
    status: isProOrEnterprise ? 'active' : 'pending_subscription',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  saveBusinessAccount(newAccount);

  // Also create default fleet & owner member if none exist
  const fleets = getStoredFleets(newAccount.id);
  if (fleets.length === 0) {
    createFleet(newAccount.id, 'Flotte Principale Abidjan', ownerUserId);
  }

  const members = getStoredMembers(newAccount.id);
  if (members.length === 0) {
    addBusinessMember(newAccount.id, {
      id: `mem_${Date.now()}`,
      businessId: newAccount.id,
      userId: ownerUserId,
      name: 'Propriétaire / Gérant',
      email: contactEmail,
      role: 'OWNER',
      status: 'active',
      createdAt: new Date().toISOString(),
    });
  }

  return newAccount;
}

export function getStoredFleets(businessId: string): Fleet[] {
  try {
    const raw = localStorage.getItem(FLEETS_KEY);
    if (raw) {
      const all: Fleet[] = JSON.parse(raw);
      return all.filter(f => f.businessId === businessId);
    }
  } catch (e) {
    console.error('Failed to load fleets', e);
  }
  // Default fallback fleet
  return [{
    id: 'fleet_default',
    businessId,
    name: 'Flotte Principale Abidjan',
    vehiclesCount: 0,
    driversCount: 1,
    adminUserId: 'current_user',
    activeZone: 'Abidjan & Grand Abidjan'
  }];
}

export function createFleet(businessId: string, name: string, adminUserId: string): Fleet {
  const fleet: Fleet = {
    id: `fl_${Date.now()}`,
    businessId,
    name,
    vehiclesCount: 0,
    driversCount: 1,
    adminUserId,
    activeZone: 'Zone Métropolitaine'
  };
  try {
    const raw = localStorage.getItem(FLEETS_KEY);
    const all: Fleet[] = raw ? JSON.parse(raw) : [];
    all.push(fleet);
    localStorage.setItem(FLEETS_KEY, JSON.stringify(all));
  } catch (e) {
    console.error('Failed to save fleet', e);
  }
  return fleet;
}

export function getStoredVehicles(businessId: string): Vehicle[] {
  try {
    const raw = localStorage.getItem(VEHICLES_KEY);
    if (raw) {
      const all: Vehicle[] = JSON.parse(raw);
      return all.filter(v => v.businessId === businessId);
    }
  } catch (e) {
    console.error('Failed to load vehicles', e);
  }
  // Default initial demo vehicles for Pro
  return [
    {
      id: 'veh_1',
      fleetId: 'fleet_default',
      businessId,
      name: 'Taxi Pro 01',
      type: 'Taxi',
      registration: 'CI-4589-AB',
      status: 'ACTIF',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'veh_2',
      fleetId: 'fleet_default',
      businessId,
      name: 'VTC VIP 02',
      type: 'VTC',
      registration: 'CI-9921-ZZ',
      status: 'ACTIF',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
  ];
}

export function addVehicle(vehicle: Omit<Vehicle, 'id' | 'createdAt' | 'updatedAt'>): Vehicle {
  const newVeh: Vehicle = {
    ...vehicle,
    id: `veh_${Date.now()}`,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  try {
    const raw = localStorage.getItem(VEHICLES_KEY);
    const all: Vehicle[] = raw ? JSON.parse(raw) : [];
    all.push(newVeh);
    localStorage.setItem(VEHICLES_KEY, JSON.stringify(all));
  } catch (e) {
    console.error('Failed to add vehicle', e);
  }
  return newVeh;
}

export function updateVehicleStatus(vehicleId: string, status: 'ACTIF' | 'INACTIF'): void {
  try {
    const raw = localStorage.getItem(VEHICLES_KEY);
    if (raw) {
      const all: Vehicle[] = JSON.parse(raw);
      const updated = all.map(v => v.id === vehicleId ? { ...v, status, updatedAt: new Date().toISOString() } : v);
      localStorage.setItem(VEHICLES_KEY, JSON.stringify(updated));
    }
  } catch (e) {
    console.error('Failed to update vehicle', e);
  }
}

export function deleteVehicle(vehicleId: string): void {
  try {
    const raw = localStorage.getItem(VEHICLES_KEY);
    if (raw) {
      const all: Vehicle[] = JSON.parse(raw);
      const filtered = all.filter(v => v.id !== vehicleId);
      localStorage.setItem(VEHICLES_KEY, JSON.stringify(filtered));
    }
  } catch (e) {
    console.error('Failed to delete vehicle', e);
  }
}

export function getStoredMembers(businessId: string): BusinessMember[] {
  try {
    const raw = localStorage.getItem(MEMBERS_KEY);
    if (raw) {
      const all: BusinessMember[] = JSON.parse(raw);
      return all.filter(m => m.businessId === businessId);
    }
  } catch (e) {
    console.error('Failed to load members', e);
  }
  return [
    {
      id: 'mem_1',
      businessId,
      userId: 'current_user',
      name: 'Propriétaire / Gérant',
      email: 'admin@afrisos.pro',
      role: 'OWNER',
      status: 'active',
      createdAt: new Date().toISOString(),
    }
  ];
}

export function addBusinessMember(businessId: string, member: BusinessMember): BusinessMember {
  try {
    const raw = localStorage.getItem(MEMBERS_KEY);
    const all: BusinessMember[] = raw ? JSON.parse(raw) : [];
    all.push(member);
    localStorage.setItem(MEMBERS_KEY, JSON.stringify(all));
  } catch (e) {
    console.error('Failed to add member', e);
  }
  return member;
}
