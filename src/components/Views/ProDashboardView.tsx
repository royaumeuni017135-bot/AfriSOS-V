import React, { useState, useEffect, useCallback } from 'react';
import { 
  Building2, Car, Users, Shield, Sparkles, Plus, RefreshCw, 
  AlertCircle, WifiOff, Lock, ArrowLeft, CheckCircle2, Crown 
} from 'lucide-react';
import { PageHeader } from '../Navigation/PageHeader';
import { PaywallModal } from '../PaywallModal';
import { useEffectivePlan } from '../../hooks/useEffectivePlan';
import { FounderSimulationBanner } from '../pro/FounderSimulationBanner';
import { BUSINESS_PLANS } from '../../config/businessPlans';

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
  getMaxMembersLimit, 
  getStoredBusinessAccount, 
  getStoredVehicles, 
  getStoredMembers, 
  getStoredFleets 
} from '../../services/proBusinessService';

interface ProDashboardViewProps {
  onOpenPlans: () => void;
  onBack?: () => void;
}

export const ProDashboardView: React.FC<ProDashboardViewProps> = ({
  onOpenPlans,
  onBack
}) => {
  const { planId: effectivePlanId, isSimulated, realPlanId, isFounder, setSimulatedPlan, clearSimulatedPlan, userPlan } = useEffectivePlan();
  const isEligible = effectivePlanId === 'PRO' || effectivePlanId === 'ENTERPRISE';


  // Component state
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  const [businessAccount, setBusinessAccount] = useState<BusinessAccount | null>(getStoredBusinessAccount());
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
  const [showPaywall, setShowPaywall] = useState(!isEligible);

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
    setIsLoading(true);
    setError(null);

    try {
      // 1. Load Business Account
      const account = await fetchBusinessAccountFirestore();
      setBusinessAccount(account);

      if (account) {
        // 2. Load Fleets, Vehicles, Members
        const [fetchedFleets, fetchedVehicles, fetchedMembers] = await Promise.all([
          fetchFleetsFirestore(account.id),
          fetchVehiclesFirestore(account.id),
          fetchMembersFirestore(account.id)
        ]);

        setFleets(fetchedFleets);
        setVehicles(fetchedVehicles);
        setMembers(fetchedMembers);

        // 3. Calculate active alerts in radius from real incidents storage
        const activeIncidents = getStoredIncidents();
        setAlertsInRadiusCount(activeIncidents.length);
      } else {
        setFleets([]);
        setVehicles([]);
        setMembers([]);
        setAlertsInRadiusCount(null);
      }
    } catch (err) {
      console.error('[ProDashboardView] Failed to load Pro data:', err);
      setError("Impossible de charger les données de l'Espace Pro. Vérifiez votre connexion.");
      
      // Fallback local
      const localAcc = getStoredBusinessAccount();
      if (localAcc) {
        setBusinessAccount(localAcc);
        setFleets(getStoredFleets(localAcc.id));
        setVehicles(getStoredVehicles(localAcc.id));
        setMembers(getStoredMembers(localAcc.id));
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProData();
  }, [loadProData]);

  // Handlers for Modals
  const handleCreateBusiness = async (
    companyName: string, 
    sector: SectorType, 
    contactEmail: string, 
    rccm?: string
  ) => {
    const newBiz = await createBusinessAccountFirestore(companyName, sector, contactEmail, rccm, isSimulated);
    setBusinessAccount(newBiz);
    await loadProData();
  };


  const handleRequestVerification = async (rccmNumber: string) => {
    if (!businessAccount) return;
    const updated = await requestVerificationFirestore(businessAccount.id, rccmNumber);
    if (updated) {
      setBusinessAccount(updated);
    }
  };

  const handleAddVehicle = async (name: string, type: VehicleType, registration?: string) => {
    if (!businessAccount) return;
    const defaultFleetId = fleets[0]?.id || `fl_${Date.now()}`;
    await addVehicleFirestore(businessAccount.id, defaultFleetId, name, type, registration);
    const updatedVehicles = await fetchVehiclesFirestore(businessAccount.id);
    setVehicles(updatedVehicles);
  };

  const handleToggleVehicleStatus = async (vehicleId: string, currentStatus: 'ACTIF' | 'INACTIF') => {
    if (!businessAccount) return;
    await toggleVehicleStatusFirestore(businessAccount.id, vehicleId, currentStatus);
    const updatedVehicles = await fetchVehiclesFirestore(businessAccount.id);
    setVehicles(updatedVehicles);
  };

  const handleDeleteVehicleConfirm = async () => {
    if (!businessAccount || !vehicleToDelete) return;
    await deleteVehicleFirestore(businessAccount.id, vehicleToDelete.id);
    const updatedVehicles = await fetchVehiclesFirestore(businessAccount.id);
    setVehicles(updatedVehicles);
    setVehicleToDelete(null);
  };

  const handleInviteMember = async (name: string, emailOrPhone: string, role: MemberRole) => {
    if (!businessAccount) return;
    const res = await addBusinessMemberFirestore(businessAccount.id, name, emailOrPhone, role, userPlan.planId);
    if (!res.success) {
      throw new Error(res.errorMsg || "Limite de membres atteinte ou erreur.");
    }
    const updatedMembers = await fetchMembersFirestore(businessAccount.id);
    setMembers(updatedMembers);
  };


  const handleDeleteMemberConfirm = async () => {
    if (!businessAccount || !memberToDelete) return;
    await deleteBusinessMemberFirestore(businessAccount.id, memberToDelete.id);
    const updatedMembers = await fetchMembersFirestore(businessAccount.id);
    setMembers(updatedMembers);
    setMemberToDelete(null);
  };

  const maxMembers = getMaxMembersLimit(userPlan.planId);
  const radiusKm = BUSINESS_PLANS[userPlan.planId]?.limits.maxActiveAlertsRadiusKm || 150;

  // Paywall overlay for non-eligible users (FREE / PREMIUM_CHAUFFEUR)
  if (!isEligible) {
    return (
      <div className="w-full max-w-xl mx-auto pb-36 space-y-4 px-3 sm:px-4 animate-in fade-in duration-200">
        <PageHeader
          title="AfriSOS Pro"
          subtitle="Espace Entreprise & Flottes"
          icon={Building2}
          onBack={onBack}
        />

        <div className="relative rounded-2xl overflow-hidden border border-amber-500/30 bg-white dark:bg-[#0D1527] p-5 text-center space-y-4 shadow-xl">
          {/* Background Blurred Preview */}
          <div className="absolute inset-0 opacity-10 dark:opacity-20 pointer-events-none filter blur-md bg-gradient-to-b from-amber-500/20 to-purple-500/20" />

          <div className="relative z-10 space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shadow-lg">
              <Building2 className="w-8 h-8" />
            </div>

            <div>
              <h2 className="text-lg font-serif font-black text-gray-950 dark:text-white">Espace Pro & Flottes AfriSOS</h2>
              <p className="text-xs text-gray-600 dark:text-gray-300 mt-1 max-w-md mx-auto leading-relaxed">
                La gestion centralisée des véhicules, conducteurs, membres d'équipe et statistiques de sécurité nécessite un abonnement <strong className="text-amber-600 dark:text-amber-400">Compte Pro (10 000 FCFA/mois)</strong> ou Entreprise.
              </p>
            </div>


            <button
              onClick={() => setShowPaywall(true)}
              className="w-full min-h-[44px] py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs flex items-center justify-center gap-2 shadow-xl cursor-pointer transition-all"
            >
              <Sparkles className="w-4 h-4" />
              <span>Découvrir le Compte Pro (10 000 FCFA/mois)</span>
            </button>

            {isFounder && (
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0D1527] border-2 border-amber-500/50 space-y-3 text-left shadow-lg animate-in fade-in">
                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                  <Crown className="w-5 h-5 animate-pulse shrink-0 text-amber-500" />
                  <h3 className="font-serif font-black text-sm text-gray-900 dark:text-white">Mode Fondateur : Simuler un Forfait</h3>
                </div>
                <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
                  Testez les fonctionnalités et quotas de l'Espace Pro sans modifier votre véritable abonnement Firestore.
                </p>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSimulatedPlan('PRO')}
                    className="px-3 py-2.5 rounded-xl bg-[#D4AF37] text-black font-black text-xs hover:bg-amber-400 transition-all flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Simuler Plan PRO</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimulatedPlan('ENTERPRISE')}
                    className="px-3 py-2.5 rounded-xl bg-purple-600 text-white font-black text-xs hover:bg-purple-500 transition-all flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    <span>Simuler ENTERPRISE</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimulatedPlan('PREMIUM_CHAUFFEUR')}
                    className="px-3 py-2 rounded-xl bg-gray-800 text-amber-300 font-bold text-xs hover:bg-gray-700 transition-all cursor-pointer"
                  >
                    Simuler Chauffeur
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimulatedPlan('FREE')}
                    className="px-3 py-2 rounded-xl bg-gray-800 text-gray-300 font-bold text-xs hover:bg-gray-700 transition-all cursor-pointer"
                  >
                    Simuler FREE
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <PaywallModal
          isOpen={showPaywall}
          onClose={() => setShowPaywall(false)}
          requiredPlan="PRO"
          featureName="l'Espace Pro & Flottes"
          onOpenPlans={onOpenPlans}
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-xl mx-auto pb-36 space-y-4 px-3 sm:px-4 bg-white dark:bg-[#050505] text-gray-950 dark:text-white animate-in fade-in duration-200">
      {/* Founder Simulation Banner */}

      {isSimulated && (
        <FounderSimulationBanner
          simulatedPlanId={effectivePlanId}
          realPlanId={realPlanId}
          onClear={clearSimulatedPlan}
          onChangePlan={setSimulatedPlan}
        />
      )}

      {/* Header Navigation */}
      <PageHeader
        title="AfriSOS Pro"

        subtitle={businessAccount ? businessAccount.companyName : "Espace Entreprise & Flottes"}
        icon={Building2}
        onBack={onBack}
        rightAction={
          businessAccount ? (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
              Actif
            </span>
          ) : (
            <button
              onClick={() => setShowCreateModal(true)}
              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-amber-500 text-black font-extrabold text-xs flex items-center gap-1 shadow hover:bg-amber-400"
            >
              <Plus className="w-4 h-4" /> Configurer
            </button>
          )
        }
      />

      {/* Offline Banner */}
      {isOffline && (
        <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0 text-amber-400" />
            <span>Mode hors-ligne : données issues du cache local.</span>
          </div>
        </div>
      )}

      {/* Network Error Banner */}
      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/35 text-red-300 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
          <button
            onClick={loadProData}
            className="min-h-[44px] px-3 py-1.5 rounded-lg bg-red-500 text-white font-bold text-xs shrink-0 hover:bg-red-600 transition-colors"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {isLoading ? (
        <ProDashboardSkeleton />
      ) : !businessAccount ? (
        /* Empty Business State */
        <div className="p-6 text-center rounded-2xl bg-[#0D1527] border border-amber-500/25 space-y-4 shadow-xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 text-amber-400 border border-amber-500/30 flex items-center justify-center">
            <Building2 className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="font-serif font-black text-base text-white">
              Aucun espace entreprise configuré
            </h3>
            <p className="text-xs text-gray-300 max-w-sm mx-auto leading-relaxed">
              Créez le profil de votre entreprise pour enregistrer vos véhicules, gérer votre flotte et inviter votre équipe.
            </p>
          </div>
          <button
            onClick={() => setShowCreateModal(true)}
            className="w-full min-h-[44px] px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-xs inline-flex items-center justify-center gap-2 shadow-lg transition-all"
          >
            <Sparkles className="w-4 h-4" />
            <span>Configurer mon espace entreprise</span>
          </button>
        </div>
      ) : (
        /* Full Pro Dashboard Stack */
        <>
          {/* 1. Header Entreprise */}
          <ProHeader
            business={businessAccount}
            onRequestVerification={() => setShowVerificationModal(true)}
            onEditBusiness={() => setShowCreateModal(true)}
          />

          {/* 2. Carte Abonnement */}
          <ProSubscriptionCard
            userPlan={userPlan}
            onOpenPlans={onOpenPlans}
          />

          {/* 3. Statistiques RÉELLES */}
          <ProStats
            vehiclesCount={vehicles.length}
            membersCount={members.length}
            maxMembers={maxMembers}
            fleetsCount={fleets.length}
            alertsInRadiusCount={alertsInRadiusCount}
            radiusKm={radiusKm}
          />

          {/* 4. Flottes & Véhicules */}
          <ProFleet
            vehicles={vehicles}
            onAddVehicle={() => setShowAddVehicleModal(true)}
            onToggleStatus={handleToggleVehicleStatus}
            onDeleteVehicle={(v) => setVehicleToDelete(v)}
          />

          {/* 5. Équipe & Membres */}
          <ProTeam
            members={members}
            maxMembers={maxMembers}
            currentPlanId={userPlan.planId}
            onInviteMember={() => setShowInviteMemberModal(true)}
            onDeleteMember={(m) => setMemberToDelete(m)}
            onOpenPlans={onOpenPlans}
          />
        </>
      )}

      {/* ALL PRO MODALS */}
      <CreateBusinessModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSubmit={handleCreateBusiness}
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
        currentPlanId={userPlan.planId}
        onOpenPlans={onOpenPlans}
        onSubmit={handleInviteMember}
      />

      {/* Confirmation delete vehicle */}
      <ConfirmDeleteModal
        isOpen={!!vehicleToDelete}
        title="Supprimer le véhicule"
        message={`Êtes-vous sûr de vouloir supprimer "${vehicleToDelete?.name}" de la flotte ? Cette action est irréversible.`}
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
    </div>
  );
};
