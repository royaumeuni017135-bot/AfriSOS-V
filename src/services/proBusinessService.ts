import { 
  collection, 
  getDocs, 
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
  SubscriptionPlanId,
  FleetLivePosition,
  FleetAlert
} from '../types';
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

async function getBearerToken(): Promise<string> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Authentification requise.');
  return token;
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
// WORKSPACE COMPLET (SERVEUR + REPLI FIRESTORE LECTURE SEULE)
// ==========================================

export interface ProWorkspaceData {
  business: BusinessAccount | null;
  myRole: MemberRole | null;
  fleets: Fleet[];
  vehicles: Vehicle[];
  members: BusinessMember[];
  alerts: FleetAlert[];
  livePositions: FleetLivePosition[];
}

export async function fetchProWorkspaceFirestore(businessId?: string): Promise<ProWorkspaceData> {
  if (ProSimulationService.isActive()) {
    const sim = ProSimulationService.getData();
    return {
      business: sim?.businessAccount || null,
      myRole: sim?.isInvitedMemberView ? 'MEMBER' : 'OWNER',
      fleets: sim?.fleets || [],
      vehicles: sim?.vehicles || [],
      members: sim?.members || [],
      alerts: [],
      livePositions: []
    };
  }

  try {
    const token = await auth.currentUser?.getIdToken();
    if (token) {
      const qs = businessId ? `?businessId=${encodeURIComponent(businessId)}` : '';
      const response = await fetch(`/api/pro/workspace${qs}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (response.ok) {
        const data = await response.json();
        if (data?.success) {
          if (data.business) {
            saveBusinessAccountLocally(data.business);
            saveFleetsLocally(data.business.id, data.fleets || []);
            saveVehiclesLocally(data.business.id, data.vehicles || []);
            saveMembersLocally(data.business.id, data.members || []);
          }
          return {
            business: data.business || null,
            myRole: data.myRole || null,
            fleets: data.fleets || [],
            vehicles: data.vehicles || [],
            members: data.members || [],
            alerts: data.alerts || [],
            livePositions: data.livePositions || []
          };
        }
      }
    }
  } catch (err) {
    console.warn('[proBusinessService] Workspace API fetch failed, falling back to Firestore read:', err);
  }

  const business = await fetchBusinessAccountFirestore();
  if (!business) {
    return { business: null, myRole: null, fleets: [], vehicles: [], members: [], alerts: [], livePositions: [] };
  }
  const [fleets, vehicles, members] = await Promise.all([
    fetchFleetsFirestore(business.id),
    fetchVehiclesFirestore(business.id),
    fetchMembersFirestore(business.id)
  ]);
  const uid = getCurrentUserId();
  const me = members.find(m => m.userId === uid || m.id === uid);
  const myRole: MemberRole = business.ownerUserId === uid ? 'OWNER' : (me?.role || 'MEMBER');
  return { business, myRole, fleets, vehicles, members, alerts: [], livePositions: [] };
}

export async function fetchBusinessAccountFirestore(): Promise<BusinessAccount | null> {
  const uid = getCurrentUserId();
  const localAcc = getStoredBusinessAccount();

  if (!db || !uid) {
    return localAcc;
  }

  try {
    const qOwner = query(collection(db, 'businesses'), where('ownerUserId', '==', uid));
    const ownerSnap = await getDocs(qOwner);

    if (!ownerSnap.empty) {
      const docData = ownerSnap.docs[0].data() as BusinessAccount;
      const account: BusinessAccount = {
        ...docData,
        id: ownerSnap.docs[0].id
      };
      saveBusinessAccountLocally(account);
      return account;
    }

    const qMember = query(collection(db, 'businesses'), where('memberUids', 'array-contains', uid));
    const memberSnap = await getDocs(qMember);
    if (!memberSnap.empty) {
      const docData = memberSnap.docs[0].data() as BusinessAccount;
      const account: BusinessAccount = {
        ...docData,
        id: memberSnap.docs[0].id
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
  isSandbox?: boolean,
  sectorLabel?: string,
  accountType: 'CHAUFFEUR' | 'ENTREPRISE' = 'ENTREPRISE',
  extraSectors: SectorType[] = []
): Promise<BusinessAccount> {
  const hasAutre = sector === 'Autre' || extraSectors.includes('Autre' as SectorType);
  const cleanLabel = hasAutre ? (sectorLabel || '').trim() || undefined : undefined;
  if (ProSimulationService.isActive()) {
    return ProSimulationService.getMockData(ProSimulationService.getSimulationState()!).businessAccount!;
  }
  if (!assertEmailVerifiedForAction()) {
    throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
  }
  const token = await getBearerToken();

  const response = await fetch('/api/pro/business/create', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ name: companyName, accountType, sector, extraSectors, sectorLabel: cleanLabel, rccm, contactEmail })
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    if (response.status === 409) {
      throw new Error('ALREADY_HAS_BUSINESS');
    }
    throw new Error(errData.error || 'Failed to create business');
  }

  const { businessId } = await response.json();

  const now = new Date().toISOString();
  const newAccount: BusinessAccount = {
    id: businessId,
    companyName: companyName.trim(),
    accountType,
    sector,
    sectorLabel: cleanLabel,
    sectorLabelStatus: cleanLabel ? 'pending' : undefined,
    extraSectors,
    rccm: rccm?.trim() || undefined,
    fleetSize: 1,
    contactEmail: contactEmail.trim(),
    ownerUserId: auth.currentUser!.uid,
    status: 'active',
    verificationStatus: 'none',
    isSandbox: Boolean(isSandbox),
    memberUids: [auth.currentUser!.uid],
    managerUids: [auth.currentUser!.uid],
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
  const token = await getBearerToken();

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
    throw new Error(errData.error || 'Failed to delete business');
  }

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
  if (rccmNumber?.trim()) {
    await updateBusinessFirestore(businessId, { rccm: rccmNumber.trim() });
  }
  if (!localAcc || localAcc.id !== businessId) return null;
  const now = new Date().toISOString();
  const updated: BusinessAccount = {
    ...localAcc,
    verificationStatus: 'pending',
    rccm: rccmNumber?.trim() || localAcc.rccm,
    updatedAt: now,
  };
  saveBusinessAccountLocally(updated);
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
  try {
    const token = await auth.currentUser?.getIdToken();
    if (!token) return;
    await fetch('/api/pro/admin/verification-status', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ businessId, status })
    });
  } catch (err) {
    console.warn('[proBusinessService] Failed to update business verification status:', err);
  }
}

/** Fondateur : accepter ou refuser le nom de secteur « Autre » écrit par une entreprise. */
export async function setBusinessSectorLabelStatus(businessId: string, decision: 'approved' | 'rejected'): Promise<void> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Connexion requise.');
  const res = await fetch('/api/pro/admin/verification-status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({ businessId, sectorLabelStatus: decision })
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Échec de la décision.');
  }
}

export interface ProQuoteRequest {
  id: string; businessId: string; businessName: string; requesterEmail?: string;
  vehicles: number; people: number; need: string; contact: string; status: 'new' | 'done'; createdAt: string;
}

/** Entreprise : envoie une demande d'offre sur mesure à AfriSOS. */
export async function sendQuoteRequest(input: { businessId: string; vehicles?: number; people?: number; need: string; contact: string }): Promise<void> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Connexion requise.');
  const res = await fetch('/api/pro/quote-request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify(input)
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || "Échec de l'envoi.");
  }
}

/** Fondateur : liste des demandes de devis. */
export async function fetchQuoteRequests(): Promise<ProQuoteRequest[]> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Connexion requise.');
  const res = await fetch('/api/pro/admin/quote-requests', { headers: { 'Authorization': `Bearer ${token}` } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Échec du chargement.');
  return Array.isArray(data.requests) ? data.requests : [];
}

/** Fondateur : marque une demande traitée ou nouvelle. */
export async function setQuoteRequestStatus(id: string, status: 'new' | 'done'): Promise<void> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Connexion requise.');
  const res = await fetch('/api/pro/admin/quote-status', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({ id, status })
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Échec de la mise à jour.');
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

  try {
    const token = await getBearerToken();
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
      return { success: false, errorMsg: errData.error || 'Impossible d\'ajouter le véhicule.' };
    }

    const { vehicle } = await response.json();
    const existing = getStoredVehicles(businessId);
    saveVehiclesLocally(businessId, [...existing.filter(v => v.id !== vehicle.id), vehicle]);

    return { success: true, vehicle };
  } catch (err: any) {
    return { success: false, errorMsg: err.message || 'Erreur réseau' };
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
  const token = await getBearerToken();

  const res = await fetch('/api/pro/vehicle/status', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ businessId, vehicleId, status: newStatus })
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Impossible de modifier le statut du véhicule.');
  }

  const now = new Date().toISOString();
  const localVehicles = getStoredVehicles(businessId);
  saveVehiclesLocally(
    businessId,
    localVehicles.map(v => (v.id === vehicleId ? { ...v, status: newStatus, updatedAt: now } : v))
  );
}

export async function assignVehicleDriverFirestore(
  businessId: string,
  vehicleId: string,
  driverMemberId: string | null
): Promise<{ success: boolean; assignedDriverId?: string | null; assignedDriverName?: string | null; errorMsg?: string }> {
  if (ProSimulationService.isActive()) return { success: true, assignedDriverId: driverMemberId };
  if (!assertEmailVerifiedForAction()) {
    return { success: false, errorMsg: UNVERIFIED_EMAIL_ACTION_MESSAGE };
  }

  try {
    const token = await getBearerToken();
    const res = await fetch('/api/pro/vehicle/assign', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ businessId, vehicleId, driverMemberId })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { success: false, errorMsg: data.error || 'Impossible d\'attribuer le véhicule.' };
    }
    return {
      success: true,
      assignedDriverId: data.assignedDriverId,
      assignedDriverName: data.assignedDriverName
    };
  } catch (err: any) {
    return { success: false, errorMsg: err.message || 'Erreur réseau' };
  }
}

export async function deleteVehicleFirestore(businessId: string, vehicleId: string): Promise<void> {
  if (ProSimulationService.isActive()) return;
  if (!assertEmailVerifiedForAction()) return;
  const token = await getBearerToken();

  const res = await fetch('/api/pro/vehicle/delete', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ businessId, vehicleId })
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Impossible de supprimer le véhicule.');
  }

  const localVehicles = getStoredVehicles(businessId);
  saveVehiclesLocally(businessId, localVehicles.filter(v => v.id !== vehicleId));
}

// ==========================================
// MEMBERS MANAGEMENT & LIMITS
// ==========================================

export function getMaxMembersLimit(planId: SubscriptionPlanId): number {
  return PLAN_LIMITS[planId]?.maxMembers || PLAN_LIMITS.FREE.maxMembers;
}

export function getMaxFleetsLimit(planId: SubscriptionPlanId): number {
  return PLAN_LIMITS[planId]?.maxFleets || PLAN_LIMITS.FREE.maxFleets;
}

export function getMaxVehiclesLimit(planId: SubscriptionPlanId): number {
  return PLAN_LIMITS[planId]?.maxVehicles || PLAN_LIMITS.FREE.maxVehicles;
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

  try {
    const token = await getBearerToken();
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
      const isLimit = response.status === 403 && errData.error?.includes('Limite');
      return {
        success: false,
        limitReached: isLimit,
        errorMsg: errData.error || 'Impossible d\'ajouter le membre.'
      };
    }

    const { member } = await response.json();
    const currentMembers = getStoredMembers(businessId);
    saveMembersLocally(businessId, [...currentMembers.filter(m => m.id !== member.id), member]);

    return { success: true, member };
  } catch (err: any) {
    return { success: false, errorMsg: err.message || 'Erreur réseau' };
  }
}

export async function joinBusinessTeamFirestore(
  inviteCode: string,
  name?: string,
  businessId?: string
): Promise<{ success: boolean; businessId?: string; role?: MemberRole; errorMsg?: string }> {
  if (!assertEmailVerifiedForAction()) {
    return { success: false, errorMsg: UNVERIFIED_EMAIL_ACTION_MESSAGE };
  }
  try {
    const token = await getBearerToken();
    const res = await fetch('/api/pro/member/join', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ inviteCode, name, businessId })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { success: false, errorMsg: data.error || 'Impossible de rejoindre cette équipe.' };
    }
    return { success: true, businessId: data.businessId, role: data.role };
  } catch (err: any) {
    return { success: false, errorMsg: err.message || 'Erreur réseau' };
  }
}

export async function deleteBusinessMemberFirestore(businessId: string, memberId: string): Promise<void> {
  if (ProSimulationService.isActive()) return;
  if (!assertEmailVerifiedForAction()) return;
  const token = await getBearerToken();

  const res = await fetch('/api/pro/member/remove', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ businessId, memberId })
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Impossible de retirer ce membre.');
  }

  const localMembers = getStoredMembers(businessId);
  saveMembersLocally(businessId, localMembers.filter(m => m.id !== memberId));
}

export async function updateBusinessFirestore(
  businessId: string,
  updates: Partial<BusinessAccount>
): Promise<void> {
  if (ProSimulationService.isActive()) return;
  if (!assertEmailVerifiedForAction()) return;
  const token = await getBearerToken();

  const res = await fetch('/api/pro/business/update', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({
      businessId,
      companyName: updates.companyName,
      sector: updates.sector,
      extraSectors: updates.extraSectors,
      sectorLabel: (updates.sector === 'Autre' || (updates.extraSectors || []).includes('Autre' as SectorType)) ? updates.sectorLabel : undefined,
      description: updates.description,
      rccm: updates.rccm
    })
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Erreur lors de la mise à jour des informations.');
  }

  const localAcc = getStoredBusinessAccount();
  if (localAcc && localAcc.id === businessId) {
    const merged: BusinessAccount = { ...localAcc, ...updates, updatedAt: new Date().toISOString() };
    if (updates.sector !== undefined || updates.extraSectors !== undefined) {
      const hasAutre = merged.sector === 'Autre' || (merged.extraSectors || []).includes('Autre' as SectorType);
      const label = hasAutre ? (merged.sectorLabel || '').trim() || undefined : undefined;
      merged.sectorLabel = label;
      // Même règle que le serveur : un nouveau nom passe « à valider », sans nom il n'y a plus de statut.
      merged.sectorLabelStatus = !label ? undefined : (label !== localAcc.sectorLabel || !localAcc.sectorLabelStatus ? 'pending' : localAcc.sectorLabelStatus);
    }
    saveBusinessAccountLocally(merged);
  }
}

export async function changeMemberRoleFirestore(
  businessId: string,
  memberId: string,
  newRole: MemberRole
): Promise<void> {
  if (ProSimulationService.isActive()) return;
  if (!assertEmailVerifiedForAction()) return;
  const token = await getBearerToken();

  const res = await fetch('/api/pro/member/role', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ businessId, memberId, role: newRole })
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Erreur lors du changement de rôle.');
  }

  const localMembers = getStoredMembers(businessId);
  saveMembersLocally(
    businessId,
    localMembers.map(m => (m.id === memberId ? { ...m, role: newRole } : m))
  );
}

export async function leaveBusinessFirestore(businessId: string): Promise<void> {
  if (ProSimulationService.isActive()) return;
  if (!assertEmailVerifiedForAction()) return;
  const token = await getBearerToken();

  const res = await fetch('/api/pro/member/leave', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify({ businessId })
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData.error || 'Impossible de quitter l\'équipe.');
  }

  localStorage.removeItem(BUSINESS_ACCOUNT_KEY);
  localStorage.removeItem(FLEETS_KEY);
  localStorage.removeItem(VEHICLES_KEY);
  localStorage.removeItem(MEMBERS_KEY);
}

// ==========================================
// EN SERVICE / HORS SERVICE & ALERTES FLOTTE
// ==========================================

export async function toggleMemberDutyStatusFirestore(
  businessId: string,
  onDuty: boolean,
  location?: { lat: number; lng: number; accuracy?: number; addressName?: string }
): Promise<{ success: boolean; onDuty?: boolean; livePosition?: FleetLivePosition | null; needsConsent?: boolean; errorMsg?: string }> {
  if (ProSimulationService.isActive()) {
    return { success: true, onDuty, livePosition: null };
  }
  if (!assertEmailVerifiedForAction()) {
    return { success: false, errorMsg: UNVERIFIED_EMAIL_ACTION_MESSAGE };
  }

  try {
    const token = await getBearerToken();
    const res = await fetch('/api/pro/duty/toggle', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        businessId,
        onDuty,
        location: onDuty ? location : undefined
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { success: false, errorMsg: data.error || 'Impossible de modifier votre statut de service.' };
    }
    return {
      success: true,
      onDuty: data.onDuty,
      livePosition: data.livePosition || null,
      needsConsent: data.needsConsent === true
    };
  } catch (err: any) {
    return { success: false, errorMsg: err.message || 'Erreur réseau' };
  }
}

export async function setGpsConsentFirestore(
  businessId: string,
  accept: boolean
): Promise<{ success: boolean; errorMsg?: string }> {
  if (ProSimulationService.isActive()) return { success: true };
  try {
    const token = await getBearerToken();
    const res = await fetch('/api/pro/consent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ businessId, accept })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { success: false, errorMsg: data.error || "Impossible d'enregistrer votre choix." };
    }
    return { success: true };
  } catch (err: any) {
    return { success: false, errorMsg: err.message || 'Erreur réseau' };
  }
}

export async function getLivePositionsFirestore(businessId: string): Promise<FleetLivePosition[]> {
  if (ProSimulationService.isActive()) return [];
  try {
    const token = await getBearerToken();
    const res = await fetch(`/api/pro/live-positions?businessId=${encodeURIComponent(businessId)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.success && Array.isArray(data.positions)) {
      return data.positions;
    }
  } catch (err) {
    console.warn('[proBusinessService] Failed to fetch livePositions:', err);
  }
  return [];
}

export async function triggerFleetAlertFirestore(
  businessId: string,
  payload: {
    type: 'SOS' | 'ACCIDENT' | 'PANNE' | 'DANGER';
    message?: string;
    location?: { lat: number; lng: number; addressName?: string };
  }
): Promise<{ success: boolean; alert?: FleetAlert; errorMsg?: string }> {
  if (ProSimulationService.isActive()) return { success: true };
  if (!assertEmailVerifiedForAction()) {
    return { success: false, errorMsg: UNVERIFIED_EMAIL_ACTION_MESSAGE };
  }

  try {
    const token = await getBearerToken();
    const res = await fetch('/api/pro/alerts/trigger', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ businessId, ...payload })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { success: false, errorMsg: data.error || 'Impossible de déclencher l\'alerte.' };
    }
    return { success: true, alert: data.alert };
  } catch (err: any) {
    return { success: false, errorMsg: err.message || 'Erreur réseau' };
  }
}

