import { 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc, 
  collection, 
  getDocs, 
  addDoc, 
  deleteDoc,
  query,
  where
} from 'firebase/firestore';
import { db, auth } from '../config/firebase';
import { 
  BusinessAccount, 
  Fleet, 
  Vehicle, 
  BusinessMember, 
  SectorType, 
  VehicleType, 
  MemberRole,
  SubscriptionPlanId 
} from '../types';
import { getCachedUserPlan } from '../hooks/useUserPlan';
import { PLAN_LIMITS } from '../shared/proLimits';
import { ProSimulationService } from '../utils/proSimulation';
import { assertEmailVerifiedForAction, UNVERIFIED_EMAIL_ACTION_MESSAGE } from '../utils/emailVerificationGuard';

const BUSINESS_ACCOUNT_KEY = 'afrisos_pro_business_account_v1';
const FLEETS_KEY = 'afrisos_pro_fleets_v1';
const VEHICLES_KEY = 'afrisos_pro_vehicles_v1';
const MEMBERS_KEY = 'afrisos_pro_members_v1';

// Helper to resolve effective user ID (authenticated Firebase UID or fallback)
export function getCurrentUserId(): string | null {
  if (ProSimulationService.isActive()) return 'usr_demo_owner';
  return auth?.currentUser?.uid || null;
}

// ==========================================
// LOCAL STORAGE CACHE HELPERS (Offline / Fast render)
// ==========================================

export function getStoredBusinessAccount(): BusinessAccount | null {
  try {
    const raw = localStorage.getItem(BUSINESS_ACCOUNT_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.error('Failed to load local business account', e);
  }
  return null;
}

export function saveBusinessAccountLocally(account: BusinessAccount): void {
  try {
    localStorage.setItem(BUSINESS_ACCOUNT_KEY, JSON.stringify(account));
  } catch (e) {
    console.error('Failed to save local business account', e);
  }
}

export function getStoredFleets(businessId: string): Fleet[] {
  try {
    const raw = localStorage.getItem(FLEETS_KEY);
    if (raw) {
      const all: Fleet[] = JSON.parse(raw);
      return all.filter(f => f.businessId === businessId);
    }
  } catch (e) {
    console.error('Failed to load local fleets', e);
  }
  return [];
}

export function saveFleetsLocally(businessId: string, fleets: Fleet[]): void {
  try {
    const raw = localStorage.getItem(FLEETS_KEY);
    const all: Fleet[] = raw ? JSON.parse(raw) : [];
    const others = all.filter(f => f.businessId !== businessId);
    localStorage.setItem(FLEETS_KEY, JSON.stringify([...others, ...fleets]));
  } catch (e) {
    console.error('Failed to save local fleets', e);
  }
}

export function getStoredVehicles(businessId: string): Vehicle[] {
  try {
    const raw = localStorage.getItem(VEHICLES_KEY);
    if (raw) {
      const all: Vehicle[] = JSON.parse(raw);
      return all.filter(v => v.businessId === businessId);
    }
  } catch (e) {
    console.error('Failed to load local vehicles', e);
  }
  return [];
}

export function saveVehiclesLocally(businessId: string, vehicles: Vehicle[]): void {
  try {
    const raw = localStorage.getItem(VEHICLES_KEY);
    const all: Vehicle[] = raw ? JSON.parse(raw) : [];
    const others = all.filter(v => v.businessId !== businessId);
    localStorage.setItem(VEHICLES_KEY, JSON.stringify([...others, ...vehicles]));
  } catch (e) {
    console.error('Failed to save local vehicles', e);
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
    console.error('Failed to load local members', e);
  }
  return [];
}

export function saveMembersLocally(businessId: string, members: BusinessMember[]): void {
  try {
    const raw = localStorage.getItem(MEMBERS_KEY);
    const all: BusinessMember[] = raw ? JSON.parse(raw) : [];
    const others = all.filter(m => m.businessId !== businessId);
    localStorage.setItem(MEMBERS_KEY, JSON.stringify([...others, ...members]));
  } catch (e) {
    console.error('Failed to save local members', e);
  }
}

// ==========================================
// FIRESTORE ASYNC SERVICES (PERSISTENT PHASE 1)
// ==========================================

export async function fetchBusinessAccountFirestore(): Promise<BusinessAccount | null> {
  const uid = getCurrentUserId();
  const localAcc = getStoredBusinessAccount();

  if (!db || !uid) {
    return localAcc;
  }

  try {
    const q = query(collection(db, 'businesses'), where('ownerUserId', '==', uid));
    const querySnap = await getDocs(q);

    if (!querySnap.empty) {
      const docData = querySnap.docs[0].data() as BusinessAccount;
      const account: BusinessAccount = {
        ...docData,
        id: querySnap.docs[0].id
      };
      saveBusinessAccountLocally(account);
      return account;
    }
  } catch (err) {
    console.warn('[proBusinessService] Firestore fetch failed, falling back to local storage:', err);
  }

  return localAcc;
}

export async function createBusinessAccountFirestore(
  companyName: string,
  sector: SectorType,
  contactEmail: string,
  rccm?: string,
  isSandbox?: boolean
): Promise<BusinessAccount> {
  if (ProSimulationService.isActive()) {
    return ProSimulationService.getMockData(ProSimulationService.getSimulationState()!).businessAccount!;
  }
  if (!assertEmailVerifiedForAction()) {
    throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
  }
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Authentication required");

  const response = await fetch('/api/pro/business/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ name: companyName, sector, rccm, contactEmail })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    if (response.status === 409) {
      throw new Error("ALREADY_HAS_BUSINESS");
    }
    throw new Error(errData.error || "Failed to create business");
  }

  const { businessId } = await response.json();
  
  // Create a minimal local version until we re-fetch everything
  const now = new Date().toISOString();
  const newAccount: BusinessAccount = {
    id: businessId,
    companyName: companyName.trim(),
    sector,
    rccm: rccm?.trim() || undefined,
    fleetSize: 1,
    contactEmail: contactEmail.trim(),
    ownerUserId: auth.currentUser!.uid,
    status: 'active',
    verificationStatus: 'none',
    isSandbox: Boolean(isSandbox),
    createdAt: now,
    updatedAt: now,
  };

  saveBusinessAccountLocally(newAccount);
  return newAccount;
}

