import React, { useState, useEffect, useCallback } from 'react';
import { 
  Building2, Car, Users, Sparkles, Plus, Settings,
  AlertCircle, WifiOff, Lock, ArrowRight, Download, Mail, UserPlus, Layers, ChevronDown, ChevronUp, RefreshCw
} from 'lucide-react';
import { PageHeader } from '../Navigation/PageHeader';
import { PaywallModal } from '../PaywallModal';
import { useEffectivePlan } from '../../hooks/useEffectivePlan';
import { ProTestModeBar } from '../pro/ProTestModeBar';
import { FounderTestSwitch, getFounderTestModeForPage } from '../founder/FounderTestSwitch';
import { ProButton } from '../pro/ProButton';
import { BUSINESS_PLANS, formatXof } from '../../config/businessPlans';
import { PLAN_LIMITS } from '../../shared/proLimits';
import { useAuth } from '../../context/AuthContext';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { ProSimulationService, ProSimulationState } from '../../utils/proSimulation';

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
import { ProSettings } from '../pro/ProSettings';
import { ProVerificationModal } from '../pro/ProVerificationModal';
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
  fetchVehiclesFirestore, 
  addVehicleFirestore, 
  toggleVehicleStatusFirestore, 
  deleteVehicleFirestore, 
  fetchMembersFirestore, 
  addBusinessMemberFirestore, 
  deleteBusinessMemberFirestore, 
  fetchFleetsFirestore, 
  deleteBusinessFirestore, 
  getStoredBusinessAccount, 
  getStoredFleets, 
  getStoredVehicles, 
  getStoredMembers,
  exportProDataToCSV
} from '../../services/proBusinessService';

interface ProDashboardViewProps {
  onBack: () => void;
  onOpenPlans: () => void;
}