export async function acknowledgeFleetAlertFirestore(
  businessId: string,
  alertId: string
): Promise<{ success: boolean; alert?: FleetAlert; errorMsg?: string }> {
  if (!assertEmailVerifiedForAction()) {
    return { success: false, errorMsg: UNVERIFIED_EMAIL_ACTION_MESSAGE };
  }
  try {
    const token = await getBearerToken();
    const res = await fetch('/api/pro/alerts/acknowledge', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ businessId, alertId })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { success: false, errorMsg: data.error || 'Impossible de prendre en charge l\'alerte.' };
    }
    return { success: true, alert: data.alert };
  } catch (err: any) {
    return { success: false, errorMsg: err.message || 'Erreur réseau' };
  }
}

export async function closeFleetAlertFirestore(
  businessId: string,
  alertId: string,
  closingNote: string
): Promise<{ success: boolean; alert?: FleetAlert; errorMsg?: string }> {
  if (!assertEmailVerifiedForAction()) {
    return { success: false, errorMsg: UNVERIFIED_EMAIL_ACTION_MESSAGE };
  }
  try {
    const token = await getBearerToken();
    const res = await fetch('/api/pro/alerts/close', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ businessId, alertId, closingNote })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      return { success: false, errorMsg: data.error || 'Impossible de clôturer l\'alerte.' };
    }
    return { success: true, alert: data.alert };
  } catch (err: any) {
    return { success: false, errorMsg: err.message || 'Erreur réseau' };
  }
}