export async function deleteBusinessFirestore(businessId: string, confirmName: string): Promise<void> {
  if (ProSimulationService.isActive()) return;
  if (!assertEmailVerifiedForAction()) {
    throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
  }
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Authentication required");

  const response = await fetch('/api/pro/business/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ businessId, confirmName })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.error || "Failed to delete business");
  }

  // Clear local storage
  localStorage.removeItem(BUSINESS_ACCOUNT_KEY);
  localStorage.removeItem(FLEETS_KEY);
  localStorage.removeItem(VEHICLES_KEY);
  localStorage.removeItem(MEMBERS_KEY);
}

export async function requestVerificationFirestore(businessId: string, rccmNumber?: string): Promise<BusinessAccount | null> {
  if (!assertEmailVerifiedForAction()) {
    throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
  }
  const localAcc = getStoredBusinessAccount();
  if (!localAcc || localAcc.id !== businessId) return null;

  const now = new Date().toISOString();
  const updated: BusinessAccount = {
    ...localAcc,
    verificationStatus: 'pending',
    rccm: rccmNumber?.trim() || localAcc.rccm,
    updatedAt: now,
  };

  saveBusinessAccountLocally(updated);

  if (db && getCurrentUserId()) {
    try {
      await updateDoc(doc(db, 'businesses', businessId), {
        rccm: updated.rccm || '',
        updatedAt: now,
      });
    } catch (err) {
      console.warn('[proBusinessService] Failed to update verification status in Firestore:', err);
    }
  }

  return updated;
}