export const ProDashboardView: React.FC<ProDashboardViewProps> = ({
  onBack,
  onOpenPlans
}) => {
  const { firebaseUser } = useAuth();
  const { planId: realPlanId, userPlan: realUserPlan, isFounder, clearSimulatedPlan } = useEffectivePlan();
  const { isModuleActive, isSuperFounder: isRegistrySuperFounder } = useModuleRegistry();

  const isFounderUser = Boolean(isFounder || isRegistrySuperFounder);
  const isVerificationActive = isModuleActive('pro_verification') || isFounderUser;

  const [founderTestModeEnabled, setFounderTestModeEnabled] = useState(() => getFounderTestModeForPage('pro'));

  const isTestMode = isFounder && founderTestModeEnabled;

  const handleToggleFounderTestMode = (enabled: boolean) => {
    setFounderTestModeEnabled(enabled);
    if (!enabled) {
      ProSimulationService.clearSimulation();
      setSimState(null);
      clearSimulatedPlan();
    } else {
      setSimState(ProSimulationService.getState());
    }
  };

  // Founder Simulation State (only populated when isTestMode is active)
  const [simState, setSimState] = useState<ProSimulationState | null>(() => 
    isTestMode ? ProSimulationService.getState() : null
  );
  const simData = isTestMode ? ProSimulationService.getData() : null;

  // Active view navigation ('dashboard' | 'settings')
  const [activeView, setActiveView] = useState<'dashboard' | 'settings'>('dashboard');

  // Business state
  const [businessAccount, setBusinessAccount] = useState<BusinessAccount | null>(null);
  const [fleets, setFleets] = useState<Fleet[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [alertsInRadiusCount, setAlertsInRadiusCount] = useState<number | null>(null);
  const [isFleetsOpen, setIsFleetsOpen] = useState(true);

  // Loading & Error states
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  // Modals state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showVerificationModal, setShowVerificationModal] = useState(false);
  const [showAddVehicleModal, setShowAddVehicleModal] = useState(false);
  const [showInviteMemberModal, setShowInviteMemberModal] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);

  // Confirmation dialogs
  const [vehicleToDelete, setVehicleToDelete] = useState<Vehicle | null>(null);
  const [memberToDelete, setMemberToDelete] = useState<BusinessMember | null>(null);

  // Current effective plan ID & limits
  const effectivePlanId = simData?.effectivePlanId || realPlanId;
  const maxMembers = PLAN_LIMITS[effectivePlanId].maxMembers;
  const maxVehicles = PLAN_LIMITS[effectivePlanId].maxVehicles;
  const maxFleets = PLAN_LIMITS[effectivePlanId].maxFleets;
  const radiusKm = PLAN_LIMITS[effectivePlanId].alertRadiusKm;

  // Sync simulation changes
  useEffect(() => {
    if (!isTestMode) return;
    const handleSimChange = () => {
      const current = ProSimulationService.getState();
      setSimState(current);
      if (current === 2) setShowCreateModal(true);
    };
    window.addEventListener('afrisos_pro_sim_changed', handleSimChange);
    return () => window.removeEventListener('afrisos_pro_sim_changed', handleSimChange);
  }, [isTestMode]);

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
        setAlertsInRadiusCount(12);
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
  }, [firebaseUser, simData]);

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
    const res = await addVehicleFirestore(businessAccount.id, defaultFleetId, name, type, registration);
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
    const res = await addBusinessMemberFirestore(businessAccount.id, name, emailOrPhone, role);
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
      setError(err?.message || "Erreur lors de la suppression de l'équipe.");
      throw err;
    }
  };

  // Auth check
  if (!firebaseUser && !simData) {
    return (
      <div className="w-full max-w-xl mx-auto pb-36 space-y-4 px-3 sm:px-4 animate-in fade-in duration-200">
        <PageHeader title="Espace Pro" icon={Building2} onBack={onBack} />
        <div className="p-8 text-center rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 shadow-xs space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#D4AF37]/15 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-serif font-black text-[#171513] dark:text-white">Connectez-vous</h2>
          <p className="text-sm text-[#57524D] dark:text-[#CBD5E1]">
            Connectez-vous pour créer votre équipe, gérer vos véhicules et accéder aux statistiques professionnelles.
          </p>
          <ProButton
            onClick={() => window.dispatchEvent(new CustomEvent('afrisos_open_auth'))}
            variant="primary"
            className="w-full h-12"
          >
            Se connecter / Créer un compte
          </ProButton>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-xl mx-auto pb-36 space-y-4 px-3 sm:px-4 bg-white dark:bg-[#0A0D14] text-[#171513] dark:text-white animate-in fade-in duration-200">
      
      {/* (a) En-tête : Retour, titre "Espace Pro", engrenage "Paramètres" + Bouton Mode Test compact sous l'engrenage */}
      <div className="relative mb-6">
        <PageHeader
          title="Espace Pro"
          onBack={onBack}
          className="!mb-0"
          rightAction={
            businessAccount && activeView === 'dashboard' ? (
              <button
                onClick={() => setActiveView('settings')}
                className="relative before:absolute before:-inset-[7px] before:content-[''] w-[30px] h-[30px] rounded-[10px] bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 flex items-center justify-center text-[#57524D] dark:text-[#CBD5E1] hover:text-[#D4AF37] transition-all shrink-0 cursor-pointer"
                aria-label="Paramètres de l'équipe"
                title="Paramètres de l'équipe"
              >
                <Settings className="w-[14px] h-[14px]" />
              </button>
            ) : null
          }
        />
        {/* Bouton Mode Test compact, ancré en bas à droite sous l'engrenage */}
        <FounderTestSwitch
          page="pro"
          isActive={founderTestModeEnabled}
          onToggle={handleToggleFounderTestMode}
          className="absolute right-2 bottom-1.5 z-20"
        />
      </div>

      {/* (b) Barre de mode test (si fondateur et mode test activé), dans le flux, JAMAIS dans l'en-tête */}
      {isTestMode && (
        <ProTestModeBar 
          state={simState} 
          onSetState={ProSimulationService.setSimulationState.bind(ProSimulationService)} 
        />
      )}

      {/* Offline Banner */}
      {isOffline && !simData && (
        <div className="p-3 rounded-2xl bg-amber-100 dark:bg-amber-950/60 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>Données locales (Mode hors-ligne)</span>
        </div>
      )}

      {/* Network Error (bandeau rouge lisible) */}
      {error && (
        <div className="p-3.5 rounded-2xl bg-[#C62828] text-white text-xs font-bold flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button 
            onClick={loadProData} 
            className="min-h-[44px] px-3 bg-white text-[#C62828] rounded-xl font-black text-xs shrink-0 cursor-pointer"
          >
            Réessayer
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {isLoading ? (
        <ProDashboardSkeleton />
      ) : activeView === 'settings' && businessAccount ? (
        /* Settings View */
        <ProSettings 
          business={businessAccount}
          members={members}
          vehiclesCount={vehicles.length}
          fleetsCount={fleets.length}
          onBack={() => setActiveView('dashboard')}
          onRefresh={loadProData}
          onOpenPlans={onOpenPlans}
          onRequestVerification={isVerificationActive ? () => setShowVerificationModal(true) : undefined}
          onExportCSV={() => exportProDataToCSV(businessAccount.companyName, members, vehicles, fleets)}
          isSimulated={Boolean(simData)}
          isGuestView={simData?.isInvitedMemberView}
        />
      ) : simState === 5 ? (
        /* State 5: Pending Request Screen */
        <div className="p-6 text-center rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/40 shadow-xs space-y-5 animate-in slide-in-from-bottom-3 duration-300">
          <div className="w-16 h-16 mx-auto rounded-full bg-blue-100 dark:bg-blue-950/60 flex items-center justify-center text-blue-600 dark:text-blue-400 border border-blue-500/30">
            <RefreshCw className="w-8 h-8 animate-spin" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-serif font-black text-[#171513] dark:text-white">
              Demande envoyée, en attente de validation
            </h2>
            <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">
              Votre commande pour le forfait Pro est en cours de traitement.
            </p>
          </div>
          <div className="p-4 rounded-2xl bg-gray-50 dark:bg-[#121620] border border-gray-100 dark:border-gray-800 text-left space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-[#57524D] dark:text-[#CBD5E1]">Référence :</span>
              <span className="font-mono font-bold text-[#171513] dark:text-white">{simData?.pendingRequest?.reference}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#57524D] dark:text-[#CBD5E1]">Montant :</span>
              <span className="font-bold text-[#8A6A12] dark:text-[#D4AF37]">{formatXof(simData?.pendingRequest?.amount || 10000)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#57524D] dark:text-[#CBD5E1]">Délai estimé :</span>
              <span className="font-bold text-[#171513] dark:text-white">{simData?.pendingRequest?.delay}</span>
            </div>
          </div>
          {/* Bouton de simulation en bas du bloc */}
          <ProButton
            variant="primary"
            onClick={() => ProSimulationService.setSimulationState(6)}
            leftIcon={<Sparkles className="w-4 h-4" />}
            className="w-full"
          >
            <span>Simuler l'approbation du Fondateur (Passer à l'État 6)</span>
          </ProButton>
        </div>
      ) : !businessAccount ? (
        /* Empty State : écran vide avec une phrase et un bouton */
        <div className="p-6 text-center rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-5 animate-in slide-in-from-bottom-3 duration-300">
          <div className="w-16 h-16 mx-auto rounded-3xl bg-[#D4AF37]/15 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
            <Users className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-serif font-black text-[#171513] dark:text-white">
              Mon équipe
            </h2>
            <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] leading-relaxed">
              Centralisez la sécurité de vos collaborateurs et la gestion de vos flottes de transport.
            </p>
          </div>
          <ProButton
            onClick={() => setShowCreateModal(true)}
            variant="primary"
            leftIcon={<Plus className="w-5 h-5" />}
            className="w-full min-h-[44px]"
          >
            <span>Créer mon équipe (gratuit)</span>
          </ProButton>

          {/* Bouton de simulation État 1 en bas du bloc */}
          {isTestMode && simState === 1 && (
            <div className="pt-2">
              <ProButton
                variant="secondary"
                onClick={() => ProSimulationService.setSimulationState(2)}
                leftIcon={<ArrowRight className="w-4 h-4" />}
                className="w-full"
              >
                <span>Simuler le début de la création (Passer à l'État 2)</span>
              </ProButton>
            </div>
          )}
        </div>
      ) : (
        /* Full Pro Dashboard Stack (Mise en page de haut en bas : c -> d -> e -> f -> g -> h) */
        <div className="space-y-4">
          
          {/* (c) carte équipe : logo, nom, secteur, badge */}
          <ProHeader
            business={businessAccount}
            onRequestVerification={isVerificationActive ? () => setShowVerificationModal(true) : undefined}
            onEditBusiness={() => setShowCreateModal(true)}
          />

          {/* (d) 4 jauges en grille 2x2 (Membres, Véhicules, Flottes, Zone) */}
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

          {/* (e) actions rapides en grille 2x2 : Ajouter un membre, Ajouter un véhicule, Inviter, Exporter */}
          <div className="space-y-2">
            <h4 className="text-sm font-bold text-[#171513] dark:text-white px-1">Actions rapides</h4>
            <div className="grid grid-cols-2 gap-3">
              <ProButton
                variant="secondary"
                onClick={() => {
                  if (members.length >= maxMembers) setShowPaywall(true);
                  else setShowInviteMemberModal(true);
                }}
                leftIcon={<UserPlus className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />}
                className="justify-start text-xs py-3.5 h-auto min-h-[44px]"
              >
                <span>Ajouter un membre</span>
              </ProButton>

              <ProButton
                variant="secondary"
                onClick={() => {
                  if (vehicles.length >= maxVehicles) setShowPaywall(true);
                  else setShowAddVehicleModal(true);
                }}
                leftIcon={<Car className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />}
                className="justify-start text-xs py-3.5 h-auto min-h-[44px]"
              >
                <span>Ajouter un véhicule</span>
              </ProButton>

              <ProButton
                variant="secondary"
                onClick={() => setShowInviteMemberModal(true)}
                leftIcon={<Mail className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />}
                className="justify-start text-xs py-3.5 h-auto min-h-[44px]"
              >
                <span>Inviter</span>
              </ProButton>

              <ProButton
                variant="secondary"
                onClick={() => {
                  if (effectivePlanId === 'ENTERPRISE') {
                    exportProDataToCSV(businessAccount.companyName, members, vehicles, fleets);
                  } else {
                    setShowPaywall(true);
                  }
                }}
                leftIcon={<Download className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />}
                className="justify-start text-xs py-3.5 h-auto min-h-[44px]"
              >
                <span>Exporter (CSV)</span>
              </ProButton>
            </div>
          </div>

          {/* (f) sections repliables Équipe, Véhicules, Flottes avec leur liste */}
          
          {/* Équipe */}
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

          {/* Véhicules */}
          <ProFleet
            vehicles={vehicles}
            onAddVehicle={() => {
              if (vehicles.length >= maxVehicles) setShowPaywall(true);
              else setShowAddVehicleModal(true);
            }}
            onToggleStatus={handleToggleVehicleStatus}
            onDeleteVehicle={(v) => setVehicleToDelete(v)}
          />

          {/* Flottes (section repliable) */}
          <div className="p-4 sm:p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 dark:border-[#D4AF37]/40 shadow-xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-800">
              <button
                onClick={() => setIsFleetsOpen(!isFleetsOpen)}
                className="flex items-center gap-2.5 text-left flex-1 min-w-0 cursor-pointer"
                aria-expanded={isFleetsOpen}
                aria-label="Replier ou déplier la liste des flottes"
              >
                <div className="p-2.5 rounded-2xl bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 shrink-0">
                  <Layers className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-bold text-[#171513] dark:text-white truncate">
                      Flottes d'intervention
                    </h3>
                    {isFleetsOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#57524D] dark:text-[#CBD5E1]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#57524D] dark:text-[#CBD5E1]" />
                    )}
                  </div>
                  <p className="text-[11px] text-[#57524D] dark:text-[#CBD5E1] font-mono">
                    {fleets.length} / {maxFleets} flotte(s)
                  </p>
                </div>
              </button>
            </div>

            {isFleetsOpen && (
              <div className="space-y-2.5 max-h-72 overflow-y-auto">
                {fleets.length === 0 ? (
                  <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] italic py-2 text-center">
                    Flotte principale active par défaut.
                  </p>
                ) : (
                  fleets.map(f => (
                    <div
                      key={f.id}
                      className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#121620] border border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-[#171513] dark:text-white truncate">{f.name}</h4>
                        <p className="text-[11px] text-[#57524D] dark:text-[#CBD5E1] truncate font-mono">
                          {vehicles.filter(v => v.fleetId === f.id).length} véhicule(s) assigné(s)
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                        Standard
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* (g) carte Abonnement compacte */}
          <ProSubscriptionCard 
            userPlan={simData ? { ...realUserPlan, planId: effectivePlanId } : realUserPlan} 
            onOpenPlans={onOpenPlans} 
          />

          {/* Vue d'un membre invité (État 7 simulation) */}
          {simData?.isInvitedMemberView && (
            <div className="p-4 rounded-3xl bg-amber-50 dark:bg-[#121620] border border-[#D4AF37]/40 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#8A6A12] dark:text-[#D4AF37]" />
                <span className="text-xs font-bold text-[#171513] dark:text-white">Aperçu : Vue d'un membre invité</span>
              </div>
              <ProButton 
                variant="danger"
                onClick={() => {
                  const confirm = window.confirm("Souhaitez-vous quitter cette équipe ?");
                  if (confirm) ProSimulationService.setSimulationState(1);
                }} 
                className="h-9 min-h-[44px] text-xs px-3"
              >
                Quitter l'équipe
              </ProButton>
            </div>
          )}

          {/* (h) "Passer au niveau supérieur" en bas */}
          <div className="pt-2 space-y-3">
            <h4 className="text-sm font-bold text-[#171513] dark:text-white text-center">
              Passer au niveau supérieur
            </h4>
            <div className="grid grid-cols-2 gap-3 pb-4">
              {['PRO', 'ENTERPRISE'].map((pId) => {
                const p = BUSINESS_PLANS[pId as 'PRO' | 'ENTERPRISE'];
                return (
                  <ProButton
                    key={pId}
                    variant="secondary"
                    onClick={onOpenPlans}
                    className="h-auto p-4 rounded-3xl flex-col items-start gap-1 space-y-0"
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-xs font-serif font-black text-[#8A6A12] dark:text-[#D4AF37] uppercase">
                        {p.name}
                      </span>
                      <ArrowRight className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />
                    </div>
                    <p className="text-[10px] text-[#57524D] dark:text-[#CBD5E1] leading-tight font-medium">
                      {PLAN_LIMITS[pId as 'PRO' | 'ENTERPRISE'].maxMembers} membres, {PLAN_LIMITS[pId as 'PRO' | 'ENTERPRISE'].alertRadiusKm} km
                    </p>
                  </ProButton>
                );
              })}
            </div>
          </div>

          {/* Boutons de simulation contextuels en bas de bloc */}
          {isTestMode && simState === 3 && (
            <ProButton
              variant="secondary"
              onClick={() => ProSimulationService.setSimulationState(4)}
              leftIcon={<ArrowRight className="w-4 h-4" />}
              className="w-full"
            >
              <span>Simuler l'ajout de 3 membres (Passer à l'État 4)</span>
            </ProButton>
          )}

          {isTestMode && simState === 4 && (
            <ProButton
              variant="secondary"
              onClick={() => ProSimulationService.setSimulationState(5)}
              leftIcon={<ArrowRight className="w-4 h-4" />}
              className="w-full"
            >
              <span>Simuler le choix de l'offre Pro (Passer à l'État 5)</span>
            </ProButton>
          )}

          {isTestMode && simState === 6 && (
            <ProButton
              variant="secondary"
              onClick={() => ProSimulationService.setSimulationState(7)}
              leftIcon={<ArrowRight className="w-4 h-4" />}
              className="w-full"
            >
              <span>Simuler le passage à Ultra (Passer à l'État 7)</span>
            </ProButton>
          )}

          {isTestMode && simState === 7 && (
            <ProButton
              variant="secondary"
              onClick={() => ProSimulationService.setSimulationState(1)}
              leftIcon={<RefreshCw className="w-4 h-4" />}
              className="w-full"
            >
              <span>Simuler la suppression de l'équipe (Retour à l'État 1)</span>
            </ProButton>
          )}

        </div>
      )}

      {/* ALL PRO MODALS */}
      <CreateBusinessModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onSubmit={handleCreateBusiness}
        initialData={simState === 2 ? {
          companyName: "Équipe Démo",
          sector: "Logistique",
          contactEmail: "contact_at_demo-equipe.ci",
          rccm: "non renseigné"
        } : undefined}
      />

      {isVerificationActive && (
        <ProVerificationModal
          isOpen={showVerificationModal}
          onClose={() => setShowVerificationModal(false)}
          businessId={businessAccount?.id || ''}
          businessName={businessAccount?.companyName || 'Mon Établissement Pro'}
          onSuccess={() => {
            setShowVerificationModal(false);
            loadProData();
          }}
        />
      )}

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

      <ConfirmDeleteModal
        isOpen={Boolean(vehicleToDelete)}
        title="Supprimer le véhicule"
        message={`Êtes-vous sûr de vouloir retirer le véhicule "${vehicleToDelete?.name}" de votre flotte ?`}
        onClose={() => setVehicleToDelete(null)}
        onConfirm={handleDeleteVehicleConfirm}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(memberToDelete)}
        title="Retirer le membre"
        message={`Êtes-vous sûr de vouloir retirer "${memberToDelete?.name}" (${memberToDelete?.email}) de l'équipe ?`}
        onClose={() => setMemberToDelete(null)}
        onConfirm={handleDeleteMemberConfirm}
      />

      <PaywallModal
        isOpen={showPaywall}
        onClose={() => setShowPaywall(false)}
        requiredPlan="PRO"
        onOpenPlans={() => {
          setShowPaywall(false);
          onOpenPlans();
        }}
      />
    </div>
  );
};