export function exportProDataToCSV(
  companyName: string,
  members: BusinessMember[],
  vehicles: Vehicle[],
  fleets: Fleet[],
  alerts: FleetAlert[] = []
): void {
  const sanitize = (text: string = '') => `"${String(text || '').replace(/"/g, '""')}"`;

  let csv = '=== ENTREPRISE ===\n';
  csv += `Nom,${sanitize(companyName)}\n\n`;

  csv += '=== MEMBRES ===\n';
  csv += 'ID,Nom,Email,Role,Statut,EnService,VehiculeAttribue\n';
  members.forEach(m => {
    csv += `${sanitize(m.id)},${sanitize(m.name)},${sanitize(m.email)},${sanitize(m.role)},${sanitize(m.status)},${m.onDuty ? 'OUI' : 'NON'},${sanitize(m.assignedVehicleName || '')}\n`;
  });
  csv += '\n';

  csv += '=== VEHICULES ===\n';
  csv += 'ID,Nom,Type,Immatriculation,Statut,ChauffeurAttribue\n';
  vehicles.forEach(v => {
    csv += `${sanitize(v.id)},${sanitize(v.name)},${sanitize(v.type)},${sanitize(v.registration || '')},${sanitize(v.status)},${sanitize(v.assignedDriverName || '')}\n`;
  });
  csv += '\n';

  csv += '=== FLOTTES ===\n';
  csv += 'ID,Nom,Vehicules\n';
  fleets.forEach(f => {
    csv += `${sanitize(f.id)},${sanitize(f.name)},${f.vehiclesCount ?? 0}\n`;
  });

  if (alerts.length > 0) {
    csv += '\n=== ALERTES FLOTTE ===\n';
    csv += 'ID,Type,Agent,Vehicule,Statut,PriseEnChargePar,ClotureePar,NoteCloture,Date\n';
    alerts.forEach(a => {
      csv += `${sanitize(a.id)},${sanitize(a.type)},${sanitize(a.triggeredByName)},${sanitize(a.vehicleName || '')},${sanitize(a.status)},${sanitize(a.acknowledgedByName || '')},${sanitize(a.closedByName || '')},${sanitize(a.closingNote || '')},${sanitize(a.createdAt)}\n`;
    });
  }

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



/** Message à l'équipe (propriétaire / administrateur). Renvoie le nombre de membres prévenus. */
export async function sendTeamMessageFirestore(businessId: string, message: string): Promise<number> {
  if (!assertEmailVerifiedForAction()) throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
  const token = await getBearerToken();
  const res = await fetch('/api/pro/team/notify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({ businessId, message })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Impossible d'envoyer le message.");
  return Number(data.sent || 0);
}

/** Couper / réactiver les messages d'équipe pour soi-même. */
export async function setTeamMuteFirestore(businessId: string, muted: boolean): Promise<void> {
  if (!assertEmailVerifiedForAction()) throw new Error(UNVERIFIED_EMAIL_ACTION_MESSAGE);
  const token = await getBearerToken();
  const res = await fetch('/api/pro/team/mute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({ businessId, muted })
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || 'Erreur lors de la mise à jour.');
  }
}