export async function getAllBusinessesFirestore(): Promise<BusinessAccount[]> {
  if (!db) return [];
  try {
    const colRef = collection(db, 'businesses');
    const snap = await getDocs(colRef);
    const list: BusinessAccount[] = [];
    snap.forEach((d) => {
      const data = d.data() as any;
      list.push({ id: d.id, ...data });
    });
    return list;
  } catch (err) {
    console.warn('[proBusinessService] Failed to list businesses from Firestore:', err);
    return [];
  }
}

export async function setBusinessVerificationStatus(
  businessId: string, 
  status: 'none' | 'pending' | 'verified' | 'rejected'
): Promise<void> {
  const now = new Date().toISOString();
  if (db) {
    try {
      await updateDoc(doc(db, 'businesses', businessId), {
        verificationStatus: status,
        updatedAt: now,
      });
    } catch (err) {
      console.warn('[proBusinessService] Failed to update business verification status:', err);
    }
  }
}

// ==========================================
// FLEETS MANAGEMENT

// ==========================================

export async function fetchFleetsFirestore(businessId: string): Promise<Fleet[]> {
  const localFleets = getStoredFleets(businessId);
  if (!db || !getCurrentUserId()) return localFleets;

  try {
    const snap = await getDocs(collection(db, 'businesses', businessId, 'fleets'));
    if (!snap.empty) {
      const fetched = snap.docs.map(d => ({ ...d.data(), id: d.id } as Fleet));
      saveFleetsLocally(businessId, fetched);
      return fetched;
    }
  } catch (err) {
    console.warn('[proBusinessService] Error fetching fleets from Firestore:', err);
  }
  return localFleets;
}

// ==========================================
// VEHICLES MANAGEMENT
// ==========================================

export async function fetchVehiclesFirestore(businessId: string): Promise<Vehicle[]> {
  const localVehicles = getStoredVehicles(businessId);
  if (!db || !getCurrentUserId()) return localVehicles;

  try {
    const snap = await getDocs(collection(db, 'businesses', businessId, 'vehicles'));
    if (!snap.empty) {
      const fetched = snap.docs.map(d => ({ ...d.data(), id: d.id } as Vehicle));
      saveVehiclesLocally(businessId, fetched);
      return fetched;
    }
  } catch (err) {
    console.warn('[proBusinessService] Error fetching vehicles from Firestore:', err);
  }
  return localVehicles;
}

export async function addVehicleFirestore(
  businessId: string,
  fleetId: string,
  name: string,
  type: VehicleType,
  registration?: string
): Promise<{ success: boolean; vehicle?: Vehicle; errorMsg?: string }> {
  if (ProSimulationService.isActive()) return { success: true };
  if (!assertEmailVerifiedForAction()) {
    return { success: false, errorMsg: UNVERIFIED_EMAIL_ACTION_MESSAGE };
  }

  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Authentication required");

  try {
    const response = await fetch('/api/pro/vehicle/add', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ businessId, fleetId, name, type, registration })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      return { success: false, errorMsg: errData.error || "Failed to add vehicle" };
    }

    const { vehicle } = await response.json();
    
    // Sync local storage
    const existing = await fetchVehiclesFirestore(businessId);
    saveVehiclesLocally(businessId, [...existing, vehicle]);

    return { success: true, vehicle };
  } catch (err: any) {
    return { success: false, errorMsg: err.message || "Network error" };
  }
}

