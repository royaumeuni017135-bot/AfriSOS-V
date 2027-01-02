import { GPS_CONSENT_TITLE, GPS_CONSENT_POINTS, GPS_CONSENT_JOIN_INFO } from '../../shared/proGpsConsent';
import React, { useState, useEffect, useCallback } from 'react';
import { useProTextScale } from '../../hooks/useProTextScale';
import { proTextZoom } from '../../config/proTextScale';
import { 
  Building2, Car, Users, Sparkles, Plus, Settings,
  AlertCircle, WifiOff, Lock, ArrowRight, Download, Mail, UserPlus, Layers, ChevronDown, ChevronUp, RefreshCw,
  MapPin, ShieldAlert, Home, Power, KeyRound, Crown } from 'lucide-react';
import { PageHeader } from '../Navigation/PageHeader';
import { PaywallModal } from '../PaywallModal';
import { useEffectivePlan } from '../../hooks/useEffectivePlan';
import { ProTestModeBar } from '../pro/ProTestModeBar';
import { FounderTestSwitch, getFounderTestModeForPage } from '../founder/FounderTestSwitch';
import { ProButton } from '../pro/ProButton';
import { BUSINESS_PLANS, formatXof, hasFeature } from '../../config/businessPlans';
import { PLAN_DISPLAY_NAMES, PLAN_LIMITS } from '../../shared/proLimits';
import { useAuth } from '../../context/AuthContext';
import { useModuleRegistry } from '../../context/ModuleRegistryContext';
import { ProTeamMessage } from '../pro/ProTeamMessage';
import { sectorChoices, getSectorVocab } from '../../shared/businessSectors';
import { ProSimulationService, ProSimulationState } from '../../utils/proSimulation';
import { useProLanguage } from '../../context/ProLanguageContext';

import { 
  BusinessAccount, Fleet, Vehicle, BusinessMember, 
  SectorType, VehicleType, MemberRole, FleetLivePosition, FleetAlert
} from '../../types';

// Subcomponents
import { ProDashboardSkeleton } from '../pro/ProDashboardSkeleton';
import { ProHeader } from '../pro/ProHeader';
import { ProSubscriptionCard } from '../pro/ProSubscriptionCard';
import { ProInvoices } from '../pro/ProInvoices';
import { ProStats } from '../pro/ProStats';
import { ProFleet } from '../pro/ProFleet';
import { ProTeam } from '../pro/ProTeam';
import { ProMonthlyReport } from '../pro/ProMonthlyReport';
import { ProRoleSwitcher } from '../pro/ProRoleSwitcher';
import { ProSettings } from '../pro/ProSettings';
import { ProMapTab } from '../pro/ProMapTab';
import { ProOffersTab } from '../pro/ProOffersTab';
import { ProAlertsTab } from '../pro/ProAlertsTab';
import { ProVerificationModal } from '../pro/ProVerificationModal';
import { 
  CreateBusinessModal, 
  AddVehicleModal, 
  InviteMemberModal, 
  ConfirmDeleteModal 
} from '../pro/ProModals';

// Services
import { 
  fetchProWorkspaceFirestore,
  fetchBusinessAccountFirestore, 
  createBusinessAccountFirestore, 
  joinBusinessTeamFirestore,
  requestVerificationFirestore, 
  fetchVehiclesFirestore, 
  addVehicleFirestore, 
  toggleVehicleStatusFirestore, 
  assignVehicleDriverFirestore,
  deleteVehicleFirestore, 
  fetchMembersFirestore, 
  addBusinessMemberFirestore, 
  deleteBusinessMemberFirestore, 
  fetchFleetsFirestore, 
  deleteBusinessFirestore, 
  toggleMemberDutyStatusFirestore,
  setGpsConsentFirestore,
  getLivePositionsFirestore,
  triggerFleetAlertFirestore,
  acknowledgeFleetAlertFirestore,
  closeFleetAlertFirestore,
  getStoredBusinessAccount, 
  getStoredFleets, 
  getStoredVehicles, 
  getStoredMembers,
  exportProDataToCSV
} from '../../services/proBusinessService';

export type ProWorkspaceTab = 'accueil' | 'equipe' | 'vehicules' | 'carte' | 'alertes' | 'offres' | 'reglages';

interface ProDashboardViewProps {
  onBack: () => void;
  onOpenPlans: () => void;
  /** Signalements citoyens pour la couche « zones à risque avancées » de la carte Pro. */
  incidents?: import('../../types').Incident[];
  /** Chauffeur indépendant : raccourci vers le Trajet protégé. */
  onOpenTripProtection?: () => void;
  /** Vrai quand on est déjà dans l'Espace Pro séparé (/espace-pro) : le bouton d'accès n'a plus lieu d'être. */
  standalone?: boolean;
}

