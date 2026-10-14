import React, { useState, useEffect, useCallback } from 'react';
import { 
  Building2, Car, Users, Shield, Sparkles, Plus, RefreshCw, 
  AlertCircle, WifiOff, Lock, ArrowLeft, CheckCircle2, Crown, Download, Zap, X
} from 'lucide-react';
import { PageHeader } from '../Navigation/PageHeader';
import { PaywallModal } from '../PaywallModal';
import { useEffectivePlan } from '../../hooks/useEffectivePlan';
import { ProTestModeBar } from '../pro/ProTestModeBar';
import { BUSINESS_PLANS, formatXof } from '../../config/businessPlans';
import { PLAN_LIMITS } from '../../shared/proLimits';
import { useAuth } from '../../context/AuthContext';
import { ProSimulationService, ProSimulationState, ProSimulationData } from '../../utils/proSimulation';

import { 
  BusinessAccount, Fleet, Vehicle, BusinessMember, 
  SectorType, VehicleType, MemberRole 
} from '../../types';
import { getStoredIncidents } from '../../utils/storage';

// Subcomponents
import { ProDashboardSkeleton } from '../pro/ProDashboardSkeleton';
import { ProHeader } from '../pro/ProHeader';
import { ProSubscriptionCard } from '../pro/ProSubscriptionCard';
import { ProStats } from '../pro/ProStats';
import { ProFleet } from '../pro/ProFleet';
import { ProTeam } from '../pro/ProTeam';
import { 
  CreateBusinessModal, 
  RequestVerificationModal, 
  AddVehicleModal, 
  InviteMemberModal, 
  ConfirmDeleteModal 
} from '../pro/ProModals';

// Services
import { 
  fetchBusinessAccountFirestore, 
  createBusinessAccountFirestore, 
  requestVerificationFirestore, 
  fetchFleetsFirestore, 
  fetchVehiclesFirestore, 
  addVehicleFirestore, 
  toggleVehicleStatusFirestore, 
  deleteVehicleFirestore, 
  fetchMembersFirestore, 
  addBusinessMemberFirestore, 
  deleteBusinessMemberFirestore, 
  deleteBusinessFirestore,
  getMaxMembersLimit,
  getMaxFleetsLimit,
  getMaxVehiclesLimit,
  getStoredBusinessAccount, 
  getStoredVehicles, 
  getStoredMembers, 
  getStoredFleets 
} from '../../services/proBusinessService';
import { exportProDataToCSV } from '../../utils/csvExport';

interface ProDashboardViewProps {
  onOpenPlans: () => void;
  onBack?: () => void;
}