export async function toggleVehicleStatusFirestore(
  businessId: string,
  vehicleId: string,
  currentStatus: 'ACTIF' | 'INACTIF'
): Promise<void> {
  if (ProSimulationService.isActive()) return;
  if (!assertEmailVerifiedForAction()) return;
  const newStatus: 'ACTIF' | 'INACTIF' = currentStatus === 'ACTIF' ? 'INACTIF' : 'ACTIF';
  const now = new Date().toISOString();

  const localVehicles = getStoredVehicles(businessId);
  const updated: Vehicle[] = localVehicles.map(v => v.id === vehicleId ? { ...v, status: newStatus, updatedAt: now } : v);
  saveVehiclesLocally(businessId, updated);

  if (db && getCurrentUserId()) {
    try {
      await updateDoc(doc(db, 'businesses', businessId, 'vehicles', vehicleId), {
        status: newStatus,
        updatedAt: now,
      });
    } catch (err) {
      console.warn('[proBusinessService] Error toggling vehicle status in Firestore:', err);
    }
  }
}

export async function deleteVehicleFirestore(businessId: string, vehicleId: string): Promise<void> {
  if (ProSimulationService.isActive()) return;
  if (!assertEmailVerifiedForAction()) return;
  const localVehicles = getStoredVehicles(businessId);
  const updated = localVehicles.filter(v => v.id !== vehicleId);
  saveVehiclesLocally(businessId, updated);

  if (db && getCurrentUserId()) {
    try {
      await deleteDoc(doc(db, 'businesses', businessId, 'vehicles', vehicleId));
    } catch (err) {
      console.warn('[proBusinessService] Error deleting vehicle in Firestore:', err);
    }
  }
}

// ==========================================
// MEMBERS MANAGEMENT & LIMITS
// ==========================================

export function getMaxMembersLimit(planId: SubscriptionPlanId): number {
  return PLAN_LIMITS[planId]?.maxMembers || 0;
}

export function getMaxFleetsLimit(planId: SubscriptionPlanId): number {
  return PLAN_LIMITS[planId]?.maxFleets || 1;
}

export function getMaxVehiclesLimit(planId: SubscriptionPlanId): number {
  return PLAN_LIMITS[planId]?.maxVehicles || 3;
}

export async function fetchMembersFirestore(businessId: string): Promise<BusinessMember[]> {
  const localMembers = getStoredMembers(businessId);
  if (!db || !getCurrentUserId()) return localMembers;

  try {
    const snap = await getDocs(collection(db, 'businesses', businessId, 'members'));
    if (!snap.empty) {
      const fetched = snap.docs.map(d => ({ ...d.data(), id: d.id } as BusinessMember));
      saveMembersLocally(businessId, fetched);
      return fetched;
    }
  } catch (err) {
    console.warn('[proBusinessService] Error fetching members from Firestore:', err);
  }
  return localMembers;
}

export async function addBusinessMemberFirestore(
  businessId: string,
  name: string,
  emailOrPhone: string,
  role: MemberRole
): Promise<{ success: boolean; member?: BusinessMember; limitReached?: boolean; errorMsg?: string }> {
  if (ProSimulationService.isActive()) return { success: true };
  if (!assertEmailVerifiedForAction()) {
    return { success: false, errorMsg: UNVERIFIED_EMAIL_ACTION_MESSAGE };
  }

  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Authentication required");

  try {
    const response = await fetch('/api/pro/member/add', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ businessId, name, email: emailOrPhone, role })
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      const isLimit = response.status === 403 && errData.error?.includes('Limite atteinte');
      return { 
        success: false, 
        limitReached: isLimit,
        errorMsg: errData.error || "Failed to add member" 
      };
    }

    const { member } = await response.json();

    // Sync local storage
    const currentMembers = await fetchMembersFirestore(businessId);
    saveMembersLocally(businessId, [...currentMembers, member]);

    return { success: true, member };
  } catch (err: any) {
    return { success: false, errorMsg: err.message || "Network error" };
  }
}