export const ProDashboardView: React.FC<ProDashboardViewProps> = ({
  standalone,
  onBack,
  onOpenPlans,
  incidents,
  onOpenTripProtection
}) => {
  const { firebaseUser, user } = useAuth();
  const { t, lang } = useProLanguage();
  const proTextScale = useProTextScale();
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

  // Message visible (en bas de l'écran) : évite qu'un bouton semble « mort » quand rien n'est enregistré ou qu'une erreur arrive.
  const [notice, setNotice] = useState<string | null>(null);
  const [dismissedErr, setDismissedErr] = useState<string | null>(null);
  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(id);
  }, [notice]);
  const notifySim = () => setNotice(t("Mode test Fondateur : cette action est simulée, rien n'est enregistré.", 'Founder test mode: this action is simulated, nothing is saved.'));

  // Simulateur de secteur (Fondateur, mode test uniquement) : aucun effet sur les vraies données
  const [simSector, setSimSector] = useState<SectorType | null>(null);

  // 6-Tab Workspace Navigation
  const [activeTab, setActiveTab] = useState<ProWorkspaceTab>('accueil');

  // Business state
  const [businessAccount, setBusinessAccount] = useState<BusinessAccount | null>(null);
  const sectorVocab = getSectorVocab(businessAccount?.sector);
  const [fleets, setFleets] = useState<Fleet[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [members, setMembers] = useState<BusinessMember[]>([]);
  const [livePositions, setLivePositions] = useState<FleetLivePosition[]>([]);
  const [fleetAlerts, setFleetAlerts] = useState<FleetAlert[]>([]);
  const [realRole, setMyRole] = useState<MemberRole>('OWNER');
  // Fondateur en mode test : voir l'espace avec les yeux d'un autre rôle (affichage seulement)
  const [simRole, setSimRole] = useState<MemberRole | null>(null);
  const myRole: MemberRole = isTestMode && simRole ? simRole : realRole;
  useEffect(() => {
    // Si l'onglet courant n'existe pas pour ce rôle, retour à l'accueil
    if ((myRole === 'MEMBER' && activeTab === 'equipe') || ((myRole === 'LECTEUR' || myRole === 'FIELD_ORGANIZER') && activeTab === 'reglages') || (activeTab === 'offres' && myRole !== 'OWNER' && myRole !== 'ADMIN')) {
      setActiveTab('accueil');
    }
  }, [myRole, activeTab]);
  const [isFleetsOpen, setIsFleetsOpen] = useState(true);

  // Join team state (when user has no business yet)
  const [joinCode, setJoinCode] = useState('');
  const [joinName, setJoinName] = useState('');
  const [isJoining, setIsJoining] = useState(false);

  // Duty toggle state
  const [isSubmittingDuty, setIsSubmittingDuty] = useState(false);
  const [showGpsConsent, setShowGpsConsent] = useState(false);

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
  const effectivePlanId = simData?.effectivePlanId || businessAccount?.planId || realPlanId;
  const maxMembers = PLAN_LIMITS[effectivePlanId].maxMembers;
  const maxVehicles = PLAN_LIMITS[effectivePlanId].maxVehicles;
  const maxFleets = PLAN_LIMITS[effectivePlanId].maxFleets;
  const radiusKm = PLAN_LIMITS[effectivePlanId].alertRadiusKm;

  const canManage = myRole === 'OWNER' || myRole === 'ADMIN' || myRole === 'FIELD_ORGANIZER';
  const currentUserId = firebaseUser?.uid || user?.id;
  const myMemberRecord = members.find(
    (m) => m.userId === currentUserId || m.id === currentUserId
  );
  const isOnDuty = Boolean(myMemberRecord?.onDuty);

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
        setMyRole(simData.isInvitedMemberView ? 'MEMBER' : 'OWNER');
        setLivePositions([]);
        setFleetAlerts([]);
      } else {
        const workspace = await fetchProWorkspaceFirestore();
        if (workspace && workspace.business) {
          setBusinessAccount(workspace.business);
          setFleets(workspace.fleets || []);
          setVehicles(workspace.vehicles || []);
          setMembers(workspace.members || []);
          setFleetAlerts(workspace.alerts || []);
          setMyRole(workspace.myRole || 'MEMBER');
          const positions = await getLivePositionsFirestore(workspace.business.id);
          setLivePositions(positions);
        } else {
          const account = await fetchBusinessAccountFirestore();
          setBusinessAccount(account);

          if (account) {
            const [fetchedFleets, fetchedVehicles, fetchedMembers, positions] = await Promise.all([
              fetchFleetsFirestore(account.id),
              fetchVehiclesFirestore(account.id),
              fetchMembersFirestore(account.id),
              getLivePositionsFirestore(account.id)
            ]);

            setFleets(fetchedFleets);
            setVehicles(fetchedVehicles);
            setMembers(fetchedMembers);
            setLivePositions(positions);
          } else {
            setFleets([]);
            setVehicles([]);
            setMembers([]);
            setLivePositions([]);
            setFleetAlerts([]);
          }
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

  useEffect(() => {
    if (!simData || !simSector) return;
    setBusinessAccount((b) => (b && b.sector !== simSector ? { ...b, sector: simSector } : b));
  }, [simSector, simData, businessAccount?.sector]);

  // Handlers
  const handleCreateBusiness = async (companyName: string, sector: SectorType, contactEmail: string, rccm?: string, sectorLabel?: string, accountType: 'CHAUFFEUR' | 'ENTREPRISE' = 'ENTREPRISE', extraSectors: SectorType[] = []) => {
    try {
      const newBiz = await createBusinessAccountFirestore(companyName, sector, contactEmail, rccm, false, sectorLabel, accountType, extraSectors);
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

  const handleJoinTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setIsJoining(true);
    setError(null);
    try {
      const res = await joinBusinessTeamFirestore(
        joinCode.trim(),
        joinName.trim() || user?.name || firebaseUser?.displayName || 'Membre Équipe'
      );
      if (!res.success) {
        setError(res.errorMsg || "Code d'invitation invalide.");
        return;
      }
      setJoinCode('');
      await loadProData();
    } catch (err: any) {
      setError(err?.message || "Impossible de rejoindre l'équipe.");
    } finally {
      setIsJoining(false);
    }
  };

  const handleRequestVerification = async (rccmNumber: string) => {
    if (simData) { notifySim(); return; }
    if (!businessAccount) return;
    const updated = await requestVerificationFirestore(businessAccount.id, rccmNumber);
    if (updated) setBusinessAccount(updated);
  };

  const handleAddVehicle = async (name: string, type: VehicleType, registration?: string) => {
    if (!businessAccount) return;
    const defaultFleetId = fleets[0]?.id || `fl_${Date.now()}`;
    const res = await addVehicleFirestore(businessAccount.id, defaultFleetId, name, type, registration);
    if (!res.success) throw new Error(res.errorMsg);
    if (!simData) {
      await loadProData();
    }
  };

  const handleToggleVehicleStatus = async (vehicleId: string, currentStatus: 'ACTIF' | 'INACTIF') => {
    if (simData) { notifySim(); return; }
    if (!businessAccount) return;
    await toggleVehicleStatusFirestore(businessAccount.id, vehicleId, currentStatus);
    await loadProData();
  };

  const handleAssignVehicleDriver = async (vehicleId: string, driverMemberId: string | null) => {
    if (simData) { notifySim(); return; }
    if (!businessAccount) return;
    const res = await assignVehicleDriverFirestore(businessAccount.id, vehicleId, driverMemberId);
    if (!res.success) {
      setError(res.errorMsg || "Impossible d'assigner le chauffeur.");
      return;
    }
    await loadProData();
  };

  const handleDeleteVehicleConfirm = async () => {
    if (simData) { notifySim(); return; }
    if (!businessAccount || !vehicleToDelete) return;
    await deleteVehicleFirestore(businessAccount.id, vehicleToDelete.id);
    await loadProData();
    setVehicleToDelete(null);
  };

  const handleInviteMember = async (name: string, emailOrPhone: string, role: MemberRole) => {
    if (!businessAccount) return;
    const res = await addBusinessMemberFirestore(businessAccount.id, name, emailOrPhone, role);
    if (!res.success) throw new Error(res.errorMsg || "Limite de membres atteinte.");
    if (!simData) {
      await loadProData();
    }
  };

  const handleDeleteMemberConfirm = async () => {
    if (simData) { notifySim(); return; }
    if (!businessAccount || !memberToDelete) return;
    await deleteBusinessMemberFirestore(businessAccount.id, memberToDelete.id);
    await loadProData();
    setMemberToDelete(null);
  };

  const isReadOnly = myRole === 'LECTEUR';
  const isChauffeur = businessAccount?.accountType === 'CHAUFFEUR';
  const myGpsConsent = Boolean(myMemberRecord?.gpsConsent?.given);

  const handleGpsConsent = async (accept: boolean, thenStartDuty: boolean = false) => {
    if (!businessAccount) return;
    setShowGpsConsent(false);
    if (!simData) {
      const r = await setGpsConsentFirestore(businessAccount.id, accept);
      if (!r.success) {
        setError(r.errorMsg || "Impossible d'enregistrer votre choix.");
        return;
      }
    }
    await loadProData();
    if (thenStartDuty && !isOnDuty) await handleToggleDuty(true);
  };

  const handleToggleDuty = async (skipConsentAsk: boolean = false) => {
    if (simData) { notifySim(); return; }
    if (!businessAccount) return;
    setIsSubmittingDuty(true);
    setError(null);
    try {
      const nextDuty = !isOnDuty;
      if (nextDuty && !myGpsConsent && !skipConsentAsk && !simData) {
        // Premier service : on demande d'abord l'accord de l'employé
        setShowGpsConsent(true);
        return;
      }
      let coords: { lat: number; lng: number } | undefined;
      if (nextDuty && typeof navigator !== 'undefined' && navigator.geolocation) {
        try {
          const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
            navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 3000 });
          });
          coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        } catch {
          // Pas de GPS : on passe en service sans position (aucune fausse position)
        }
      }
      const res = await toggleMemberDutyStatusFirestore(
        businessAccount.id,
        nextDuty,
        nextDuty ? coords : undefined
      );
      if (!res.success) {
        setError(res.errorMsg || 'Impossible de changer le statut de service.');
        return;
      }
      await loadProData();
    } finally {
      setIsSubmittingDuty(false);
    }
  };

  const handleTriggerFleetAlert = async (
    type: 'SOS' | 'ACCIDENT' | 'PANNE' | 'DANGER',
    message: string
  ) => {
    if (simData) { notifySim(); return; }
    if (!businessAccount) return;
    // Vraie position de l'appareil ; sans GPS, l'alerte part sans coordonnées (jamais de fausse position)
    let alertLocation: { lat: number; lng: number } | undefined;
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 4000 });
        });
        alertLocation = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      } catch {
        /* position indisponible */
      }
    }
    const res = await triggerFleetAlertFirestore(businessAccount.id, {
      type,
      message,
      ...(alertLocation ? { location: alertLocation } : {})
    });
    if (!res.success) {
      setError(res.errorMsg || "Impossible d'envoyer l'alerte.");
      return;
    }
    await loadProData();
  };

  const handleAcknowledgeAlert = async (alertId: string) => {
    if (simData) { notifySim(); return; }
    if (!businessAccount) return;
    const res = await acknowledgeFleetAlertFirestore(businessAccount.id, alertId);
    if (!res.success) {
      setError(res.errorMsg || 'Impossible de prendre en charge cette alerte.');
      return;
    }
    await loadProData();
  };

  const handleCloseAlert = async (alertId: string, closingNote: string) => {
    if (simData) { notifySim(); return; }
    if (!businessAccount) return;
    const res = await closeFleetAlertFirestore(businessAccount.id, alertId, closingNote);
    if (!res.success) {
      setError(res.errorMsg || 'Impossible de clôturer cette alerte.');
      return;
    }
    await loadProData();
  };

  const openAlertsCount = fleetAlerts.filter((a) => a.status !== 'CLOSED').length;
  const onDutyCount = members.filter((m) => m.onDuty).length;

  // Auth check
  if (!firebaseUser && !simData) {
    return (
      <div className="w-full max-w-xl mx-auto pb-36 space-y-4 animate-in fade-in duration-200">
        <PageHeader title={t('Espace Pro', 'Pro Space')} subtitle={t('Équipe, flotte & sécurité professionnelle', 'Team, fleet & professional security')} icon={Building2} onBack={onBack} />
        <div className="p-8 text-center rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 shadow-xs space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-[#D4AF37]/15 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
            <Lock className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-serif font-black text-[#171513] dark:text-white">{t('Connectez-vous', 'Sign in')}</h2>
          <p className="text-sm text-[#57524D] dark:text-[#CBD5E1]">
            {t('Connectez-vous pour créer votre équipe, gérer vos véhicules et accéder aux statistiques professionnelles.', 'Sign in to create your team, manage your vehicles and access professional statistics.')}
          </p>
          <ProButton
            onClick={() => window.dispatchEvent(new CustomEvent('afrisos_open_auth'))}
            variant="primary"
            className="w-full h-12"
          >
            {t('Se connecter / Créer un compte', 'Sign in / Create an account')}
          </ProButton>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="pro-dashboard-root"
      data-text-scale={proTextScale}
      style={proTextScale !== 'normal' ? ({ zoom: proTextZoom(proTextScale) } as React.CSSProperties) : undefined}
      className={`w-full ${standalone ? 'max-w-5xl' : 'max-w-xl'} mx-auto pb-36 space-y-4 text-[#171513] dark:text-white animate-in fade-in duration-200`}
    >
      
      {/* (a) En-tête commun PageHeader : titre en or + petit bouton retour flèche seule */}
      <div className="contents">
        <PageHeader
          title={t('Espace Pro', 'Pro Space')}
          subtitle={t('Équipe, flotte & sécurité professionnelle', 'Team, fleet & professional security')}
          icon={Building2}
          onBack={onBack}
          className="!mb-2"
          rightAction={
            (businessAccount && activeTab !== 'reglages') || standalone ? (
              <div className="flex items-center gap-2">
              {businessAccount && activeTab !== 'reglages' && (
              <button
                onClick={() => setActiveTab('reglages')}
                className="relative before:absolute before:-inset-[7px] before:content-[''] w-[30px] h-[30px] rounded-[10px] bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 flex items-center justify-center text-[#57524D] dark:text-[#CBD5E1] hover:text-[#D4AF37] transition-all shrink-0 cursor-pointer"
                aria-label={t("Paramètres de l'équipe", 'Team settings')}
                title={t("Paramètres de l'équipe", 'Team settings')}
              >
                <Settings className="w-[14px] h-[14px]" />
              </button>
              )}
              {/* Place du carré de langue posé sur l'entête (Espace Pro séparé) */}
              {standalone && <span className="w-11 shrink-0" aria-hidden="true" />}
              </div>
            ) : null
          }
        />
        {/* Bouton Mode Test compact (visible uniquement pour le Fondateur) */}
        <FounderTestSwitch
          page="pro"
          isActive={founderTestModeEnabled}
          onToggle={handleToggleFounderTestMode}
          className="mt-2"
        />
      </div>

      {!standalone && (
        <a
          href="/espace-pro"
          data-testid="pro-open-standalone"
          className="min-h-[44px] px-4 py-2 rounded-2xl border border-[#D4AF37]/50 bg-white dark:bg-[#121620] text-[#171513] dark:text-white flex items-center justify-between gap-3 no-underline"
        >
          <span className="text-sm font-black">Ouvrir l'Espace Pro</span>
          <span className="text-[11px] text-[#57524D] dark:text-[#CBD5E1] text-right">Page à part, rapide à installer sur le téléphone</span>
        </a>
      )}

      {/* (b) Barre de mode test (UNIQUEMENT si fondateur et mode test activé) */}
      {isTestMode && (
        <ProTestModeBar 
          state={simState} 
          onSetState={ProSimulationService.setSimulationState.bind(ProSimulationService)} 
        />
      )}

      {isTestMode && <ProRoleSwitcher value={myRole} onChange={setSimRole} />}

      {isTestMode && simState !== null && (
        <details className="rounded-2xl bg-amber-50 dark:bg-[#121620] border border-[#D4AF37]/50 p-2">
          <summary className="cursor-pointer list-none min-h-[40px] flex items-center px-2 text-xs font-black text-[#171513] dark:text-white">
            🧪 Fondateur : simuler un secteur (replié)
          </summary>
          <div className="flex flex-wrap gap-1.5 p-2">
            {sectorChoices(true, null).map((o) => (
              <button
                key={o.value}
                type="button"
                onClick={() => setSimSector(o.value as SectorType)}
                aria-pressed={(simSector || businessAccount?.sector) === o.value}
                className={`px-2.5 py-1 rounded-full text-xs font-bold border cursor-pointer ${(simSector || businessAccount?.sector) === o.value ? 'bg-[#D4AF37] border-[#D4AF37] text-black' : 'border-gray-400 dark:border-gray-600 text-gray-900 dark:text-gray-100'}`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </details>
      )}

      {/* Message visible en bas de l'écran (erreur ou information) */}
      {(notice || (error && error !== dismissedErr)) && (
        <div role="status" className="fixed left-3 right-3 bottom-28 z-[70] max-w-md mx-auto p-3 rounded-2xl bg-[#171513] text-white border border-[#D4AF37]/60 text-xs font-bold shadow-lg flex items-start gap-2" data-testid="pro-toast">
          <span className="min-w-0 flex-1 break-words">{notice || error}</span>
          <button type="button" aria-label={t('Fermer', 'Close')} onClick={() => { setNotice(null); setDismissedErr(error); }} className="shrink-0 min-h-[32px] min-w-[32px] cursor-pointer">✕</button>
        </div>
      )}

      {/* Offline Banner */}
      {isOffline && !simData && (
        <div className="p-3 rounded-2xl bg-amber-100 dark:bg-amber-950/60 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-bold flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>{t('Données locales (Mode hors-ligne)', 'Local data (Offline mode)')}</span>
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
            {t('Réessayer', 'Retry')}
          </button>
        </div>
      )}

      {/* Loading Skeletons */}
      {isLoading ? (
        <ProDashboardSkeleton />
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
        /* Empty State : Statut abonnement + Créer mon équipe OU Rejoindre une équipe avec un code */
        <div className="space-y-4 animate-in slide-in-from-bottom-3 duration-300">
          <div
            data-testid="pro-plan-status-banner"
            className="p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/40 flex items-center justify-between gap-3 flex-wrap shadow-xs"
          >
            <div>
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#57524D] dark:text-[#CBD5E1] block">
                {t('Mon abonnement Pro', 'My Pro subscription')}
              </span>
              <p className="text-sm font-serif font-black text-[#171513] dark:text-white">
                {realPlanId === 'FREE'
                  ? t('Aucun abonnement payant actif (Découverte gratuit)', 'No active paid subscription (Free Discovery)')
                  : t(`Vous êtes ${PLAN_DISPLAY_NAMES[realPlanId] || realPlanId}`, `You are ${PLAN_DISPLAY_NAMES[realPlanId] || realPlanId}`)}
              </p>
              {realPlanId !== 'FREE' && realUserPlan.expiresAt && (
                <p className="text-xs text-[#8A6A12] dark:text-[#D4AF37] font-mono">
                  {t("Actif jusqu'au", 'Active until')} {new Date(realUserPlan.expiresAt).toLocaleDateString(lang === 'en' ? 'en-GB' : 'fr-FR')}
                </p>
              )}
            </div>
            <ProButton variant="secondary" onClick={onOpenPlans} className="min-h-[40px] text-xs px-3.5">
              <span>{realPlanId === 'FREE' ? t('Souscrire', 'Subscribe') : t('Gérer mon forfait', 'Manage my plan')}</span>
            </ProButton>
          </div>

          <div className="p-6 text-center rounded-3xl bg-[#0F141F] text-white border border-[#D4AF37]/40 shadow-xs space-y-5">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37] border border-[#D4AF37]/40">
              <Users className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 uppercase">
                {t('Poste de Commandement Flotte', 'Fleet Command Post')}
              </span>
              <h2 className="text-base font-serif font-black text-white">
                {t('Mon équipe & flotte professionnelle', 'My team & professional fleet')}
              </h2>
              <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] leading-relaxed">
                {t('Taxis, écoles, sociétés de gardiennage, coursiers et livraison : centralisez la sécurité de vos agents et véhicules dans un espace dédié.', 'Taxis, schools, security companies, couriers and delivery: centralize the safety of your agents and vehicles in one dedicated space.')}
              </p>
            </div>
            <ProButton
              onClick={() => setShowCreateModal(true)}
              variant="primary"
              leftIcon={<Plus className="w-5 h-5" />}
              className="w-full min-h-[44px]"
            >
              <span>{t('Créer mon équipe (gratuit)', 'Create my team (free)')}</span>
            </ProButton>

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

          {/* Rejoindre une équipe existante par code */}
          <form
            onSubmit={handleJoinTeam}
            className="p-5 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 space-y-3"
          >
            <div className="flex items-center gap-2 text-[#8A6A12] dark:text-[#D4AF37]">
              <KeyRound className="w-4 h-4" />
              <h3 className="text-xs font-bold uppercase">{t('Rejoindre une flotte existante', 'Join an existing fleet')}</h3>
            </div>
            <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">
              {t("Votre patron ou chef de terrain vous a remis un code d'équipe (ex:", 'Has your manager or field lead given you a team code (e.g.')} <span className="font-mono font-bold">AFS-PRO-XXXX</span>{t(') ? Entrez-le ci-dessous.', ')? Enter it below.')}
            </p>
            <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] border-l-2 border-[#D4AF37]/50 pl-2" data-testid="pro-join-gps-info">
              {GPS_CONSENT_JOIN_INFO}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                placeholder={t('Votre nom (ex: Kouassi Chauffeur)', 'Your name (e.g. Kouassi Driver)')}
                className="min-h-[44px] px-3.5 rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 text-xs outline-none focus:border-[#D4AF37]"
              />
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder={t('Code équipe (AFS-PRO-...)', 'Team code (AFS-PRO-...)')}
                className="min-h-[44px] px-3.5 rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-800 text-xs font-mono uppercase outline-none focus:border-[#D4AF37]"
                data-testid="pro-join-code-input"
              />
            </div>
            <ProButton
              type="submit"
              variant="secondary"
              isLoading={isJoining}
              disabled={!joinCode.trim()}
              className="w-full min-h-[44px]"
              data-testid="pro-join-team-btn"
            >
              <span>{t("Rejoindre l'équipe", 'Join the team')}</span>
            </ProButton>
          </form>
        </div>
      ) : (
        /* ESPACE FLOTTE À PART : Bandeau de commandement + 6 Onglets dédiés */
        <div className={standalone ? 'space-y-4 md:space-y-0 md:grid md:grid-cols-[200px_minmax(0,1fr)] md:gap-4 md:items-start' : 'space-y-4'} data-testid={standalone ? 'pro-native-layout' : undefined}>
          {/* Barre de 6 onglets dédiés à l'univers Flotte Pro (Espace Pro séparé : menu latéral sur grand écran, barre en bas sur téléphone) */}
          <div
            className={standalone
              ? 'fixed bottom-0 inset-x-0 z-40 flex gap-1 p-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] bg-white dark:bg-[#0F141F] border-t border-[#D4AF37]/60 md:sticky md:top-4 md:bottom-auto md:inset-x-auto md:flex-col md:rounded-2xl md:border md:pb-1.5'
              : 'p-1.5 rounded-2xl bg-white dark:bg-[#0F141F] border border-[#D4AF37]/60 grid grid-cols-4 sm:grid-cols-7 gap-1'}
            role="tablist"
            aria-label={t('Navigation Espace Flotte Pro', 'Pro Fleet Space navigation')}
            data-testid="pro-workspace-tabs"
          >
            {(
              [
                { id: 'accueil', label: t('Accueil', 'Home'), icon: Home },
                { id: 'equipe', label: t('Équipe', 'Team'), icon: Users, badge: members.length },
                { id: 'vehicules', label: (lang === 'en' ? null : getSectorVocab(businessAccount?.sector).limitsLabel) || t('Véhicules', 'Vehicles'), icon: Car, badge: vehicles.length },
                { id: 'carte', label: t('Carte', 'Map'), icon: MapPin, badge: onDutyCount },
                { id: 'alertes', label: t('Alertes', 'Alerts'), icon: ShieldAlert, badge: openAlertsCount },
                { id: 'offres', label: t('Offres', 'Plans'), icon: Crown },
                { id: 'reglages', label: t('Réglages', 'Settings'), icon: Settings }
              ] as const
            ).filter((tab) => {
              if (tab.id === 'offres' && myRole !== 'OWNER' && myRole !== 'ADMIN') return false;
              if (isChauffeur) return tab.id !== 'equipe';
              if (myRole === 'MEMBER') return tab.id !== 'equipe';
              if (myRole === 'LECTEUR' || myRole === 'FIELD_ORGANIZER') return tab.id !== 'reglages';
              return true;
            }).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`pro-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[42px] px-2 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${standalone ? 'flex-1 min-w-0 flex-col md:flex-row md:justify-start md:flex-none' : ''} ${
                    isActive
                      ? 'bg-[#D4AF37] text-[#0A0D14] shadow-xs font-black'
                      : 'text-[#171513] dark:text-[#CBD5E1] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                  {'badge' in tab && typeof tab.badge === 'number' && tab.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-xs font-mono font-black ${
                        isActive
                          ? 'bg-[#0A0D14] text-[#D4AF37]'
                          : tab.id === 'alertes'
                          ? 'bg-red-600 text-white'
                          : 'bg-black/10 dark:bg-white/15 text-[#171513] dark:text-white'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="min-w-0 space-y-4" data-testid="pro-workspace-content">
          {/* ONGLET 1 : ACCUEIL */}
          {activeTab === 'accueil' && (
            <div className="space-y-4">
              {/* Bandeau thème du secteur */}
              <div
                className="rounded-3xl p-3.5 flex items-center gap-3 border text-[#171513] dark:text-white bg-white dark:bg-[#0B1020]"
                style={{ borderColor: sectorVocab.accent, boxShadow: `inset 4px 0 0 ${sectorVocab.accent}` }}
              >
                <span className="text-2xl" aria-hidden="true">{sectorVocab.emoji}</span>
                <div className="min-w-0">
                  <p className="text-xs font-black">{businessAccount?.sector === 'Autre' && businessAccount?.sectorLabel ? businessAccount.sectorLabel : sectorVocab.label}</p>
                  <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">{sectorVocab.tagline}</p>
                </div>
              </div>

              {showGpsConsent && (
                <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/60 backdrop-blur-lg" data-testid="gps-consent-modal">
                  <div className="w-full max-w-sm rounded-3xl bg-[#0F141F] text-white border border-[#D4AF37]/40 p-5 space-y-3">
                    <p className="text-base font-bold">{GPS_CONSENT_TITLE}</p>
                    <ul className="text-sm text-gray-200 space-y-1.5 list-disc pl-5 max-h-[50vh] overflow-y-auto" data-testid="gps-consent-points">
                      {GPS_CONSENT_POINTS.map((t) => <li key={t}>{t}</li>)}
                    </ul>
                    <div className="flex flex-col gap-2">
                      <button type="button" onClick={() => handleGpsConsent(true, true)} data-testid="gps-consent-accept" className="min-h-[44px] rounded-2xl bg-[#D4AF37] text-black text-sm font-bold">
                        J'accepte
                      </button>
                      <button type="button" onClick={() => handleGpsConsent(false, true)} data-testid="gps-consent-refuse" className="min-h-[44px] rounded-2xl border border-white/20 text-sm">
                        Non merci
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Carte identité de l'entreprise */}
              <ProHeader
                business={businessAccount}
                onRequestVerification={isVerificationActive ? () => setShowVerificationModal(true) : undefined}
                onEditBusiness={() => setShowCreateModal(true)}
              />

              {/* Poste de service rapide (En service / Hors service + SOS Flotte) */}
              <div className="p-4 rounded-3xl bg-[#0F141F] text-white border border-[#D4AF37]/40 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-3 h-3 rounded-full ${
                        isOnDuty ? 'bg-emerald-400 animate-pulse' : 'bg-gray-500'
                      }`}
                    />
                    <div>
                      <p className="text-xs font-bold text-white">
                        {t('Mon service', 'My duty')} :{' '}
                        <span className={isOnDuty ? 'text-emerald-400' : 'text-gray-400'}>
                          {isOnDuty ? t('EN SERVICE', 'ON DUTY') : t('HORS SERVICE', 'OFF DUTY')}
                        </span>
                      </p>
                      <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">
                        {t(`${onDutyCount} agent(s) en service • ${openAlertsCount} alerte(s) ouverte(s)`, `${onDutyCount} agent(s) on duty • ${openAlertsCount} open alert(s)`)}
                      </p>
                      {myGpsConsent && !simData && (
                        <button type="button" onClick={() => handleGpsConsent(false)} data-testid="gps-consent-withdraw" className="min-h-[44px] text-xs underline text-gray-300">
                          {t('Retirer mon accord GPS', 'Withdraw my GPS consent')}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {!isReadOnly && (<ProButton
                      variant={isOnDuty ? 'secondary' : 'primary'}
                      onClick={() => handleToggleDuty()}
                      isLoading={isSubmittingDuty}
                      leftIcon={<Power className="w-3.5 h-3.5" />}
                      className="min-h-[40px] text-xs px-3"
                      data-testid="pro-home-duty-toggle-btn"
                    >
                      <span>{isOnDuty ? t('Passer Hors service', 'Go off duty') : t('Prendre mon service', 'Go on duty')}</span>
                    </ProButton>)}
                    {!isReadOnly && (<ProButton
                      variant="danger"
                      onClick={() => setActiveTab('alertes')}
                      leftIcon={<ShieldAlert className="w-3.5 h-3.5" />}
                      className="min-h-[40px] text-xs px-3"
                      data-testid="pro-home-sos-btn"
                    >
                      <span>{t('SOS Flotte', 'Fleet SOS')}</span>
                    </ProButton>)}
                  </div>
                </div>
              </div>

              {/* Rapport mensuel : propriétaire et administrateur */}
              {!isChauffeur && (myRole === 'OWNER' || myRole === 'ADMIN') && (
                <ProMonthlyReport
                  companyName={businessAccount.companyName}
                  alerts={fleetAlerts}
                  members={members}
                  vehicles={vehicles}
                />
              )}

              {/* Chauffeur indépendant : ses outils */}
              {isChauffeur && (
                <div className="p-4 rounded-3xl bg-white dark:bg-[#0F141F] border border-[#D4AF37]/40 space-y-3" data-testid="chauffeur-home-card">
                  <p className="text-sm font-bold text-[#171513] dark:text-white">{t('Mon espace chauffeur', 'My driver space')}</p>
                  <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">
                    {vehicles.length > 0 ? t(`${vehicles.length} véhicule(s) enregistré(s).`, `${vehicles.length} vehicle(s) registered.`) : t('Ajoutez votre véhicule dans l’onglet Véhicules.', 'Add your vehicle in the Vehicles tab.')}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setActiveTab('alertes')} className="min-h-[44px] rounded-2xl bg-red-600 text-white text-xs font-black" data-testid="chauffeur-sos">{t('SOS en un geste', 'One-tap SOS')}</button>
                    {onOpenTripProtection && (
                      <button type="button" onClick={onOpenTripProtection} className="min-h-[44px] rounded-2xl border border-[#D4AF37] text-[#171513] dark:text-white text-xs font-black" data-testid="chauffeur-trip">{t('Trajet protégé', 'Protected trip')}</button>
                    )}
                  </div>
                </div>
              )}

              {/* Agent : sa fiche du jour */}
              {myRole === 'MEMBER' && (
                <div className="p-4 rounded-3xl bg-white dark:bg-[#0F141F] border border-[#D4AF37]/40 space-y-1" data-testid="agent-home-card">
                  <p className="text-sm font-bold text-[#171513] dark:text-white">{t('Ma journée', 'My day')}</p>
                  <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">
                    {myMemberRecord?.assignedVehicleName ? t(`Mon véhicule : ${myMemberRecord.assignedVehicleName}`, `My vehicle: ${myMemberRecord.assignedVehicleName}`) : t('Aucun véhicule ne vous est attribué.', 'No vehicle is assigned to you.')}
                  </p>
                  <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">
                    {myGpsConsent ? t('Position partagée seulement quand je suis en service.', 'Location shared only while on duty.') : t('Position non partagée (accord GPS non donné).', 'Location not shared (GPS consent not given).')}
                  </p>
                </div>
              )}

              {/* Lecteur : bandeau lecture seule */}
              {myRole === 'LECTEUR' && (
                <div className="p-3 rounded-2xl bg-gray-100 dark:bg-[#121620] text-xs text-[#171513] dark:text-white" data-testid="reader-home-note">
                  {t('Vous consultez cet espace en lecture seule.', 'You are viewing this space in read-only mode.')}
                </div>
              )}

              {/* Chef de terrain : priorité aux agents en service et alertes */}
              {myRole === 'FIELD_ORGANIZER' && (
                <button type="button" onClick={() => setActiveTab('carte')} data-testid="field-home-card"
                  className="w-full text-left p-4 rounded-3xl bg-white dark:bg-[#0F141F] border border-[#D4AF37]/40 min-h-[44px]">
                  <p className="text-sm font-bold text-[#171513] dark:text-white">{t('Terrain maintenant', 'Field now')}</p>
                  <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">{t(`${onDutyCount} agent(s) en service • ${openAlertsCount} alerte(s) ouverte(s). Ouvrir la carte.`, `${onDutyCount} agent(s) on duty • ${openAlertsCount} open alert(s). Open the map.`)}</p>
                </button>
              )}

              {/* 4 jauges en grille 2x2 (Membres, Véhicules, Flottes, Alertes Flotte) */}
              {myRole !== 'MEMBER' && !isChauffeur && (<ProStats
                vehiclesCount={vehicles.length}
                maxVehicles={maxVehicles}
                membersCount={members.length}
                maxMembers={maxMembers}
                fleetsCount={fleets.length}
                maxFleets={maxFleets}
                alertsInRadiusCount={openAlertsCount}
                radiusKm={radiusKm}
              />)}

              {/* Actions rapides en grille 2x2 (propriétaire et administrateur) */}
              {!isChauffeur && (myRole === 'OWNER' || myRole === 'ADMIN') && (<div className="space-y-2">
                <h4 className="text-sm font-bold text-[#171513] dark:text-white px-1">{t('Actions rapides', 'Quick actions')}</h4>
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
                    <span>{t('Ajouter un membre', 'Add a member')}</span>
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
                    <span>{sectorVocab.addUnit}</span>
                  </ProButton>

                  <ProButton
                    variant="secondary"
                    onClick={() => setShowInviteMemberModal(true)}
                    leftIcon={<Mail className="w-4 h-4 text-[#8A6A12] dark:text-[#D4AF37]" />}
                    className="justify-start text-xs py-3.5 h-auto min-h-[44px]"
                  >
                    <span>{t('Inviter', 'Invite')}</span>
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
                    <span>{t('Exporter (CSV)', 'Export (CSV)')}</span>
                  </ProButton>
                </div>
              </div>)}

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

              {/* Boutons de simulation contextuels (Fondateur uniquement) */}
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

          {/* ONGLET 2 : ÉQUIPE */}
          {activeTab === 'equipe' && (
            <div className="space-y-4">
            <ProTeamMessage
              businessId={businessAccount.id}
              canSend={myRole === 'OWNER' || myRole === 'ADMIN'}
              simulated={!!simData}
              memberCount={members.length}
            />
            <ProTeam
                sector={businessAccount?.sector}
              members={members}
              maxMembers={maxMembers}
              currentPlanId={effectivePlanId}
              inviteCode={businessAccount.inviteCode}
              canManage={canManage}
              onInviteMember={() => {
                if (members.length >= maxMembers) setShowPaywall(true);
                else setShowInviteMemberModal(true);
              }}
              onDeleteMember={(m) => setMemberToDelete(m)}
              onOpenPlans={onOpenPlans}
            />
            </div>
          )}

          {/* ONGLET 3 : VÉHICULES */}
          {activeTab === 'vehicules' && (
            <div className="space-y-4">
              <ProFleet
                sector={businessAccount?.sector}
                vehicles={vehicles}
                members={members}
                canManage={canManage}
                onAddVehicle={() => {
                  if (vehicles.length >= maxVehicles) setShowPaywall(true);
                  else setShowAddVehicleModal(true);
                }}
                onToggleStatus={handleToggleVehicleStatus}
                onAssignDriver={handleAssignVehicleDriver}
                onDeleteVehicle={(v) => setVehicleToDelete(v)}
              />

              {/* Flottes d'intervention */}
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
                      <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] font-mono">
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
                            <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] truncate font-mono">
                              {vehicles.filter(v => v.fleetId === f.id).length} véhicule(s) assigné(s)
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                            Standard
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ONGLET 4 : CARTE */}
          {activeTab === 'carte' && (
            <ProMapTab
              positions={livePositions}
              alerts={fleetAlerts}
              riskIncidents={hasFeature(effectivePlanId, 'canAccessAdvancedZones') ? incidents : undefined}
              liveIncidents={standalone ? incidents : undefined}
              radiusKm={radiusKm}
              myRole={myRole}
              isOnDuty={isOnDuty}
              isSubmittingDuty={isSubmittingDuty}
              onToggleDuty={handleToggleDuty}
              onRefresh={loadProData}
            />
          )}

          {/* ONGLET : OFFRES */}
          {activeTab === 'offres' && (
            <ProOffersTab businessId={businessAccount?.id} currentPlanId={effectivePlanId} canBuy={myRole === 'OWNER' || myRole === 'ADMIN'} onOpenPlans={onOpenPlans} />
          )}

          {/* ONGLET 5 : ALERTES */}
          {activeTab === 'alertes' && (
            <ProAlertsTab
              alerts={fleetAlerts}
              myRole={myRole}
              currentUserId={currentUserId}
              onTriggerAlert={handleTriggerFleetAlert}
              onAcknowledgeAlert={handleAcknowledgeAlert}
              onCloseAlert={handleCloseAlert}
            />
          )}

          {/* ONGLET 6 : RÉGLAGES */}
          {activeTab === 'reglages' && (
            <div className="space-y-4">
              {/* Carte Abonnement compacte */}
              <ProSubscriptionCard 
                userPlan={simData ? { ...realUserPlan, planId: effectivePlanId } : realUserPlan} 
                onOpenPlans={onOpenPlans} 
                canRenew={myRole === 'OWNER' && !simData}
                onRenewed={() => { void loadProData(); }}
              />

              {myRole === 'OWNER' && !simData && <ProInvoices />}

              {/* Passer au niveau supérieur */}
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
                        <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] leading-tight font-medium">
                          {PLAN_LIMITS[pId as 'PRO' | 'ENTERPRISE'].maxMembers} membres, {PLAN_LIMITS[pId as 'PRO' | 'ENTERPRISE'].alertRadiusKm} km
                        </p>
                      </ProButton>
                    );
                  })}
                </div>
              </div>
            <ProSettings 
              business={businessAccount}
              members={members}
              vehiclesCount={vehicles.length}
              fleetsCount={fleets.length}
              onBack={() => setActiveTab('accueil')}
              onRefresh={loadProData}
              onOpenPlans={onOpenPlans}
              onRequestVerification={isVerificationActive ? () => setShowVerificationModal(true) : undefined}
              onExportCSV={() => exportProDataToCSV(businessAccount.companyName, members, vehicles, fleets)}
              isSimulated={Boolean(simData)}
              isGuestView={simData?.isInvitedMemberView}
            />
            </div>
          )}
          </div>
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
        sector={businessAccount?.sector}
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
        title={t('Supprimer le véhicule', 'Delete the vehicle')}
        message={t(
          `Êtes-vous sûr de vouloir retirer le véhicule "${vehicleToDelete?.name}" de votre flotte ?`,
          `Are you sure you want to remove the vehicle "${vehicleToDelete?.name}" from your fleet?`
        )}
        onClose={() => setVehicleToDelete(null)}
        onConfirm={handleDeleteVehicleConfirm}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(memberToDelete)}
        title={t('Retirer le membre', 'Remove the member')}
        message={t(
          `Êtes-vous sûr de vouloir retirer "${memberToDelete?.name}" (${memberToDelete?.email}) de l'équipe ?`,
          `Are you sure you want to remove "${memberToDelete?.name}" (${memberToDelete?.email}) from the team?`
        )}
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
