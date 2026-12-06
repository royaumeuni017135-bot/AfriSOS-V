import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, 
  Shield, 
  UserPlus, 
  Settings, 
  Bell, 
  Lock, 
  Heart, 
  MessageSquare,
  CheckCircle2, 
  AlertCircle, 
  ArrowUpRight, 
  Sparkles, 
  Check, 
  Crown, 
  Zap, 
  Gift, 
  Wallet,
  ArrowLeft,
  ShieldAlert,
  Clock,
  CheckSquare,
  PlusCircle,
  AlertTriangle,
  Phone,
  MapPin,
  Play,
  Square,
  Compass,
  ChevronRight,
  ChevronDown,
  Info,
  X,
  Mail,
  UserCheck,
  Award
} from 'lucide-react';
import { useFamilyCircle } from '../../hooks/useFamilyCircle';
import { FamilySettingsModal } from '../Family/FamilySettingsModal';
import { FamilyPlansModal } from '../Family/FamilyPlansModal';
import { FAMILY_PLANS, subscribeFamilyPlans, FamilyPlanInfo } from '../../config/familyPlans';
import { SOSRepository } from '../../repositories/SOSRepository';
import { ProtectedTripRepository } from '../../repositories/ProtectedTripRepository';
import { SOSEmergencyType, SOSAlertData, ProtectedTrip, FamilyMember, FamilyInvitation, FamilyPermissions, FamilyRole, FamilyCircle } from '../../types';
import { useSubFeature } from '../../context/ModuleRegistryContext';
import { useAuth } from '../../context/AuthContext';
import { FounderSandboxService, FamilyCitizenTestModeState } from '../../utils/founderSandbox';
import { FounderTestSwitch, getFounderTestModeForPage } from '../founder/FounderTestSwitch';
import { FOUNDER_EMAIL } from '../../config/founder';
import { PageHeader } from '../Navigation/PageHeader';
import { useEffectivePlan } from '../../hooks/useEffectivePlan';
import { assertEmailVerifiedForAction } from '../../utils/emailVerificationGuard';
import { OfferConfirmModal } from '../OfferConfirmModal';
import { payOfferWithSaspay } from '../../services/offerCheckout';
import { ElderCheckinCard } from '../Family/ElderCheckinCard';
import { useEntitlement } from '../../hooks/useEntitlement';
import { ActivePassBanner } from '../common/ActivePassBanner';
import { FamilyNotificationsButton } from '../Family/FamilyNotificationsButton';
import { priceWithFees } from '../../config/securityPacks';


interface FamilyDashboardViewProps {
  currentUser: { uid?: string; id?: string; name: string; email: string; phone?: string };
  onBack: () => void;
}