export const ProDashboardView: React.FC<ProDashboardViewProps> = ({
  onOpenPlans,
  onBack
}) => {
  const { planId: realPlanId, isSimulated: realIsSimulated, isFounder, setSimulatedPlan, clearSimulatedPlan, userPlan: realUserPlan } = useEffectivePlan();
  const { firebaseUser } = useAuth();
  
  // Simulation State
  const [simState, setSimState] = useState<ProSimulationState | null>(ProSimulationService.getSimulationState());
  const simData: ProSimulationData | null = simState ? ProSimulationService.getMockData(simState) : null;

  // Component state
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  const [businessAccount, setBusinessAccount] = useState<BusinessAccount | null>(null);
  const [fleets, setFleets] = useState<Fleet[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [alertsInRadiusCount, setAlertsInRadiusCount] = useState<number | null>(null);

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [showAddVehicleModal, setShowAddVehicleModal] = useState(false);
  const [showInviteMemberModal, setShowInviteMemberModal] = useState(false);
  const [vehicleToDelete, setVehicleToDelete] = useState<Vehicle | null>(null);
  const [memberToDelete, setMemberToDelete] = useState<BusinessMember | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);

  // Derived effective values
  const effectivePlanId = simData ? simData.effectivePlanId : realPlanId;
  const maxMembers = getMaxMembersLimit(effectivePlanId);
  const maxVehicles = getMaxVehiclesLimit(effectivePlanId);
  const maxFleets = getMaxFleetsLimit(effectivePlanId);
  const radiusKm = BUSINESS_PLANS[effectivePlanId]?.limits.maxActiveAlertsRadiusKm || 10;

  // Sync simulation state with component
  useEffect(() => {
    const handleSimChange = () => {
      const current = ProSimulationService.getSimulationState();
      setSimState(current);
      if (current === 2) setShowCreateModal(true);
    };
    window.addEventListener('afrisos_pro_sim_changed', handleSimChange);
    return () => window.removeEventListener('afrisos_pro_sim_changed', handleSimChange);
  }, []);

  // Online/Offline listener
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Data loading function
  const loadProData = useCallback(async () => {
    if (!firebaseUser && !simData) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      if (simData) {
        setBusinessAccount(simData.businessAccount);
        setFleets(simData.fleets);
        setVehicles(simData.vehicles);
        setMembers(simData.members);
        setAlertsInRadiusCount(12); // Mock for sim
      } else {
        const account = await fetchBusinessAccountFirestore();
        setBusinessAccount(account);

        if (account) {
          const [fetchedFleets, fetchedVehicles, fetchedMembers] = await Promise.all([
            fetchFleetsFirestore(account.id),
            fetchVehiclesFirestore(account.id),
            fetchMembersFirestore(account.id)
          ]);

          setFleets(fetchedFleets);
          setVehicles(fetchedVehicles);
          setMembers(fetchedMembers);

          const activeIncidents = getStoredIncidents();
          setAlertsInRadiusCount(activeIncidents.length);
        } else {
          setFleets([]);
          setVehicles([]);
          setMembers([]);
          setAlertsInRadiusCount(null);
        }
      }
    } catch (err) {
      console.error('[ProDashboardView] Failed to load Pro data:', err);
      setError("Impossible de charger les données de l'Espace Pro.");
      
      const localAcc = getStoredBusinessAccount();
      if (localAcc && !simData) {
        setBusinessAccount(localAcc);
        setFleets(getStoredFleets(localAcc.id));
        setVehicles(getStoredVehicles(localAcc.id));
        setMembers(getStoredMembers(localAcc.id));
      }
    } finally {
      setIsLoading(false);
    }
  }, [firebaseUser, simState]);

  useEffect(() => {
    loadProData();
  }, [loadProData]);

  // Handlers
  const handleCreateBusiness = async (companyName: string, sector: SectorType, contactEmail: string, rccm?: string) => {
    try {
      const newBiz = await createBusinessAccountFirestore(companyName, sector, contactEmail, rccm, false);
      setBusinessAccount(newBiz);
      await loadProData();
    } catch (err: any) {
      if (err.message === "ALREADY_HAS_BUSINESS") {
        setError("Vous avez déjà une équipe enregistrée.");
      } else {
        setError(err.message || "Erreur lors de la création de l'équipe.");
      }
      throw err;
    }
  };

  const handleRequestVerification = async (rccmNumber: string) => {
    if (!businessAccount || simData) return;
    const updated = await requestVerificationFirestore(businessAccount.id, rccmNumber);
    if (updated) setBusinessAccount(updated);
  };

  const handleAddVehicle = async (name: string, type: VehicleType, registration?: string) => {
    if (!businessAccount) return;
    const defaultFleetId = fleets[0]?.id || `fl_${Date.now()}`;
    const res = await addVehicleFirestore(businessAccount.id, defaultFleetId, name, type, effectivePlanId, registration);
    if (!res.success) throw new Error(res.errorMsg);
    if (!simData) {
      const updatedVehicles = await fetchVehiclesFirestore(businessAccount.id);
      setVehicles(updatedVehicles);
    }
  };

  const handleToggleVehicleStatus = async (vehicleId: string, currentStatus: 'ACTIF' | 'INACTIF') => {
    if (!businessAccount || simData) return;
    await toggleVehicleStatusFirestore(businessAccount.id, vehicleId, currentStatus);
    const updatedVehicles = await fetchVehiclesFirestore(businessAccount.id);
    setVehicles(updatedVehicles);
  };

  const handleDeleteVehicleConfirm = async () => {
    if (!businessAccount || !vehicleToDelete || simData) return;
    await deleteVehicleFirestore(businessAccount.id, vehicleToDelete.id);
    const updatedVehicles = await fetchVehiclesFirestore(businessAccount.id);
    setVehicles(updatedVehicles);
    setVehicleToDelete(null);
  };

  const handleInviteMember = async (name: string, emailOrPhone: string, role: MemberRole) => {
    if (!businessAccount) return;
    const res = await addBusinessMemberFirestore(businessAccount.id, name, emailOrPhone, role, effectivePlanId);
    if (!res.success) throw new Error(res.errorMsg || "Limite de membres atteinte.");
    if (!simData) {
      const updatedMembers = await fetchMembersFirestore(businessAccount.id);
      setMembers(updatedMembers);
    }
  };

  const handleDeleteMemberConfirm = async () => {
    if (!businessAccount || !memberToDelete || simData) return;
    await deleteBusinessMemberFirestore(businessAccount.id, memberToDelete.id);
    const updatedMembers = await fetchMembersFirestore(businessAccount.id);
    setMembers(updatedMembers);
    setMemberToDelete(null);
  };

  const handleDeleteBusiness = async (confirmName: string) => {
    if (!businessAccount || simData) return;
    try {
      await deleteBusinessFirestore(businessAccount.id, confirmName);
      setBusinessAccount(null);
      setFleets([]);
      setVehicles([]);
      setMembers([]);
      await loadProData();
    } catch (err: any) {
      setError(err.message || "Erreur lors de la suppression de l'équipe.");
      throw err;
    }
  };

  // 1. Auth check
  if (!firebaseUser && !simData) {
    return (
      <div className="w-full max-w-xl mx-auto pb-36 space-y-4 px-3 sm:px-4 animate-in fade-in duration-200">
        <PageHeader title="Espace Pro" icon={Building2} onBack={onBack} />
        <div className="p-8 text-center rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 shadow-xl space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/10 flex items-center justify-center text-amber-500 border border-amber-500/20">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-serif font-black text-gray-950 dark:text-white">Connectez-vous</h2>
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Connectez-vous pour créer votre équipe, gérer vos véhicules et accéder aux statistiques professionnelles.
          </p>
          <button
            onClick={() => window.dispatchEvent(new CustomEvent('afrisos_open_auth'))}
            className="w-full min-h-[48px] rounded-2xl bg-[#D4AF37] text-black font-black text-sm shadow-lg hover:bg-amber-400 transition-all cursor-pointer"
          >
            Se connecter / Créer un compte
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-xl mx-auto pb-36 space-y-4 px-3 sm:px-4 bg-white dark:bg-[#0A0D14] text-gray-950 dark:text-white animate-in fade-in duration-200">
      
      {/* 2. Simulation Bar (Visible ONLY if Founder) */}
      {isFounder && (
        <ProTestModeBar 
          state={simState} 
          onSetState={ProSimulationService.setSimulationState.bind(ProSimulationService)} 
        />
      )}

      {/* Header */}
      <PageHeader
        title="Espace Pro"
        subtitle={businessAccount ? businessAccount.companyName : "Mon Équipe"}
        icon={Building2}
        onBack={onBack}
        rightAction={
          businessAccount ? (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30">
              Actif
            </span>
          ) : null
        }
      />

      {/* Offline Banner */}
      {isOffline && !simData && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-[10px] font-bold flex items-center gap-2">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Données locales (Hors-ligne)</span>
        </div>
      )}

      {/* Network Error */}
      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-[10px] flex items-center justify-between">
          <span>{error}</span>
          <button onClick={loadProData} className="px-2 py-1 bg-red-500 text-white rounded font-bold">Retry</button>
        </div>
      )}

      {/* Loading Skeletons */}
      {isLoading ? (
        <ProDashboardSkeleton />
      ) : simState === 5 ? (
        /* State 5: Pending Payment Screen */
        <div className="p-8 text-center rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/40 shadow-xl space-y-6 animate-in slide-in-from-bottom-4 duration-300">
          <div className="w-16 h-16 mx-auto rounded-full bg-blue-500/10 flex items-center justify-center text-blue-500 border border-blue-500/20">
            <RefreshCw className="w-8 h-8 animate-spin" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-serif font-black">Demande en attente</h2>
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Votre demande d'abonnement Pro est en cours de validation par nos services.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-gray-800 text-left space-y-2">
            <div className="flex justify-between text-xs"><span className="text-gray-500">Référence :</span><span className="font-mono font-bold">{simData?.pendingRequest?.reference}</span></div>
            <div className="flex justify-between text-xs"><span className="text-gray-500">Montant :</span><span className="font-bold text-amber-500">{formatXof(simData?.pendingRequest?.amount || 10000)}</span></div>
            <div className="flex justify-between text-xs"><span className="text-gray-500">Délai estimé :</span><span className="font-bold">{simData?.pendingRequest?.delay}</span></div>
          </div>
        </div>
      ) : !businessAccount ? (
        /* Empty Business State - Android First */
        <div className="space-y-4 animate-in slide-in-from-bottom-4 duration-300">
          <div className="p-6 rounded-3xl bg-white dark:bg-[#111827] border border-[#D4AF37]/30 shadow-xl space-y-5 text-center">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-amber-500/10 flex items-center justify-center text-amber-500 border border-amber-500/20">
              <Users className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h2 className="text-lg font-serif font-black text-gray-950 dark:text-white">Créez votre équipe AfriSOS</h2>
              <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                Centralisez la sécurité de vos collaborateurs.<br />
                Enregistrez vos véhicules et membres gratuitement.
              </p>
            </div>
            <button
              onClick={() => setShowCreateModal(true)}
              className="w-full min-h-[52px] rounded-2xl bg-[#D4AF37] text-black font-black text-sm shadow-xl hover:bg-amber-400 transition-all active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer"
            >
              <Plus className="w-5 h-5" />
              <span>Créer mon équipe (gratuit)</span>
            </button>
          </div>

          {/* Current Plan Limits Info */}
          <div className="p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-gray-200 dark:border-gray-800 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-widest text-gray-400">Forfait {effectivePlanId === 'FREE' ? 'Découverte' : effectivePlanId}</span>
              <span className="px-2 py-0.5 rounded-lg bg-gray-100 dark:bg-gray-800 text-gray-500 text-[9px] font-black uppercase">Actif</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-2xl bg-gray-50 dark:bg-white/5 border border-transparent">
                <span className="block text-[9px] font-bold text-gray-500 uppercase">Membres</span>
                <span className="text-sm font-black text-gray-900 dark:text-white">{PLAN_LIMITS[effectivePlanId].maxMembers}</span>
              </div>
              <div className="p-3 rounded-2xl bg-gray-50 dark:bg-white/5 border border-transparent">
                <span className="block text-[9px] font-bold text-gray-500 uppercase">Véhicules</span>
                <span className="text-sm font-black text-gray-900 dark:text-white">{PLAN_LIMITS[effectivePlanId].maxVehicles}</span>
              </div>
              <div className="p-3 rounded-2xl bg-gray-50 dark:bg-white/5 border border-transparent">
                <span className="block text-[9px] font-bold text-gray-500 uppercase">Flottes</span>
                <span className="text-sm font-black text-gray-900 dark:text-white">{PLAN_LIMITS[effectivePlanId].maxFleets}</span>
              </div>
              <div className="p-3 rounded-2xl bg-gray-50 dark:bg-white/5 border border-transparent">
                <span className="block text-[9px] font-bold text-gray-500 uppercase">Rayon Alertes</span>
                <span className="text-sm font-black text-gray-900 dark:text-white">{PLAN_LIMITS[effectivePlanId].alertRadiusKm} km</span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Full Pro Dashboard Stack */
        <div className="space-y-6">
          <ProHeader
            business={businessAccount}
            onRequestVerification={() => setShowVerificationModal(true)}
            onEditBusiness={() => setShowCreateModal(true)}
            onDeleteBusiness={() => {
               const confirmName = window.prompt(`Saisir "${businessAccount.companyName}" pour supprimer :`);
               if (confirmName === businessAccount.companyName) handleDeleteBusiness(confirmName);
            }}
          />

          {effectivePlanId !== 'FREE' && (
            <ProSubscriptionCard userPlan={simData ? { ...realUserPlan, planId: effectivePlanId } : realUserPlan} onOpenPlans={onOpenPlans} />
          )}

          {simData?.isInvitedMemberView && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-amber-500" />
                <span className="text-[11px] font-bold">Mode Invité : Affichage restreint</span>
              </div>
              <button className="px-3 py-1.5 rounded-lg bg-red-500 text-white text-[10px] font-black uppercase">Quitter l'équipe</button>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 px-1">
             <div className="flex-1">
                {effectivePlanId === 'ENTERPRISE' ? (
                  <button
                    onClick={() => businessAccount && exportProDataToCSV(businessAccount.companyName, members, vehicles, fleets)}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-[10px] font-black uppercase tracking-wider hover:bg-amber-500/20 transition-all cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Exporter (CSV)
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-500/5 border border-gray-500/20 text-gray-500 text-[9px] font-bold italic">
                    <Crown className="w-2.5 h-2.5 text-amber-500/40" />
                    Export CSV : Forfait Ultra requis
                  </div>
                )}
             </div>
          </div>

          <ProStats
            vehiclesCount={vehicles.length}
            maxVehicles={maxVehicles}
            membersCount={members.length}
            maxMembers={maxMembers}
            fleetsCount={fleets.length}
            maxFleets={maxFleets}
            alertsInRadiusCount={alertsInRadiusCount}
            radiusKm={radiusKm}
          />

          <ProFleet
            vehicles={vehicles}
            onAddVehicle={() => {
              if (vehicles.length >= maxVehicles) setShowPaywall(true);
              else setShowAddVehicleModal(true);
            }}
            onToggleStatus={handleToggleVehicleStatus}
            onDeleteVehicle={(v) => setVehicleToDelete(v)}
          />

          <ProTeam
            members={members}
            maxMembers={maxMembers}
            currentPlanId={effectivePlanId}
            onInviteMember={() => {
              if (members.length >= maxMembers) setShowPaywall(true);
              else setShowInviteMemberModal(true);
            }}
            onDeleteMember={(m) => setMemberToDelete(m)}
            onOpenPlans={onOpenPlans}
          />

          {/* Upsell Cards */}
          <div className="pt-4 border-t border-gray-100 dark:border-gray-800 space-y-4">
            <h4 className="text-[10px] font-black uppercase tracking-widest text-gray-400 text-center">Passer au niveau supérieur</h4>
            <div className="grid grid-cols-2 gap-3 pb-8">
              {['PRO', 'ENTERPRISE'].map((pId) => {
                const p = BUSINESS_PLANS[pId as 'PRO' | 'ENTERPRISE'];
                return (
                  <button
                    key={pId}
                    onClick={onOpenPlans}
                    className="p-4 rounded-3xl bg-white dark:bg-[#0D1527] border border-[#D4AF37]/30 text-left space-y-2 hover:border-[#D4AF37] transition-all cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-serif font-black text-[#B8860B] dark:text-[#D4AF37]">{p.name}</span>
                      <ArrowLeft className="w-3 h-3 rotate-180 text-amber-500" />
                    </div>
                    <p className="text-[9px] text-gray-500 dark:text-gray-400 leading-tight">
                      {PLAN_LIMITS[pId as 'PRO' | 'ENTERPRISE'].maxMembers} membres, {PLAN_LIMITS[pId as 'PRO' | 'ENTERPRISE'].alertRadiusKm}km
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ALL PRO MODALS */}
      <CreateBusinessModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSubmit={handleCreateBusiness}
        initialData={simState === 2 ? {
          companyName: 'Équipe Démo',
          sector: 'Logistique',
          contactEmail: 'demo@equipe.test',
          rccm: ''
        } : undefined}
      />

      <RequestVerificationModal
        isOpen={showVerificationModal}
        onClose={() => setShowVerificationModal(false)}
        currentRccm={businessAccount?.rccm}
        onSubmit={handleRequestVerification}
      />

      <AddVehicleModal
        isOpen={showAddVehicleModal}
        onClose={() => setShowAddVehicleModal(false)}
        onSubmit={handleAddVehicle}
      />

      <InviteMemberModal
        isOpen={showInviteMemberModal}
        onClose={() => setShowInviteMemberModal(false)}
        maxMembers={maxMembers}
        currentCount={members.length}
        currentPlanId={effectivePlanId}
        onOpenPlans={onOpenPlans}
        onSubmit={handleInviteMember}
      />

      {/* Confirmation delete vehicle */}
      <ConfirmDeleteModal
        isOpen={!!vehicleToDelete}
        title="Supprimer le véhicule"
        message={`Êtes-vous sûr de vouloir supprimer "${vehicleToDelete?.name}" de la flotte ?`}
        onClose={() => setVehicleToDelete(null)}
        onConfirm={handleDeleteVehicleConfirm}
      />

      {/* Confirmation delete member */}
      <ConfirmDeleteModal
        isOpen={!!memberToDelete}
        title="Retirer le membre"
        message={`Êtes-vous sûr de vouloir retirer "${memberToDelete?.name}" de l'équipe ?`}
        onClose={() => setMemberToDelete(null)}
        onConfirm={handleDeleteMemberConfirm}
      />

      {/* Limit reached / Paywall Modal */}
      <PaywallModal
        isOpen={showPaywall}
        onClose={() => setShowPaywall(false)}
        requiredPlan="PRO"
        featureName={`Limite atteinte : passez à Pro (${PLAN_LIMITS.PRO.maxMembers} membres) ou Ultra (${PLAN_LIMITS.ENTERPRISE.maxMembers} membres)`}
        onOpenPlans={onOpenPlans}
      />
    </div>
  );
};