export async function deleteBusinessMemberFirestore(businessId: string, memberId: string): Promise<void> {
  if (ProSimulationService.isActive()) return;
  if (!assertEmailVerifiedForAction()) return;
  const localMembers = getStoredMembers(businessId);
  const updated = localMembers.filter(m => m.id !== memberId);
  saveMembersLocally(businessId, updated);

  if (db && getCurrentUserId()) {
    try {
      await deleteDoc(doc(db, 'businesses', businessId, 'members', memberId));
    } catch (err) {
      console.warn('[proBusinessService] Error deleting member in Firestore:', err);
    }
  }
}

export async function updateBusinessFirestore(
  businessId: string, 
  updates: Partial<BusinessAccount>
): Promise<void> {
  if (ProSimulationService.isActive()) return;
  if (!assertEmailVerifiedForAction()) return;
  const localAcc = getStoredBusinessAccount();
  if (localAcc && localAcc.id === businessId) {
    const updated = { ...localAcc, ...updates, updatedAt: new Date().toISOString() };
    saveBusinessAccountLocally(updated);
  }

  if (db && getCurrentUserId()) {
    try {
      await updateDoc(doc(db, 'businesses', businessId), {
        ...updates,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('[proBusinessService] Failed to update business in Firestore:', err);
    }
  }
}

export async function changeMemberRoleFirestore(
  businessId: string, 
  memberId: string, 
  newRole: MemberRole
): Promise<void> {
  if (ProSimulationService.isActive()) return;
  if (!assertEmailVerifiedForAction()) return;
  const localMembers = getStoredMembers(businessId);
  const updated = localMembers.map(m => m.id === memberId ? { ...m, role: newRole } : m);
  saveMembersLocally(businessId, updated);

  if (db && getCurrentUserId()) {
    try {
      await updateDoc(doc(db, 'businesses', businessId, 'members', memberId), {
        role: newRole,
      });
    } catch (err) {
      console.warn('[proBusinessService] Failed to update member role in Firestore:', err);
    }
  }
}

export async function leaveBusinessFirestore(businessId: string): Promise<void> {
  if (ProSimulationService.isActive()) return;
  const uid = getCurrentUserId();
  if (!uid) return;

  if (db) {
    try {
      const q = query(collection(db, 'businesses', businessId, 'members'), where('userId', '==', uid));
      const snap = await getDocs(q);
      if (!snap.empty) {
        await deleteDoc(snap.docs[0].ref);
      }
    } catch (err) {
      console.warn('[proBusinessService] Failed to leave business in Firestore:', err);
    }
  }

  localStorage.removeItem(BUSINESS_ACCOUNT_KEY);
  localStorage.removeItem(FLEETS_KEY);
  localStorage.removeItem(VEHICLES_KEY);
  localStorage.removeItem(MEMBERS_KEY);
}

export function exportProDataToCSV(
  companyName: string,
  members: BusinessMember[],
  vehicles: Vehicle[],
  fleets: Fleet[]
): void {
  const sanitize = (text: string = '') => `"${text.replace(/"/g, '""')}"`;
  
  let csv = '=== ENTREPRISE ===\n';
  csv += `Nom,${sanitize(companyName)}\n\n`;

  csv += '=== MEMBRES ===\n';
  csv += 'ID,Nom,Email,Role,Status\n';
  members.forEach(m => {
    csv += `${sanitize(m.id)},${sanitize(m.name)},${sanitize(m.email)},${sanitize(m.role)},${sanitize(m.status)}\n`;
  });
  csv += '\n';

  csv += '=== VEHICULES ===\n';
  csv += 'ID,Nom,Type,Immatriculation,Status\n';
  vehicles.forEach(v => {
    csv += `${sanitize(v.id)},${sanitize(v.name)},${sanitize(v.type)},${sanitize(v.registration || '')},${sanitize(v.status)}\n`;
  });
  csv += '\n';

  csv += '=== FLOTTES ===\n';
  csv += 'ID,Nom,Vehicules\n';
  fleets.forEach(f => {
    csv += `${sanitize(f.id)},${sanitize(f.name)},${f.vehiclesCount ?? 0}\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `afrisos_pro_${companyName.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now()}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