export const FamilyDashboardView: React.FC<FamilyDashboardViewProps> = ({ currentUser, onBack }) => {
  const { firebaseUser, user: authUser } = useAuth();
  const ainesPass = useEntitlement('aines');
  const isFounder = FounderSandboxService.isFounder(authUser || currentUser, firebaseUser);
  const [founderTestModeEnabled, setFounderTestModeEnabled] = useState(() => getFounderTestModeForPage('family'));

  const handleToggleFounderTestMode = (enabled: boolean) => {
    setFounderTestModeEnabled(enabled);
    if (!enabled) {
      handleResetAndExitFamilyTestMode();
    }
  };

  const isTestMode = isFounder && founderTestModeEnabled;

  const {
    circle: realCircle,
    pendingInvitations,
    trialInfo,
    loading,
    error,
    createCircle,
    inviteMember,
    acceptInvitation,
    joinByCode,
    removeMember,
    updatePermissions,
    updatePlan,
    purchasePlanWithWallet,
    startFreeTrial,
    broadcastSos,
    updateRole,
    leaveCircle,
    refreshCircle
  } = useFamilyCircle(currentUser);

  const [familyPlansMap, setFamilyPlansMap] = useState<Record<'FREE' | 'PLUS' | 'PRO' | 'MAX', FamilyPlanInfo>>(() => ({ ...FAMILY_PLANS }));

  useEffect(() => {
    const unsub = subscribeFamilyPlans((plans) => {
      setFamilyPlansMap({ ...plans });
    });
    return () => unsub();
  }, []);

  // Sub-feature hooks
  const membersSub = useSubFeature('family_members');
  const liveTrackingSub = useSubFeature('family_live_tracking');

  // Family Citizen Test Mode State (Sandbox)
  const [familyTestMode, setFamilyTestMode] = useState<FamilyCitizenTestModeState>(() => FounderSandboxService.getFamilyCitizenTestMode());
  const { planId: effectivePlanId, isSimulated, realPlanId, clearSimulatedPlan, setSimulatedPlan } = useEffectivePlan();


  // Expanded panel state: 'none' | 'sos' | 'localisation' | 'trips' | 'alerts' | 'members' | 'billing'
  const [activePanel, setActivePanel] = useState<'none' | 'sos' | 'localisation' | 'trips' | 'alerts' | 'members' | 'billing'>('none');

  // Input states
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [newCircleName, setNewCircleName] = useState('');
  const [newCircleDesc, setNewCircleDesc] = useState('');
  const [creating, setCreating] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joiningByCode, setJoiningByCode] = useState(false);
  const [acceptingInvId, setAcceptingInvId] = useState<string | null>(null);
  const [startingTrial, setStartingTrial] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviting, setInviting] = useState(false);
  
  // Billing cycle toggle: 'monthly' | 'yearly'
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly');
  const [updatingPlan, setUpdatingPlan] = useState<string | null>(null);
  const [pendingPlan, setPendingPlan] = useState<'PLUS' | 'PRO' | 'MAX' | null>(null);
  const [showFamilyPlansModal, setShowFamilyPlansModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [panelErrorMessage, setPanelErrorMessage] = useState<string | null>(null);

  // Real data state
  const [realMyActiveSOS, setRealMyActiveSOS] = useState<SOSAlertData | null>(null);
  const [myActiveTrip, setMyActiveTrip] = useState<ProtectedTrip | null>(null);

  const userId = currentUser.uid || currentUser.id || '';

  // Handlers for Family Citizen Test Mode
  const handleStartOrRestartFamilyTestMode = () => {
    const initialTestState: FamilyCitizenTestModeState = {
      active: true,
      step: 1,
      circleCreated: false,
      inviteSent: false,
      inviteAccepted: false,
      sosTriggered: false
    };
    setFamilyTestMode(initialTestState);
    FounderSandboxService.saveFamilyCitizenTestMode(initialTestState);
    setSuccessMessage('🧪 Mode Test Citoyen Family activé — Départ à l\'État 1 (Aucun cercle créé).');
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const handleResetAndExitFamilyTestMode = () => {
    const resetState: FamilyCitizenTestModeState = {
      active: false,
      step: 1,
      circleCreated: false,
      inviteSent: false,
      inviteAccepted: false,
      sosTriggered: false
    };
    setFamilyTestMode(resetState);
    FounderSandboxService.resetFamilyCitizenTestMode();
    setSuccessMessage('🧪 Mode test Family réinitialisé et quitté.');
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  const handleAdvanceFamilyTestStep = (targetStep: 1 | 2 | 3 | 4 | 5) => {
    const nextState: FamilyCitizenTestModeState = {
      active: true,
      step: targetStep,
      circleCreated: targetStep >= 2,
      inviteSent: targetStep >= 3,
      inviteAccepted: targetStep >= 4,
      sosTriggered: targetStep === 5
    };
    setFamilyTestMode(nextState);
    FounderSandboxService.saveFamilyCitizenTestMode(nextState);

    let msg = '';
    switch (targetStep) {
      case 2:
        msg = '⚡ [MODE TEST] Famille "Famille Kouassi" créée ! Passage à l\'État 2.';
        break;
      case 3:
        msg = '⚡ [MODE TEST] Invitation envoyée à aya.kouassi_at_afrisos.org ! Passage à l\'État 3.';
        break;
      case 4:
        msg = '⚡ [MODE TEST] Invitation acceptée par le proche ! 2 membres actifs (État 4).';
        break;
      case 5:
        msg = '🚨 [MODE TEST] SOS Familial déclenché par Aya Kouassi ! Alerte active (État 5).';
        break;
      default:
        msg = '⚡ [MODE TEST] Réinitialisation à l\'État 1.';
    }
    setSuccessMessage(msg);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  // Simulated Family Circle for Sandbox Mode
  const simulatedFamilyCircle: FamilyCircle | null = useMemo(() => {
    if (!familyTestMode.active || familyTestMode.step < 2) return null;

    const ownerMember: FamilyMember = {
      id: `mem_founder_${userId || 'primary'}`,
      userId: userId || 'usr_founder',
      circleId: 'circle_test_kouassi',
      name: currentUser.name || 'Fondateur Suprême',
      email: currentUser.email || FOUNDER_EMAIL,
      phone: currentUser.phone || '+225 07 00 00 00 00',
      role: 'OWNER',
      status: 'ACTIVE',
      permissions: {
        locationOnSos: true,
        locationOnActiveRoute: true,
        emergencyAlerts: true,
        routeAlerts: true
      },
      joinedAt: new Date(Date.now() - 3600000).toISOString()
    };

    const ayaMember: FamilyMember = {
      id: 'mem_aya_kouassi',
      userId: 'usr_aya_kouassi',
      circleId: 'circle_test_kouassi',
      name: 'Aya Kouassi',
      email: 'aya.kouassi_at_afrisos.org',
      phone: '+225 07 12 34 56 78',
      role: 'MEMBER',
      status: 'ACTIVE',
      permissions: {
        locationOnSos: true,
        locationOnActiveRoute: true,
        emergencyAlerts: true,
        routeAlerts: true
      },
      joinedAt: new Date().toISOString()
    };

    const members = familyTestMode.step >= 4 ? [ownerMember, ayaMember] : [ownerMember];
    const invitations: FamilyInvitation[] = familyTestMode.step === 3 ? [
      {
        id: 'inv_aya_test',
        circleId: 'circle_test_kouassi',
        circleName: 'Famille Kouassi',
        invitedEmail: 'aya.kouassi_at_afrisos.org',
        invitedBy: currentUser.name || 'Fondateur Suprême',
        status: 'PENDING',
        createdAt: '2026-01-01T00:00:00.000Z',
        expiresAt: '2026-01-06T00:00:00.000Z'
      }
    ] : [];

    return {
      id: 'circle_test_kouassi',
      name: 'Famille Kouassi',
      description: 'Cercle familial de test sécurisé — Mode Test Citoyen',
      code: 'KOUASSI-2026',
      ownerId: userId || 'usr_founder',
      plan: 'PRO',
      memberIds: members.map(m => m.userId),
      members,
      invitations,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z'
    };
  }, [familyTestMode.active, familyTestMode.step, currentUser.name, currentUser.email, userId]);

  // Simulated SOS for Step 5
  const simulatedSOSAlert: SOSAlertData = useMemo(() => ({
    id: 'sos_fam_test_001',
    userId: 'usr_aya_kouassi',
    userName: 'Aya Kouassi',
    userPhone: '+225 07 12 34 56 78',
    city: 'Abidjan',
    emergencyType: 'MEDICAL' as SOSEmergencyType,
    status: 'ACTIVE',
    location: {
      lat: 5.359952,
      lng: -4.008256,
      accuracy: 10,
      addressName: 'Cocody Riviera Palmeraie (près du carrefour Guiraud), Abidjan'
    },
    locationAvailable: true,
    timestamp: '2026-01-01T00:00:00.000Z',
    batteryLevel: 82,
    batteryCharging: false,
    batteryAvailable: true,
    networkStatus: 'online',
    syncedToCloud: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    emergencyContactsNotified: [currentUser.name || 'Fondateur Suprême', 'Aya Kouassi']
  }), [currentUser.name]);

  // Effective state bindings (Priority given to Test Mode when active)
  const circle = (isTestMode && familyTestMode.active) ? simulatedFamilyCircle : realCircle;
  const myActiveSOS = (isTestMode && familyTestMode.active)
    ? (familyTestMode.step === 5 ? simulatedSOSAlert : null)
    : realMyActiveSOS;

  const simulatedInvitations = (isTestMode && familyTestMode.active)
    ? (familyTestMode.step === 3 && simulatedFamilyCircle?.invitations
        ? simulatedFamilyCircle.invitations
        : [])
    : [];

  const simulatedAlerts = (isTestMode && familyTestMode.active)
    ? (familyTestMode.step === 5
        ? [
            { id: 'sos_alert_now', text: '🚨 SOS Médical déclenché par Aya Kouassi (Cocody Riviera Palmeraie)', time: "À l'instant", type: 'sos' as const },
            { id: 'invite_ok', text: 'Aya Kouassi a rejoint votre cercle familial.', time: '5 min', type: 'system' as const }
          ]
        : familyTestMode.step === 4
        ? [
            { id: 'invite_ok', text: 'Aya Kouassi a rejoint votre cercle familial.', time: "À l'instant", type: 'system' as const },
            { id: 'trip_ok', text: 'Aya Kouassi a démarré un trajet sécurisé vers Riviera 2.', time: '2 min', type: 'trip' as const }
          ]
        : familyTestMode.step === 3
        ? [
            { id: 'invite_sent', text: 'Invitation envoyée avec succès à aya.kouassi_at_afrisos.org', time: "À l'instant", type: 'system' as const }
          ]
        : familyTestMode.step === 2
        ? [
            { id: 'circle_init', text: 'Votre cercle familial "Famille Kouassi" a été initialisé.', time: "À l'instant", type: 'system' as const }
          ]
        : [
            { id: '1', text: "Bienvenue dans l'espace sécurisé AfriSOS Family !", time: "10 min", type: 'system' as const }
          ])
    : [];

  const circleId = circle?.id;

  // Load active states safely without re-render loop
  useEffect(() => {
    if (!userId) return;

    const sos = SOSRepository.getActiveSOS();
    setRealMyActiveSOS(prev => (prev?.id === sos?.id && prev?.status === sos?.status ? prev : sos));

    const trip = ProtectedTripRepository.getActiveTrip();
    setMyActiveTrip(prev => (prev?.id === trip?.id && prev?.status === trip?.status ? prev : trip));
  }, [userId, circleId, activePanel]);

  // Periodic polling to keep states fresh safely
  useEffect(() => {
    const interval = setInterval(() => {
      const sos = SOSRepository.getActiveSOS();
      setRealMyActiveSOS(prev => (prev?.id === sos?.id && prev?.status === sos?.status ? prev : sos));

      const trip = ProtectedTripRepository.getActiveTrip();
      setMyActiveTrip(prev => (prev?.id === trip?.id && prev?.status === trip?.status ? prev : trip));
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  const effectivePendingInvitations = (isTestMode && familyTestMode.active)
    ? simulatedInvitations
    : pendingInvitations;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assertEmailVerifiedForAction()) return;
    const cleanName = newCircleName.trim();
    const cleanDesc = newCircleDesc.trim();
    if (!cleanName || cleanName.length < 2) {
      setPanelErrorMessage('Le nom de famille doit contenir au moins 2 caractères.');
      return;
    }
    setCreating(true);
    setPanelErrorMessage(null);
    try {
      const newCircle = await createCircle(cleanName, cleanDesc);
      setNewCircleName('');
      setNewCircleDesc('');
      setSuccessMessage(`Votre cercle familial "${newCircle.name}" a été créé avec succès !`);
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err: any) {
      setPanelErrorMessage(err.message || 'Erreur lors de la création de la famille');
    } finally {
      setCreating(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assertEmailVerifiedForAction()) return;
    if (!inviteEmail.trim()) return;
    setInviting(true);
    setPanelErrorMessage(null);
    try {
      await inviteMember(inviteEmail.toLowerCase().trim());
      setInviteEmail('');
      setSuccessMessage(`Invitation envoyée avec succès à ${inviteEmail} !`);
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      setPanelErrorMessage(err.message || "Erreur d'invitation");
    } finally {
      setInviting(false);
    }
  };

  const handleAcceptInvitation = async (inv: FamilyInvitation) => {
    if (!assertEmailVerifiedForAction()) return;
    if (isTestMode && familyTestMode.active) {
      handleAdvanceFamilyTestStep(4);
      return;
    }
    setPanelErrorMessage(null);
    setAcceptingInvId(inv.id);
    try {
      await acceptInvitation(inv.circleId, inv.id);
      setSuccessMessage(`Félicitations ! Vous avez rejoint le cercle : ${inv.circleName}`);
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      setPanelErrorMessage(err.message || "Erreur lors de l'acceptation de l'invitation");
    } finally {
      setAcceptingInvId(null);
    }
  };

  const handleJoinByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assertEmailVerifiedForAction()) return;
    const cleanCode = joinCodeInput.trim().toUpperCase();
    if (!cleanCode) return;
    setJoiningByCode(true);
    setPanelErrorMessage(null);
    try {
      await joinByCode(cleanCode);
      setJoinCodeInput('');
      setSuccessMessage('Vous avez rejoint le cercle familial avec succès !');
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      setPanelErrorMessage(err.message || 'Code de cercle invalide ou expiré.');
    } finally {
      setJoiningByCode(false);
    }
  };

  const handleTogglePermission = async (memberId: string, field: keyof FamilyPermissions) => {
    if (!assertEmailVerifiedForAction()) return;
    if (!circle) return;
    const member = circle.members.find(m => m.userId === memberId);
    if (!member) return;

    const updatedPermissions = {
      ...member.permissions,
      [field]: !member.permissions[field]
    };

    try {
      await updatePermissions(memberId, updatedPermissions);
      setSuccessMessage('Permissions mises à jour !');
      setTimeout(() => setSuccessMessage(null), 2500);
    } catch (err: any) {
      setPanelErrorMessage(err.message);
    }
  };

  const handleUpdateRole = async (memberId: string, currentRole: 'ADMIN' | 'MEMBER') => {
    if (!assertEmailVerifiedForAction()) return;
    if (!circle) return;
    const nextRole = currentRole === 'ADMIN' ? 'MEMBER' as const : 'ADMIN' as const;
    try {
      await updateRole(memberId, nextRole);
      setSuccessMessage(`Rôle de l'utilisateur changé en ${nextRole} !`);
      setTimeout(() => setSuccessMessage(null), 2500);
    } catch (err: any) {
      setPanelErrorMessage(err.message);
    }
  };

  const handleKickMember = async (memberId: string) => {
    if (!assertEmailVerifiedForAction()) return;
    if (!confirm('Voulez-vous vraiment retirer ce membre du cercle ?')) return;
    try {
      await removeMember(memberId);
      setSuccessMessage('Membre retiré du cercle avec succès.');
      setTimeout(() => setSuccessMessage(null), 3000);
    } catch (err: any) {
      setPanelErrorMessage(err.message);
    }
  };

  const handleLeaveCircle = async () => {
    if (!assertEmailVerifiedForAction()) return;
    if (!confirm('Voulez-vous vraiment quitter ce cercle familial ?')) return;
    try {
      await leaveCircle();
      setSuccessMessage('Vous avez quitté le cercle familial.');
      setTimeout(() => {
        setSuccessMessage(null);
      }, 1500);
    } catch (err: any) {
      setPanelErrorMessage(err.message);
    }
  };

  const handleTriggerFamilySOS = async (type: SOSEmergencyType) => {
    try {
      const payload = {
        emergencyType: type,
        cityPreset: {
          id: 'abidjan',
          name: 'Abidjan',
          country: "Côte d'Ivoire",
          flag: '🇨🇮',
          lat: 5.3489,
          lng: -4.0271,
          zoom: 12,
          districts: ['Cocody', 'Plateau', 'Marcory']
        },
        locationData: {
          lat: 5.3489,
          lng: -4.0271,
          accuracy: 12,
          locationAvailable: true,
          addressName: 'Position d\'urgence partagée'
        },
        deviceStatus: {
          batteryLevel: 0.88,
          batteryCharging: false,
          batteryAvailable: true,
          networkStatus: 'online' as const
        },
        emergencyContactsNotified: circle ? circle.members.map(m => m.name) : []
      };

      const sos = await SOSRepository.triggerSOS(payload);
      setRealMyActiveSOS(sos);
      if (realCircle && !(isTestMode && familyTestMode.active)) {
        try {
          await broadcastSos('TRIGGER', {
            emergencyType: type,
            location: {
              lat: sos.location?.lat ?? 0,
              lng: sos.location?.lng ?? 0,
              addressName: sos.location?.addressName
            },
            batteryLevel: sos.batteryLevel
          });
        } catch {
          // Do not block local SOS if network broadcast fails
        }
      }
      setSuccessMessage('🔴 ALERTE SOS FAMILIALE DÉCLENCHÉE ! Vos proches ont été notifiés.');
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err: any) {
      setPanelErrorMessage(err.message);
    }
  };

  const handleResolveFamilySOS = async () => {
    if (!realMyActiveSOS) return;
    try {
      await SOSRepository.resolveSOS(realMyActiveSOS.id, 'SOS familial clôturé en sécurité par l\'utilisateur.');
      setRealMyActiveSOS(null);
      if (realCircle && !(isTestMode && familyTestMode.active)) {
        try {
          await broadcastSos('RESOLVE');
        } catch {
          // Non-blocking
        }
      }
      setSuccessMessage('L\'alerte SOS a été résolue et clôturée en sécurité.');
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      setPanelErrorMessage(err.message);
    }
  };

  const handleStartTrial = async () => {
    if (!assertEmailVerifiedForAction()) return;
    if (!circle) return;
    setStartingTrial(true);
    setSuccessMessage(null);
    setPanelErrorMessage(null);
    try {
      await startFreeTrial();
      setSuccessMessage(`🎁 Essai gratuit Family Plus (${trialInfo.trialDays} jours) activé avec succès !`);
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err: any) {
      setPanelErrorMessage(err.message || "Impossible d'activer l'essai gratuit.");
    } finally {
      setStartingTrial(false);
    }
  };

  const handleUpgrade = async (planId: 'FREE' | 'PLUS' | 'PRO' | 'MAX') => {
    if (!assertEmailVerifiedForAction()) return;
    if (!circle) return;
    setUpdatingPlan(planId);
    setSuccessMessage(null);
    setPanelErrorMessage(null);
    try {
      const targetPlanInfo = familyPlansMap[planId] || FAMILY_PLANS[planId];
      if (circle.members.length > targetPlanInfo.maxMembers) {
        throw new Error(
          `Impossible de passer à l'abonnement ${targetPlanInfo.name} car vous avez actuellement ${circle.members.length} membres actifs. La limite pour ce plan est de ${targetPlanInfo.maxMembers} membres.`
        );
      }

      if (planId === 'FREE') {
        await updatePlan(planId);
        setSuccessMessage(`Votre abonnement a bien été mis à niveau vers : ${targetPlanInfo.name} !`);
      } else {
        const net = billingCycle === 'monthly' ? targetPlanInfo.priceMonthlyXof : targetPlanInfo.priceYearlyXof;
        // Paiement direct Mobile Money : la page de paiement s'ouvre, le plan s'active tout seul après paiement.
        await payOfferWithSaspay(
          { type: 'FAMILY_PLAN', itemId: planId, billingPeriod: billingCycle, targetId: circle.id },
          priceWithFees(net),
          {
            onWaiting: () => setSuccessMessage('Page de paiement ouverte. Ton abonnement s\'activera tout seul après le paiement.'),
            onPaid: () => {
              setSuccessMessage(`Abonnement ${targetPlanInfo.name} activé ! Un reçu t'a été envoyé.`);
              void refreshCircle();
            },
            onError: (m) => setPanelErrorMessage(m)
          }
        );
      }
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err: any) {
      setPanelErrorMessage(err.message || 'Erreur lors de la mise à niveau');
    } finally {
      setUpdatingPlan(null);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] bg-[#0A0A0C] light:bg-[#FAF7F0] text-gray-400 light:text-[#6B6661] space-y-4">
        <div className="w-8 h-8 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
        <p className="text-sm font-medium font-serif">Chargement d'AfriSOS Family...</p>
      </div>
    );
  }

  const isOwner = circle?.ownerId === userId;
  const currentPlanInfo = circle ? (familyPlansMap[circle.plan] || FAMILY_PLANS[circle.plan]) : null;
  const effectiveMaxMembers = circle ? (circle.maxMembers ?? currentPlanInfo?.maxMembers ?? 2) : 2;

  return (
    <div className="w-full max-w-xl mx-auto pb-36 space-y-4 select-none text-gray-100 light:text-[#171513] animate-in fade-in duration-200">
      
      {/* 1. STICKY TOP ANDROID HEADER */}
      <PageHeader
        title="AfriSOS Family"
        subtitle={circle ? `${circle.name}` : "Aucun cercle actif"}
        icon={Users}
        onBack={onBack}
        className="!mb-0"
        rightAction={
          <div className="flex items-center gap-[6px]">
            <FounderTestSwitch
              page="family"
              isActive={founderTestModeEnabled}
              onToggle={handleToggleFounderTestMode}
            />
            <FamilyNotificationsButton />
            {circle && (
              <>
                <span className="px-[8px] py-[2px] rounded-full text-[9px] leading-[12px] font-bold font-mono bg-amber-500/15 text-amber-400 border border-amber-500/30 hidden sm:inline-block whitespace-nowrap">
                  {currentPlanInfo?.name}
                </span>
                <button
                  onClick={() => setIsSettingsOpen(true)}
                  className="relative before:absolute before:-inset-[7px] before:content-[''] w-[30px] h-[30px] rounded-[10px] bg-[var(--gold)]/15 text-[var(--gold)] border border-[var(--gold)]/20 hover:bg-[var(--gold)]/20 flex items-center justify-center transition-all active:scale-95 shrink-0 cursor-pointer"
                  title="Paramètres avancés"
                >
                  <Settings className="w-[14px] h-[14px]" />
                </button>
              </>
            )}
          </div>
        }
      />

      {/* Founder Simulation Banner */}


      {/* Main Content Area */}
      <div className="space-y-4 w-full">

        {ainesPass.active && (
          <ActivePassBanner name="Pack Aînés" expiresAt={ainesPass.expiresAt} testId="aines-pass-active">
            « Je vais bien » chaque jour pour tes parents invités : si l'un d'eux ne répond pas, ta famille est prévenue.
          </ActivePassBanner>
        )}
        <ElderCheckinCard />

        {/* Status Messages Banner */}
        {error && (
          <div className="p-3.5 rounded-2xl bg-red-950/40 border border-red-500/30 text-red-300 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* ========================================================= */}
        {/* FOUNDER SANDBOX MASTER CARD (Visible only in Test Mode) */}
        {/* ========================================================= */}
        {isTestMode && (
          <div className="p-4 rounded-3xl bg-amber-500/10 border border-amber-500/30 light:bg-amber-50 space-y-3 shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-amber-800 flex items-center gap-1.5 font-mono">
                <Crown className="w-4 h-4 text-[#D4AF37]" />
                <span>Mode Fondateur Suprême</span>
              </span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-black bg-amber-500/20 text-[#D4AF37] border border-amber-500/30">
                IMMUNITÉ ACTIVE
              </span>
            </div>
            <p className="text-xs text-gray-300 light:text-[#57524D]">
              Vous êtes connecté avec le compte Fondateur officiel. Mode bac à sable disponible pour simuler et valider le cycle complet Family sans impacter les données réelles.
            </p>

            <div className="pt-1.5 border-t border-white/10 dark:border-white/5">
              <button
                type="button"
                onClick={() => {
                  if (familyTestMode.active) {
                    handleResetAndExitFamilyTestMode();
                  } else {
                    handleStartOrRestartFamilyTestMode();
                  }
                }}
                className={`w-full min-h-[44px] py-2.5 px-4 rounded-xl text-xs font-black flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md active:scale-98 ${
                  familyTestMode.active
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-[#5c54db] hover:bg-[#483fd3] text-white'
                }`}
              >
                <span>🧪 {familyTestMode.active ? 'Désactiver le Mode Test Citoyen' : 'Activer le Mode Test Citoyen'}</span>
              </button>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* PERMANENT TEST MODE BANNER (Visible when Test Mode is ON) */}
        {/* ========================================================= */}
        {isTestMode && familyTestMode.active && (
          <div className="p-3.5 rounded-2xl bg-amber-500 text-black font-extrabold text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg animate-in fade-in">
            <span className="flex items-center gap-1.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-red-600 block shrink-0 animate-ping" />
              <span>
                {familyTestMode.step === 1 && "🧪 ÉTAT 1/5 (MODE TEST FAMILY) : Aucun cercle créé — Écran d'accueil"}
                {familyTestMode.step === 2 && "🧪 ÉTAT 2/5 (MODE TEST FAMILY) : Famille créée — 1 membre (Fondateur)"}
                {familyTestMode.step === 3 && "🧪 ÉTAT 3/5 (MODE TEST FAMILY) : Invitation envoyée à aya.kouassi_at_afrisos.org"}
                {familyTestMode.step === 4 && "🧪 ÉTAT 4/5 (MODE TEST FAMILY) : 2 membres actifs — Suivi & Sécurité opérationnels"}
                {familyTestMode.step === 5 && "🧪 ÉTAT 5/5 (MODE TEST FAMILY) : 🚨 SOS FAMILIAL DÉCLENCHÉ — Alerte d'urgence active"}
              </span>
            </span>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={handleStartOrRestartFamilyTestMode}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-900 text-amber-100 hover:bg-amber-950 text-xs font-black transition-all flex items-center gap-1 cursor-pointer active:scale-95"
                title="Réinitialiser et repartir de l'État 1"
              >
                🔄 Resimuler
              </button>
              <button
                type="button"
                onClick={handleResetAndExitFamilyTestMode}
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-black light:bg-[#FAF7F0] text-white light:text-[#171513] border border-transparent light:border-[#E5DFD5] hover:bg-neutral-800 text-xs font-black transition-all cursor-pointer active:scale-95"
              >
                Quitter le mode test
              </button>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* CASE A: USER HAS NO FAMILY CIRCLE YET */}
        {/* ========================================================= */}
        {!circle ? (
          <div className="space-y-4 pt-2">
            {/* Statut abonnement Family avant création de cercle */}
            <div
              data-testid="family-plan-status-banner"
              className="p-4 rounded-3xl bg-[#121216] light:bg-white border border-[#D4AF37]/40 flex items-center justify-between gap-3 flex-wrap shadow-md"
            >
              <div>
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-gray-400 light:text-[#6B6661] block">
                  Mon abonnement Family
                </span>
                <p className="text-xs font-black text-[#D4AF37] light:text-[#A98720]">
                  Aucun abonnement payant actif (Gratuit · 2 membres max)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowFamilyPlansModal(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#D4AF37] hover:bg-amber-400 text-stone-950 font-black text-xs cursor-pointer transition-all"
              >
                Souscrire (Plus, Pro, Max)
              </button>
            </div>

            {/* Elegant Promo Card */}
            <div className="p-6 rounded-3xl bg-gradient-to-br from-[#1A150B] via-[#0E0E10] to-[#050505] light:from-[#FFFDF7] light:via-[#FAF7F0] light:to-[#F5F2EB] border border-[#D4AF37]/40 light:border-[#D4AF37]/50 shadow-xl space-y-4 relative overflow-hidden">
              <Shield className="absolute -right-6 -bottom-6 w-32 h-32 text-[#D4AF37]/5 pointer-events-none" />
              
              <div className="p-3 rounded-2xl bg-[#D4AF37]/10 text-[#D4AF37] light:text-[#A98720] border border-[#D4AF37]/20 w-fit">
                <Users className="w-7 h-7" />
              </div>

              <div className="space-y-1.5">
                <h2 className="text-lg font-black font-serif text-[#171513] dark:text-white leading-tight">
                  Protégez Votre Cercle Familial
                </h2>
                <p className="text-xs text-gray-400 light:text-[#6B6661] leading-relaxed">
                  Liez vos enfants, parents et conjoints dans un réseau privé ultra-sécurisé. Suivez leurs trajets à risque en direct et recevez des alertes immédiates en cas d'urgence.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 text-[10px] text-gray-300 light:text-[#4A4642]">
                <div className="flex items-center gap-1.5 p-2 rounded-xl bg-white/5 light:bg-black/5 border border-white/5 light:border-black/5">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400 light:text-amber-600 shrink-0" />
                  <span>Alerte SOS en 1-clic</span>
                </div>
                <div className="flex items-center gap-1.5 p-2 rounded-xl bg-white/5 light:bg-black/5 border border-white/5 light:border-black/5">
                  <Compass className="w-3.5 h-3.5 text-sky-400 light:text-sky-600 shrink-0" />
                  <span>Suivi Trajet Actif</span>
                </div>
              </div>
            </div>

            {/* Pending Invitations Received */}
            {effectivePendingInvitations.length > 0 && (
              <div className="p-4 rounded-3xl bg-amber-500/5 light:bg-amber-50/50 border border-amber-500/20 light:border-amber-300 space-y-3">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#D4AF37] light:text-[#A98720]" />
                  <h3 className="text-xs font-black uppercase text-[#D4AF37] light:text-[#A98720] tracking-wider">Invitations reçues</h3>
                </div>
                {effectivePendingInvitations.map((inv) => (
                  <div key={inv.id} className="p-3 rounded-2xl bg-black/40 light:bg-white border border-white/5 light:border-[#E5E0D5] flex items-center justify-between gap-3 shadow-xs">
                    <div>
                      <p className="text-xs font-bold text-[#171513] dark:text-white">{inv.circleName}</p>
                      <p className="text-[10px] text-gray-400 light:text-[#6B6661]">Invité par : {inv.invitedBy}</p>
                    </div>
                    <button
                      onClick={() => handleAcceptInvitation(inv)}
                      disabled={acceptingInvId === inv.id}
                      className="px-3.5 py-1.5 rounded-xl bg-[#D4AF37] hover:bg-amber-400 text-stone-900 font-extrabold text-[10px] transition-all disabled:opacity-50"
                    >
                      {acceptingInvId === inv.id ? '...' : 'Accepter'}
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Join Circle by Code Form */}
            <div className="p-5 rounded-3xl bg-[#0F0F12] light:bg-[#FFFFFF] border border-gray-900 light:border-[#E5E0D5] shadow-lg space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5 font-mono">
                  <UserCheck className="w-4 h-4 text-[#D4AF37]" />
                  <span>Rejoindre avec un code</span>
                </h3>
              </div>
              <form onSubmit={handleJoinByCode} className="flex gap-2">
                <input
                  type="text"
                  value={joinCodeInput}
                  onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                  placeholder="ex: AFS-FAM-1234"
                  className="flex-1 px-3.5 py-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[#171513] dark:text-white placeholder-gray-600 light:placeholder-gray-400 text-xs font-mono focus:outline-none focus:border-[#D4AF37]"
                />
                <button
                  type="submit"
                  disabled={joiningByCode || !joinCodeInput.trim()}
                  className="px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-amber-400 text-stone-900 font-extrabold text-xs transition-all disabled:opacity-50 shrink-0"
                >
                  {joiningByCode ? '...' : 'Rejoindre'}
                </button>
              </form>
            </div>

            {/* Create Circle Form */}
            <div className="p-5 rounded-3xl bg-[#0F0F12] light:bg-[#FFFFFF] border border-gray-900 light:border-[#E5E0D5] shadow-lg space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-[#D4AF37] light:text-[#A98720] flex items-center gap-1.5 font-mono">
                  <PlusCircle className="w-4 h-4 text-[#D4AF37]" />
                  <span>Créer une famille</span>
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold">
                  Gratuit V1
                </span>
              </div>

              {panelErrorMessage && (
                <div className="p-3 rounded-xl bg-red-950/30 border border-red-500/20 text-red-400 text-xs">
                  {panelErrorMessage}
                </div>
              )}

              <form onSubmit={handleCreate} className="space-y-3.5">
                <div>
                  <label className="text-[10px] uppercase font-bold text-gray-400 light:text-[#6B6661] block mb-1">
                    Nom de la famille <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={newCircleName}
                    onChange={(e) => setNewCircleName(e.target.value)}
                    placeholder="ex: Famille Kouassi"
                    required
                    maxLength={50}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[#171513] dark:text-white placeholder-gray-600 light:placeholder-gray-400 text-xs focus:outline-none focus:border-[#D4AF37]"
                  />
                  <span className="text-[9px] text-gray-500 block mt-1">2 à 50 caractères max.</span>
                </div>

                <div>
                  <label className="text-[10px] uppercase font-bold text-gray-400 light:text-[#6B6661] block mb-1">
                    Description / Note familiale (Facultatif)
                  </label>
                  <textarea
                    value={newCircleDesc}
                    onChange={(e) => setNewCircleDesc(e.target.value)}
                    placeholder="ex: Cercle familial sécurisé - Cocody Riviera 3"
                    rows={2}
                    maxLength={200}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-[#171513] dark:text-white placeholder-gray-600 light:placeholder-gray-400 text-xs focus:outline-none focus:border-[#D4AF37] resize-none"
                  />
                </div>

                <div className="p-3 rounded-2xl bg-[#141418] light:bg-[#FAF7F0] border border-gray-800/80 light:border-[#E5E0D5] flex items-center justify-between text-[11px] text-gray-300 light:text-[#171513]">
                  <span className="font-medium text-gray-400">Responsable du cercle :</span>
                  <span className="font-bold text-[#D4AF37] font-mono">{currentUser.name}</span>
                </div>

                <button
                  type="submit"
                  disabled={creating || !newCircleName.trim()}
                  className="w-full min-h-[44px] py-3 rounded-2xl bg-[#D4AF37] hover:bg-amber-400 text-stone-900 font-extrabold text-xs transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg active:scale-95 cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  <span>{creating ? 'Création de la famille...' : 'Créer la famille'}</span>
                </button>

                {isTestMode && (
                  <div className="pt-2 border-t border-gray-800 light:border-[#E5E0D5]">
                    <button
                      type="button"
                      onClick={() => handleAdvanceFamilyTestStep(2)}
                      className="w-full min-h-[44px] py-3 px-4 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold text-xs shadow-lg flex items-center justify-center gap-2 transition-all active:scale-98 cursor-pointer"
                    >
                      <Zap className="w-4 h-4 fill-current" />
                      <span>🧪 [Bac à sable] Remplir &amp; Simuler l'État 2 (Famille Kouassi)</span>
                    </button>
                  </div>
                )}
              </form>
            </div>
          </div>
        ) : (
          
          // =========================================================
          // CASE B: USER IS MEMBER OF A FAMILY CIRCLE
          // =========================================================
          <div className="space-y-4">
            
            {/* BLOCKED CIRCLE WARNING BANNER */}
            {circle.status === 'BLOCKED' && (
              <div className="p-4 rounded-3xl bg-rose-500/15 border-2 border-rose-500 text-rose-700 dark:text-rose-300 space-y-2 shadow-xl animate-in fade-in">
                <div className="flex items-center gap-2 font-black text-sm uppercase tracking-wide">
                  <Lock className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>Cercle Familial Suspendu par la Direction</span>
                </div>
                <p className="text-xs font-mono leading-relaxed">
                  Ce cercle familial a été temporairement suspendu par la Direction d'AfriSOS. Les fonctionnalités de géolocalisation et SOS familial sont désactivées.
                  {circle.blockedReason && <span className="block mt-1 font-bold">Motif : {circle.blockedReason}</span>}
                </p>
              </div>
            )}

            {/* FOUNDER OFFICIAL MESSAGE BANNER */}
            {circle.founderMessage && (
              <div className="p-4 rounded-3xl bg-amber-500/15 border border-amber-500/40 text-amber-900 dark:text-amber-200 space-y-1.5 shadow-lg animate-in fade-in">
                <div className="flex items-center justify-between font-bold text-xs font-mono">
                  <span className="flex items-center gap-2 text-amber-700 dark:text-amber-400">
                    <MessageSquare className="w-4 h-4" />
                    <span>Communication Officielle du Fondateur</span>
                  </span>
                  <span className="text-[10px] opacity-75">
                    {new Date(circle.founderMessage.sentAt).toLocaleDateString('fr-FR')}
                  </span>
                </div>
                <p className="text-xs font-serif italic text-[#171513] dark:text-white">
                  "{circle.founderMessage.text}"
                </p>
              </div>
            )}
            
            {/* 1. MON CERCLE OVERVIEW CARD */}
            <div className="p-4 rounded-3xl bg-gradient-to-br from-[#121215] via-[#0E0E10] to-[#070708] light:from-[#FFFFFF] light:via-[#FAF7F0] light:to-[#F5F2EB] border border-gray-800 light:border-[#E5E0D5] shadow-xl space-y-3.5">
              
              {/* Header Status Bar */}
              <div className="flex items-center justify-between pb-2 border-b border-gray-900 light:border-[#E5E0D5]">
                <div className="flex items-center gap-2">
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-sm font-black text-[#171513] dark:text-white uppercase tracking-wider">{circle.name}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-mono text-[#D4AF37] bg-[#D4AF37]/10 border border-[#D4AF37]/30 px-2.5 py-0.5 rounded-full font-bold">
                    {circle.code || circle.id}
                  </span>
                </div>
              </div>

              {/* Description & Responsable info bar */}
              <div className="px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800/60 light:border-[#E5E0D5] flex items-center justify-between text-[10px] text-gray-400 light:text-[#6B6661]">
                <div>
                  <span className="text-gray-500 font-medium">Responsable : </span>
                  <span className="text-[#171513] dark:text-white font-bold">
                    {circle.members.find(m => m.role === 'OWNER')?.name || currentUser.name}
                  </span>
                </div>
                <div className="font-mono text-[9px] text-gray-500">
                  Créé le {new Date(circle.createdAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                </div>
              </div>

              {circle.description && (
                <p className="text-xs text-gray-300 light:text-[#4A4642] px-1 italic">
                  "{circle.description}"
                </p>
              )}

              {/* General Safety Status Widget */}
              <div className={`p-3 rounded-2xl flex items-center justify-between gap-3 ${
                myActiveSOS 
                  ? 'bg-red-950/30 border border-red-500/30 text-red-300'
                  : myActiveTrip 
                  ? 'bg-sky-950/30 border border-sky-500/30 text-sky-300'
                  : 'bg-emerald-950/20 border border-emerald-500/20 text-emerald-300'
              }`}>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`p-2 rounded-xl shrink-0 ${
                    myActiveSOS ? 'bg-red-500/10 text-red-400' : myActiveTrip ? 'bg-sky-500/10 text-sky-400' : 'bg-emerald-500/10 text-emerald-400'
                  }`}>
                    {myActiveSOS ? <ShieldAlert className="w-5 h-5 animate-bounce" /> : myActiveTrip ? <Compass className="w-5 h-5 animate-spin" style={{ animationDuration: '6s' }} /> : <CheckCircle2 className="w-5 h-5" />}
                  </div>
                  <div className="min-w-0">
                    <span className="text-xs font-black block">
                      {myActiveSOS ? '🔴 ALERTE SOS ACTIVÉE' : myActiveTrip ? '🛡️ TRAJET PROTÉGÉ EN COURS' : '🟢 TOUT LE MONDE EN SÉCURITÉ'}
                    </span>
                    <span className="text-[10px] text-gray-400 block truncate">
                      {myActiveSOS 
                        ? `Urgence ${myActiveSOS.emergencyType} - Localisée` 
                        : myActiveTrip 
                        ? `Trajet vers ${myActiveTrip.destination.name}` 
                        : 'Aucune anomalie détectée'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Circle Metrics Row */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-900 light:border-[#E5E0D5]">
                  <span className="text-xs text-gray-500 light:text-[#6B6661] font-bold block leading-none">Membres</span>
                  <span className="text-md font-mono font-black text-[#171513] dark:text-white mt-1 block">
                    {circle.members.length} / {effectiveMaxMembers}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-900 light:border-[#E5E0D5]">
                  <span className="text-xs text-gray-500 light:text-[#6B6661] font-bold block leading-none">Abonnement</span>
                  <span className="text-[10px] uppercase font-black text-amber-400 light:text-[#A98720] mt-1.5 block truncate">
                    {circle.plan === 'FREE' ? 'Gratuit (aucun forfait)' : `Vous êtes ${currentPlanInfo?.name}${circle.isTrial ? ' (Essai)' : ''}`}
                  </span>
                </div>
                <div className="p-2.5 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-gray-900 light:border-[#E5E0D5]">
                  <span className="text-xs text-gray-500 light:text-[#6B6661] font-bold block leading-none">Invitations</span>
                  <span className="text-md font-mono font-black text-gray-300 light:text-[#171513] mt-1 block">
                    {circle.invitations?.filter(i => i.status === 'PENDING').length || 0}
                  </span>
                </div>
              </div>
            </div>

            {/* Founder Step Advance Buttons (Interactive Sandbox) */}
            {isTestMode && (
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2.5 animate-in fade-in">
                <div className="flex items-center justify-between text-[11px] font-mono font-bold text-[#D4AF37]">
                  <span className="flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5" />
                    <span>Progression Sandbox Family</span>
                  </span>
                  <span>Étape {familyTestMode.active ? familyTestMode.step : (circle ? (myActiveSOS ? 5 : circle.members.length > 1 ? 4 : 2) : 1)}/5</span>
                </div>

                {(!familyTestMode.active || familyTestMode.step === 2) && (
                  <button
                    type="button"
                    onClick={() => handleAdvanceFamilyTestStep(3)}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-black font-extrabold text-xs shadow-md flex items-center justify-center gap-2 transition-all active:scale-98 cursor-pointer"
                  >
                    <Zap className="w-4 h-4 fill-current animate-bounce" />
                    <span>⚡ Simuler l'envoi d'invitation à aya.kouassi_at_afrisos.org (Passer à l'État 3)</span>
                  </button>
                )}

                {familyTestMode.active && familyTestMode.step === 3 && (
                  <button
                    type="button"
                    onClick={() => handleAdvanceFamilyTestStep(4)}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-black font-extrabold text-xs shadow-md flex items-center justify-center gap-2 transition-all active:scale-98 cursor-pointer"
                  >
                    <Zap className="w-4 h-4 fill-current animate-bounce" />
                    <span>⚡ Simuler l'acceptation de l'invitation par le proche (Passer à l'État 4)</span>
                  </button>
                )}

                {(!familyTestMode.active || familyTestMode.step === 4) && !myActiveSOS && (
                  <button
                    type="button"
                    onClick={() => handleAdvanceFamilyTestStep(5)}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white font-extrabold text-xs shadow-md flex items-center justify-center gap-2 transition-all active:scale-98 cursor-pointer"
                  >
                    <Zap className="w-4 h-4 fill-current animate-bounce" />
                    <span>⚡ Simuler le déclenchement d'un SOS Familial (Passer à l'État 5)</span>
                  </button>
                )}

                {myActiveSOS && (
                  <button
                    type="button"
                    onClick={() => handleAdvanceFamilyTestStep(4)}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-black font-extrabold text-xs shadow-md flex items-center justify-center gap-2 transition-all active:scale-98 cursor-pointer"
                  >
                    <Zap className="w-4 h-4 fill-current animate-bounce" />
                    <span>⚡ Résoudre l'alerte SOS Familiale (Retour à l'État 4)</span>
                  </button>
                )}
              </div>
            )}

            {/* 2. THE 6 CORE ACTION SECTIONS (GRID ARCHITECTURE) */}
            <div className="grid grid-cols-2 gap-2.5">
              
              {/* SOS familial */}
              <button
                onClick={() => setActivePanel(activePanel === 'sos' ? 'none' : 'sos')}
                className={`p-3.5 rounded-2xl border text-left transition-all active:scale-98 flex flex-col justify-between h-[105px] ${
                  activePanel === 'sos'
                    ? 'bg-red-950/40 light:bg-red-50 border-red-500/50 shadow-md'
                    : 'bg-[#121215] light:bg-[#FFFFFF] border-gray-900 light:border-[#E5E0D5] hover:border-red-500/30'
                }`}
              >
                <div className="p-1.5 rounded-lg bg-red-500/10 text-red-400 border border-red-500/20 w-fit">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-black text-[#171513] dark:text-white block">SOS Familial</span>
                  <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate">Déclencher l'alerte d'urgence</span>
                </div>
              </button>

              {/* Localisation */}
              {liveTrackingSub.visible && (
                <button
                  onClick={() => setActivePanel(activePanel === 'localisation' ? 'none' : 'localisation')}
                  className={`p-3.5 rounded-2xl border text-left transition-all active:scale-98 flex flex-col justify-between h-[105px] min-h-[44px] ${
                    activePanel === 'localisation'
                      ? 'bg-amber-500/10 light:bg-amber-50 border-[#D4AF37]/50 shadow-md'
                      : 'bg-[#121215] light:bg-[#FFFFFF] border-gray-900 light:border-[#E5E0D5] hover:border-[#D4AF37]/30'
                  }`}
                >
                  <div className="p-1.5 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/20 w-fit">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-[#171513] dark:text-white block">Localisation</span>
                    <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate">Position des membres en direct</span>
                  </div>
                </button>
              )}

              {/* Protection des trajets */}
              <button
                onClick={() => setActivePanel(activePanel === 'trips' ? 'none' : 'trips')}
                className={`p-3.5 rounded-2xl border text-left transition-all active:scale-98 flex flex-col justify-between h-[105px] min-h-[44px] ${
                  activePanel === 'trips'
                    ? 'bg-sky-950/40 light:bg-sky-50 border-sky-500/50 shadow-md'
                    : 'bg-[#121215] light:bg-[#FFFFFF] border-gray-900 light:border-[#E5E0D5] hover:border-sky-500/30'
                }`}
              >
                <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20 w-fit">
                  <Compass className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-black text-[#171513] dark:text-white block">Trajets Protégés</span>
                  <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate">Trajets en cours de surveillance</span>
                </div>
              </button>

              {/* Alertes */}
              <button
                onClick={() => setActivePanel(activePanel === 'alerts' ? 'none' : 'alerts')}
                className={`p-3.5 rounded-2xl border text-left transition-all active:scale-98 flex flex-col justify-between h-[105px] min-h-[44px] ${
                  activePanel === 'alerts'
                    ? 'bg-purple-950/20 light:bg-purple-50 border-purple-500/50 shadow-md'
                    : 'bg-[#121215] light:bg-[#FFFFFF] border-gray-900 light:border-[#E5E0D5] hover:border-purple-500/30'
                }`}
              >
                <div className="p-1.5 rounded-lg bg-purple-500/10 text-purple-400 border border-purple-500/20 w-fit">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-black text-[#171513] dark:text-white block">Alertes & Activité</span>
                  <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate">Historique des évènements</span>
                </div>
              </button>

              {/* Membres */}
              {membersSub.visible && (
                <button
                  onClick={() => setActivePanel(activePanel === 'members' ? 'none' : 'members')}
                  className={`p-3.5 rounded-2xl border text-left transition-all active:scale-98 flex flex-col justify-between h-[105px] min-h-[44px] ${
                    activePanel === 'members'
                      ? 'bg-emerald-950/20 light:bg-emerald-50 border-emerald-500/50 shadow-md'
                      : 'bg-[#121215] light:bg-[#FFFFFF] border-gray-900 light:border-[#E5E0D5] hover:border-emerald-500/30'
                  }`}
                >
                  <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 w-fit">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-black text-[#171513] dark:text-white block">Membres & Rôles</span>
                    <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate">Permissions, Invitations & Rôles</span>
                  </div>
                </button>
              )}

              {/* Abonnements */}
              <button
                onClick={() => setActivePanel(activePanel === 'billing' ? 'none' : 'billing')}
                className={`p-3.5 rounded-2xl border text-left transition-all active:scale-98 flex flex-col justify-between h-[105px] ${
                  activePanel === 'billing'
                    ? 'bg-amber-500/5 light:bg-amber-50 border-[#D4AF37]/50 shadow-md'
                    : 'bg-[#121215] light:bg-[#FFFFFF] border-gray-900 light:border-[#E5E0D5] hover:border-[#D4AF37]/30'
                }`}
              >
                <div className="p-1.5 rounded-lg bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/20 w-fit">
                  <Crown className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-xs font-black text-[#171513] dark:text-white block">Abonnement</span>
                  <span className="text-[9px] text-gray-400 light:text-[#6B6661] block truncate">Tarifs & paiement direct Mobile Money</span>
                </div>
              </button>
            </div>

            {/* ========================================================= */}
            {/* PANEL 1: INTERACTIVE SOS FAMILIAL */}
            {/* ========================================================= */}
            {activePanel === 'sos' && (
              <div className="p-4 rounded-3xl bg-[#0F0F12] light:bg-[#FFFFFF] border border-red-500/20 light:border-red-300 animate-in slide-in-from-top-4 duration-200 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-red-500" />
                    <h3 className="text-xs font-black uppercase text-red-500 tracking-wider">SOS Familial</h3>
                  </div>
                  <button onClick={() => setActivePanel('none')} className="p-1 text-gray-500 hover:text-white light:hover:text-black"><X className="w-4 h-4" /></button>
                </div>

                {circle.members.some(m => m.activeSos && m.userId !== userId) && (
                  <div className="space-y-2">
                    {circle.members.filter(m => m.activeSos && m.userId !== userId).map((m) => (
                      <div key={m.id} className="p-3 rounded-2xl bg-red-950/40 light:bg-red-50 border border-red-500/40 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-black text-red-400">🚨 SOS EN COURS : {m.name}</span>
                          {m.activeSos?.startedAt && (
                            <span className="text-[10px] font-mono text-gray-400">{formatTimeAgo(m.activeSos.startedAt)}</span>
                          )}
                        </div>
                        <p className="text-gray-300 light:text-[#171513]">
                          <strong>Type :</strong> {m.activeSos?.emergencyType} — <strong>Position :</strong> {m.activeSos?.addressName || 'Position partagée'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {myActiveSOS ? (
                  <div className="p-4 rounded-2xl bg-red-950/40 light:bg-red-50 border border-red-500/30 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-red-400">🚨 SOS ACTIF — EN COURS</span>
                      <span className="text-[10px] font-mono text-gray-400 light:text-gray-600">{formatTimeAgo(myActiveSOS.timestamp)}</span>
                    </div>
                    <div className="text-xs space-y-1.5 text-gray-300 light:text-[#171513]">
                      <p><strong>Type d'urgence :</strong> {myActiveSOS.emergencyType}</p>
                      <p><strong>Position :</strong> {myActiveSOS.location.addressName}</p>
                      {myActiveSOS.destinationRoute && <p className="text-[10px] text-red-400"><strong>Route surveillée :</strong> {myActiveSOS.destinationRoute}</p>}
                    </div>
                    <button
                      onClick={handleResolveFamilySOS}
                      className="w-full py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold shadow-md transition-all flex items-center justify-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Clôturer l'alerte (En sécurité)</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <p className="text-xs text-gray-400 light:text-[#57524D] leading-relaxed">
                      Sélectionnez le type d'alerte pour diffuser instantanément une notification d'urgence à tous les membres de votre cercle familial.
                    </p>

                    <div className="grid grid-cols-2 gap-2">
                      {(['SECURITY', 'ACCIDENT', 'MEDICAL', 'GENERIC'] as SOSEmergencyType[]).map((type) => (
                        <button
                          key={type}
                          onClick={() => handleTriggerFamilySOS(type)}
                          className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] hover:border-red-500/30 transition-all text-center flex flex-col items-center gap-1.5 active:scale-95 group"
                        >
                          <span className="text-lg">
                            {type === 'SECURITY' ? '🛡️' : type === 'ACCIDENT' ? '🚗' : type === 'MEDICAL' ? '🏥' : '🔔'}
                          </span>
                          <span className="text-[11px] font-bold text-[#171513] dark:text-white group-hover:text-red-400 transition-colors">{type}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ========================================================= */}
            {/* PANEL 2: LOCALISATION EN DIRECT */}
            {/* ========================================================= */}
            {activePanel === 'localisation' && liveTrackingSub.visible && (
              <div className="p-4 rounded-3xl bg-[#0F0F12] light:bg-[#FFFFFF] border border-[#D4AF37]/20 light:border-[#D4AF37]/40 animate-in slide-in-from-top-4 duration-200 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#D4AF37]" />
                    <h3 className="text-xs font-black uppercase text-[#D4AF37] tracking-wider">Position d'urgence des Membres</h3>
                  </div>
                  <button onClick={() => setActivePanel('none')} className="p-1 text-gray-500 hover:text-white light:hover:text-black"><X className="w-4 h-4" /></button>
                </div>

                {!liveTrackingSub.active ? (
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2.5">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Le partage de position GPS familial en temps réel est temporairement désactivé par l'administration municipale.</span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                  {circle.members.map((member) => {
                    const isSelf = member.userId === userId;
                    const loc = member.lastKnownLocation;
                    const addressLabel = loc?.addressName || (isSelf && myActiveSOS ? myActiveSOS.location.addressName : null);
                    const batteryVal = typeof loc?.batteryLevel === 'number'
                      ? `${Math.round(loc.batteryLevel <= 1 ? loc.batteryLevel * 100 : loc.batteryLevel)}%`
                      : (isSelf && myActiveSOS?.batteryAvailable ? `${Math.round(myActiveSOS.batteryLevel <= 1 ? myActiveSOS.batteryLevel * 100 : myActiveSOS.batteryLevel)}%` : null);
                    
                    return (
                      <div key={member.id} className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-full bg-[#D4AF37]/10 border border-[#D4AF37]/20 flex items-center justify-center text-[#D4AF37] text-xs font-black shrink-0">
                            {member.name.substring(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-[#171513] dark:text-white block">
                              {member.name} {isSelf && "(Vous)"}
                            </span>
                            
                            {member.permissions.locationOnSos || member.permissions.locationOnActiveRoute ? (
                              addressLabel ? (
                                <span className="text-[10px] text-gray-400 light:text-[#57524D] block truncate flex items-center gap-1 mt-0.5">
                                  <MapPin className="w-3 h-3 text-[#D4AF37] shrink-0" />
                                  {addressLabel}
                                </span>
                              ) : (
                                <span className="text-[10px] text-gray-500 light:text-[#8C867E] block truncate mt-0.5">
                                  Aucune position d'urgence récente
                                </span>
                              )
                            ) : (
                              <span className="text-[10px] text-gray-500 light:text-[#8C867E] block truncate flex items-center gap-1 mt-0.5">
                                <Lock className="w-3 h-3 text-gray-600 light:text-gray-400 shrink-0" />
                                Localisation masquée (Permissions)
                              </span>
                            )}
                          </div>
                        </div>

                        {(member.permissions.locationOnSos || member.permissions.locationOnActiveRoute) && (batteryVal || loc?.updatedAt) && (
                          <div className="text-right shrink-0">
                            {batteryVal && (
                              <span className="text-[9px] font-mono font-bold bg-white/5 light:bg-black/5 text-gray-400 light:text-[#57524D] px-1.5 py-0.5 rounded border border-white/5 light:border-black/5">
                                🔋 {batteryVal}
                              </span>
                            )}
                            {loc?.updatedAt && (
                              <span className="text-[9px] text-[#D4AF37] light:text-[#A98720] block mt-1 font-mono font-bold">
                                {formatTimeAgo(loc.updatedAt)}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                )}
              </div>
            )}

            {/* ========================================================= */}
            {/* PANEL 3: PROTECTION DES TRAJETS */}
            {/* ========================================================= */}
            {activePanel === 'trips' && (
              <div className="p-4 rounded-3xl bg-[#0F0F12] light:bg-[#FFFFFF] border border-sky-500/20 light:border-sky-300 animate-in slide-in-from-top-4 duration-200 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Compass className="w-4 h-4 text-sky-400" />
                    <h3 className="text-xs font-black uppercase text-sky-400 tracking-wider">Trajets Protégés du Cercle</h3>
                  </div>
                  <button onClick={() => setActivePanel('none')} className="p-1 text-gray-500 hover:text-white light:hover:text-black"><X className="w-4 h-4" /></button>
                </div>

                {myActiveTrip ? (
                  <div className="p-4 rounded-2xl bg-sky-950/20 light:bg-sky-50 border border-sky-500/20 light:border-sky-300 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-sky-400 light:text-sky-600">🛡️ VOTRE TRAJET PROTÉGÉ ACTIF</span>
                      <span className="text-[10px] font-mono text-sky-400 light:text-sky-600">En cours</span>
                    </div>
                    <div className="text-xs space-y-1 text-gray-300 light:text-[#171513]">
                      <p><strong>Itinéraire :</strong> {myActiveTrip.origin.name} ➔ {myActiveTrip.destination.name}</p>
                      <p><strong>Distance :</strong> {myActiveTrip.distanceKm} km | <strong>Prévu :</strong> {myActiveTrip.estimatedMinutes} min</p>
                      <p><strong>Facteurs de risques :</strong> {myActiveTrip.activeImpacts.length} perturbations détectées</p>
                    </div>
                    <p className="text-[10px] text-gray-400 light:text-[#6B6661] italic">Pour modifier ou clôturer votre trajet, rendez-vous sur l'onglet standard "Protéger Mon Trajet".</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-xs text-gray-400 light:text-[#57524D] leading-relaxed">
                      Aucun membre du cercle familial n'effectue de trajet protégé actuellement.
                    </p>
                    
                    {/* Link to standard Trip Protection simulation */}
                    <div className="p-3.5 rounded-2xl bg-[#18181C] light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs flex flex-col sm:flex-row items-center justify-between gap-3 text-[#171513] dark:text-white">
                      <div className="flex items-center gap-2">
                        <Compass className="w-4 h-4 text-sky-400 shrink-0" />
                        <span>Vous partez en voyage ou vous vous déplacez ?</span>
                      </div>
                      <button 
                        onClick={onBack}
                        className="py-1.5 px-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-stone-950 font-extrabold text-[10px] uppercase shadow-md transition-all active:scale-95 shrink-0"
                      >
                        Protéger mon trajet
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ========================================================= */}
            {/* PANEL 4: ALERTES DU CERCLE */}
            {/* ========================================================= */}
            {activePanel === 'alerts' && (
              <div className="p-4 rounded-3xl bg-[#0F0F12] light:bg-[#FFFFFF] border border-purple-500/20 light:border-purple-300 animate-in slide-in-from-top-4 duration-200 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-purple-400" />
                    <h3 className="text-xs font-black uppercase text-purple-400 tracking-wider">Journal d'Alertes</h3>
                  </div>
                  <button onClick={() => setActivePanel('none')} className="p-1 text-gray-500 hover:text-white light:hover:text-black"><X className="w-4 h-4" /></button>
                </div>

                <div className="space-y-2">
                  {(isTestMode && familyTestMode.active
                    ? simulatedAlerts
                    : (circle.activityLog || []).map((entry) => ({
                        id: entry.id,
                        text: entry.text,
                        time: formatTimeAgo(entry.createdAt),
                        type: entry.type
                      }))
                  ).length === 0 ? (
                    <p className="text-xs text-gray-400 light:text-[#6B6661] italic">
                      Aucun événement enregistré dans le journal du cercle pour le moment.
                    </p>
                  ) : (
                    (isTestMode && familyTestMode.active
                      ? simulatedAlerts
                      : (circle.activityLog || []).map((entry) => ({
                          id: entry.id,
                          text: entry.text,
                          time: formatTimeAgo(entry.createdAt),
                          type: entry.type
                        }))
                    ).map((alert) => (
                      <div key={alert.id} className="p-3 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-xs flex justify-between items-start gap-2">
                        <div className="flex items-start gap-2.5">
                          <span className="text-sm mt-0.5">
                            {alert.type === 'sos' ? '🚨' : alert.type === 'trip' ? '🛡️' : '🔔'}
                          </span>
                          <div>
                            <p className="text-[#171513] dark:text-white font-medium">{alert.text}</p>
                            <p className="text-[10px] text-gray-500 light:text-[#6B6661] mt-0.5">Journal du cercle</p>
                          </div>
                        </div>
                        <span className="text-[9px] text-gray-500 light:text-[#8C867E] shrink-0">{alert.time}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* ========================================================= */}
            {/* PANEL 5: MEMBRES & INVITATIONS */}
            {/* ========================================================= */}
            {activePanel === 'members' && membersSub.visible && (
              <div className="p-4 rounded-3xl bg-[#0F0F12] light:bg-[#FFFFFF] border border-emerald-500/20 light:border-emerald-300 animate-in slide-in-from-top-4 duration-200 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-400" />
                    <h3 className="text-xs font-black uppercase text-emerald-400 tracking-wider">Membres & Rôles</h3>
                  </div>
                  <button onClick={() => setActivePanel('none')} className="p-1 text-gray-500 hover:text-white light:hover:text-black"><X className="w-4 h-4" /></button>
                </div>

                {!membersSub.active ? (
                  <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs flex items-center gap-2.5">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>La gestion des membres et les invitations familiales sont temporairement indisponibles.</span>
                  </div>
                ) : (
                  <>
                    {/* Invite Member form (only if owner/admin and limits are respected) */}
                {isOwner && (
                  <div className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-3">
                    <span className="text-[10px] uppercase font-bold text-gray-400 light:text-[#6B6661] block">Inviter un nouveau membre</span>
                    
                    {panelErrorMessage && (
                      <div className="p-2.5 rounded-xl bg-red-950/30 border border-red-500/20 text-red-400 text-xs">
                        {panelErrorMessage}
                      </div>
                    )}

                    <form onSubmit={handleInvite} className="flex gap-2">
                      <input
                        type="email"
                        value={inviteEmail}
                        onChange={(e) => setInviteEmail(e.target.value)}
                        placeholder="Adresse email du membre"
                        required
                        className="flex-1 px-3.5 py-2.5 rounded-xl bg-black/40 light:bg-white border border-gray-800 light:border-[#E5E0D5] text-[#171513] dark:text-white placeholder-gray-600 light:placeholder-[#8C867E] text-xs focus:outline-none focus:border-[#D4AF37]"
                      />
                      <button
                        type="submit"
                        disabled={inviting}
                        className="px-4 py-2.5 rounded-xl bg-[#D4AF37] hover:bg-amber-400 text-stone-900 font-extrabold text-xs transition-all flex items-center gap-1 shrink-0"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>{inviting ? '...' : 'Inviter'}</span>
                      </button>
                    </form>
                  </div>
                )}

                {/* Members lists */}
                <div className="space-y-2.5">
                  {circle.members.map((member) => {
                    const isSelf = member.userId === userId;
                    return (
                      <div key={member.id} className="p-3.5 rounded-2xl bg-black/40 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="text-xs font-black text-[#171513] dark:text-white block">
                              {member.name} {isSelf && "(Vous)"}
                            </span>
                            <span className="text-[10px] text-gray-400 light:text-[#6B6661]">{member.email}</span>
                          </div>
                          
                          <div className="flex items-center space-x-1.5">
                            {/* Role management button */}
                            {isOwner && !isSelf ? (
                              <button
                                onClick={() => handleUpdateRole(member.userId, member.role as any)}
                                className={`text-[9px] px-2 py-0.5 rounded-full font-bold border transition-all ${
                                  member.role === 'OWNER' 
                                    ? 'bg-amber-500/20 text-amber-400 border-amber-500/30' 
                                    : member.role === 'ADMIN' 
                                    ? 'bg-purple-500/20 text-purple-300 border-purple-500/30' 
                                    : 'bg-white/10 light:bg-black/5 text-gray-300 light:text-[#57524D] border-white/5 light:border-black/5'
                                }`}
                              >
                                {member.role}
                              </button>
                            ) : (
                              <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold border ${
                                member.role === 'OWNER' 
                                  ? 'bg-amber-500/20 text-amber-400 border-amber-500/30' 
                                  : member.role === 'ADMIN' 
                                  ? 'bg-purple-500/20 text-purple-300 border-purple-500/30' 
                                  : 'bg-white/10 light:bg-black/5 text-gray-300 light:text-[#57524D] border-white/5 light:border-black/5'
                              }`}>
                                {member.role}
                              </span>
                            )}

                            {/* Remove button */}
                            {isOwner && !isSelf && (
                              <button
                                onClick={() => handleKickMember(member.userId)}
                                className="p-1 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 transition-all"
                                title="Retirer du cercle"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Interactive Privacy Permissions editing inside the card */}
                        <div className="pt-2 border-t border-gray-900 light:border-[#E5E0D5] flex flex-col gap-2">
                          <span className="text-[9px] uppercase font-bold text-gray-500 light:text-[#6B6661] block">Autorisations du membre</span>
                          <div className="flex flex-wrap gap-2">
                            <button
                              disabled={!isOwner && !isSelf}
                              onClick={() => handleTogglePermission(member.userId, 'locationOnSos')}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all border ${
                                member.permissions.locationOnSos 
                                  ? 'bg-emerald-500/15 text-emerald-400 light:text-emerald-700 border-emerald-500/30' 
                                  : 'bg-white/5 light:bg-black/5 text-gray-500 light:text-[#8C867E] border-white/5 light:border-black/5'
                              }`}
                            >
                              📍 GPS Urgent : {member.permissions.locationOnSos ? 'OUI' : 'NON'}
                            </button>

                            <button
                              disabled={!isOwner && !isSelf}
                              onClick={() => handleTogglePermission(member.userId, 'locationOnActiveRoute')}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all border ${
                                member.permissions.locationOnActiveRoute 
                                  ? 'bg-emerald-500/15 text-emerald-400 light:text-emerald-700 border-emerald-500/30' 
                                  : 'bg-white/5 light:bg-black/5 text-gray-500 light:text-[#8C867E] border-white/5 light:border-black/5'
                              }`}
                            >
                              🛡️ GPS Trajet : {member.permissions.locationOnActiveRoute ? 'OUI' : 'NON'}
                            </button>

                            <button
                              disabled={!isOwner && !isSelf}
                              onClick={() => handleTogglePermission(member.userId, 'emergencyAlerts')}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all border ${
                                member.permissions.emergencyAlerts 
                                  ? 'bg-emerald-500/15 text-emerald-400 light:text-emerald-700 border-emerald-500/30' 
                                  : 'bg-white/5 light:bg-black/5 text-gray-500 light:text-[#8C867E] border-white/5 light:border-black/5'
                              }`}
                            >
                              🔔 Urgences : {member.permissions.emergencyAlerts ? 'OUI' : 'NON'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Leave option */}
                {!isOwner && (
                  <button
                    onClick={handleLeaveCircle}
                    className="w-full py-2.5 rounded-xl bg-red-950/20 hover:bg-red-950/40 text-red-400 border border-red-500/20 text-xs font-bold transition-all shadow-md mt-4 flex items-center justify-center gap-2"
                  >
                    <X className="w-4 h-4" />
                    <span>Quitter le cercle familial</span>
                  </button>
                )}
                </>
                )}
              </div>
            )}

            {/* ========================================================= */}
            {/* PANEL 6: ABONNEMENT & CONFIGURATIONS */}
            {/* ========================================================= */}
            {activePanel === 'billing' && (
              <div className="p-4 rounded-3xl bg-[#0F0F12] light:bg-[#FFFFFF] border border-amber-500/20 light:border-amber-300 animate-in slide-in-from-top-4 duration-200 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Crown className="w-4 h-4 text-amber-400" />
                    <h3 className="text-xs font-black uppercase text-amber-400 tracking-wider">Abonnements Family</h3>
                  </div>
                  <button onClick={() => setActivePanel('none')} className="p-1 text-gray-500 hover:text-white light:hover:text-black"><X className="w-4 h-4" /></button>
                </div>

                {/* Billing toggle */}
                <div className="flex items-center justify-between gap-3 bg-black/40 light:bg-[#FAF7F0] p-2 rounded-2xl border border-gray-900 light:border-[#E5E0D5]">
                  <span className="text-xs text-gray-300 light:text-[#171513] font-bold">Cycle de facturation</span>
                  <div className="flex p-0.5 bg-black/60 light:bg-[#ECE8DF] rounded-xl border border-white/5 light:border-black/5">
                    <button
                      onClick={() => setBillingCycle('monthly')}
                      className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all ${
                        billingCycle === 'monthly' ? 'bg-[#D4AF37] text-stone-950' : 'text-gray-400 light:text-gray-600'
                      }`}
                    >
                      Mensuel
                    </button>
                    <button
                      onClick={() => setBillingCycle('yearly')}
                      className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase transition-all flex items-center gap-1 ${
                        billingCycle === 'yearly' ? 'bg-[#D4AF37] text-stone-950' : 'text-gray-400 light:text-gray-600'
                      }`}
                    >
                      Annuel <span className="text-[8px] bg-emerald-500 text-white font-bold px-1 rounded">-16%</span>
                    </button>
                  </div>
                </div>

                {/* Active subscription expiration info */}
                {circle.plan !== 'FREE' ? (
                  <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 light:text-amber-800 text-xs flex items-center justify-between gap-2 flex-wrap">
                    <span className="font-bold">
                      {circle.isTrial ? '🎁 Essai gratuit Family Plus actif' : `Vous êtes ${currentPlanInfo?.name}`}
                    </span>
                    {circle.expiryDate && (
                      <span className="font-mono text-[10px]">
                        Expire le {new Date(circle.expiryDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="p-3 rounded-2xl bg-white/5 light:bg-[#FAF7F0] border border-gray-800 light:border-[#E5E0D5] text-gray-300 light:text-[#57524D] text-xs font-semibold">
                    Statut actuel : Aucun abonnement payant actif (Formule gratuite · 2 membres max).
                  </div>
                )}

                {/* Free Trial Banner (if enabled by Founder and not yet used by this user) */}
                {isOwner && circle.plan === 'FREE' && trialInfo.trialEnabled && !trialInfo.alreadyUsed && (
                  <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/20 via-amber-500/10 to-transparent border border-[#D4AF37]/50 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-black text-[#D4AF37] uppercase flex items-center gap-1.5">
                        <Gift className="w-4 h-4" />
                        <span>Essai Gratuit Disponible</span>
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-[#D4AF37] text-stone-950">
                        {trialInfo.trialDays} JOURS OFFERTS
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-300 light:text-[#4A4642]">
                      Testez gratuitement la formule <strong>Family Plus (jusqu'à 5 membres)</strong> pendant {trialInfo.trialDays} jours, sans aucun débit sur votre Wallet.
                    </p>
                    <button
                      onClick={handleStartTrial}
                      disabled={startingTrial}
                      className="w-full py-2 rounded-xl bg-[#D4AF37] hover:bg-amber-400 text-stone-950 font-black text-xs uppercase tracking-wider transition-all disabled:opacity-50"
                    >
                      {startingTrial ? 'Activation...' : `Activer mes ${trialInfo.trialDays} jours gratuits`}
                    </button>
                  </div>
                )}

                {/* Paiement direct */}
                <div className="p-3.5 rounded-2xl bg-black/50 light:bg-[#FAF7F0] border border-amber-500/20 light:border-amber-300 flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-[#D4AF37] shrink-0" />
                  <span className="text-xs text-gray-300 light:text-[#171513] font-medium">Paiement direct par Mobile Money. Aucun solde à recharger.</span>
                </div>

                {/* Note if not owner */}
                {!isOwner && (
                  <div className="p-3 bg-blue-500/10 border border-blue-500/20 text-blue-400 rounded-xl text-xs flex items-center gap-1.5">
                    <Info className="w-4 h-4 shrink-0" />
                    <span>Seul le propriétaire du cercle familial peut modifier l'abonnement.</span>
                  </div>
                )}

                {panelErrorMessage && (
                  <div className="p-3 rounded-xl bg-red-950/30 border border-red-500/20 text-red-400 text-xs">
                    {panelErrorMessage}
                  </div>
                )}

                {pendingPlan && (() => {
                  const info = familyPlansMap[pendingPlan] || FAMILY_PLANS[pendingPlan];
                  const net = billingCycle === 'monthly' ? info.priceMonthlyXof : info.priceYearlyXof;
                  return (
                    <OfferConfirmModal
                      isOpen
                      title={`Family ${info.name}`}
                      priceLabel={`${priceWithFees(net).toLocaleString('fr-FR')} FCFA`}
                      periodLabel={billingCycle === 'monthly' ? 'par mois' : 'par an'}
                      features={[`Jusqu'à ${info.maxMembers} membres dans ton cercle`, ...info.features]}
                      busy={updatingPlan !== null}
                      onConfirm={async () => { await handleUpgrade(pendingPlan); setPendingPlan(null); }}
                      onClose={() => setPendingPlan(null)}
                    />
                  );
                })()}

                {/* Plans List Stack (No Horizontal Scroll) */}
                <div className="space-y-4">
                  {(Object.keys(familyPlansMap) as Array<'FREE' | 'PLUS' | 'PRO' | 'MAX'>).map((planKey) => {
                    const planInfo = familyPlansMap[planKey] || FAMILY_PLANS[planKey];
                    const isCurrent = circle.plan === planKey;
                    const price = planKey === 'FREE' ? 0 : priceWithFees(billingCycle === 'monthly' ? planInfo.priceMonthlyXof : planInfo.priceYearlyXof);
                    const isSufficient = true;

                    return (
                      <div
                        key={planKey}
                        className={`p-4 rounded-2xl border transition-all space-y-3 relative ${
                          isCurrent
                            ? 'bg-[#D4AF37]/5 light:bg-amber-50 border-[#D4AF37]'
                            : 'bg-black/30 light:bg-[#FAF7F0] border-gray-900 light:border-[#E5E0D5] hover:border-gray-800'
                        }`}
                      >
                        {planInfo.isRecommended && (
                          <span className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full text-[8px] uppercase tracking-wider font-extrabold bg-[#D4AF37] text-stone-950 flex items-center gap-1 shadow-sm">
                            <Sparkles className="w-2.5 h-2.5" /> Recommandé
                          </span>
                        )}

                        <div className="flex items-start justify-between">
                          <div>
                            <h4 className="text-xs font-black text-[#171513] dark:text-white">{planInfo.name}</h4>
                            <p className="text-[10px] text-[#D4AF37] font-semibold">{planInfo.tagline}</p>
                          </div>
                          <span className="text-[10px] font-mono font-bold text-right text-[#171513] dark:text-white">
                            {price.toLocaleString()} FCFA / {billingCycle === 'monthly' ? 'm' : 'an'}
                          </span>
                        </div>

                        {/* Features bullet points summary */}
                        <div className="text-[10px] text-gray-400 light:text-[#57524D] space-y-1">
                          <p className="font-bold text-[#171513] dark:text-white">Limite : {planInfo.maxMembers} membres maximum</p>
                          <ul className="list-disc list-inside space-y-0.5">
                            {planInfo.features.slice(0, 4).map((f, i) => (
                              <li key={i} className="truncate">{f}</li>
                            ))}
                          </ul>
                        </div>

                        {/* Actions inside the panel card */}
                        <div className="pt-2.5 border-t border-gray-900 light:border-[#E5E0D5] flex justify-between items-center gap-3">
                          {!isCurrent && !isSufficient && isOwner && (
                            <span className="text-[9px] text-red-400 font-bold">Solde insuffisant</span>
                          )}
                          
                          {isCurrent ? (
                            <button
                              disabled
                              className="w-full py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 text-[10px] font-black uppercase tracking-wider"
                            >
                              Abonnement Actuel
                            </button>
                          ) : (
                            <button
                              onClick={() => (planKey === 'FREE' ? handleUpgrade(planKey) : setPendingPlan(planKey as 'PLUS' | 'PRO' | 'MAX'))}
                              disabled={!isOwner || updatingPlan !== null || !isSufficient}
                              className={`w-full py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all ${
                                !isOwner
                                  ? 'bg-white/5 light:bg-black/5 text-gray-600 light:text-gray-400 border border-white/5 light:border-black/5 cursor-not-allowed'
                                  : !isSufficient
                                  ? 'bg-red-500/5 text-red-400 border border-red-500/15 cursor-not-allowed'
                                  : 'bg-[#D4AF37] text-stone-900 hover:bg-amber-400'
                              }`}
                            >
                              {updatingPlan === planKey
                                ? 'En cours...'
                                : !isSufficient
                                ? 'Solde insuffisant'
                                : planKey === 'FREE'
                                ? 'Revenir au plan Gratuit'
                                : `Acheter · ${price.toLocaleString()} FCFA`}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <FamilySettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        circle={circle}
        currentUserId={userId}
        onInvite={inviteMember}
        onRemoveMember={removeMember}
        onUpdatePermissions={updatePermissions}
        onLeaveCircle={leaveCircle}
      />
      <FamilyPlansModal
        isOpen={showFamilyPlansModal}
        onClose={() => { setShowFamilyPlansModal(false); void refreshCircle(); }}
        onSubscribed={() => { void refreshCircle(); }}
      />
    </div>
  );
};

// Simple utility to calculate relative time
function formatTimeAgo(isoString: string): string {
  try {
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin <= 0) return "À l'instant";
    return `Il y a ${diffMin} min`;
  } catch {
    return "Récemment";
  }
}
