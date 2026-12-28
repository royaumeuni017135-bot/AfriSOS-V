import React, { useState, useEffect, useRef } from 'react';
import { PartnerTierBadge, PartnerReputationBadge } from '../shared/PartnerTierBadge';
import { PartnerProfileCard, partnerProfileHasContent } from '../shared/PartnerProfileCard';
import { 
  ArrowLeft, 
  Search, 
  Shield, 
  MapPin, 
  CheckCircle2, 
  ChevronRight, 
  Star, 
  Activity, 
  AlertTriangle, 
  Clock, 
  Compass, 
  Lock,
  Zap, 
  Info, 
  RefreshCw, 
  Bell, 
  Phone,
  Wallet as WalletIcon,
  XCircle,
  FileText,
  Sliders,
  Check,
  Send,
  History,
  RotateCcw,
  Navigation,
  Car,
  Truck,
  Wrench,
  Disc,
  Key,
  Bike,
  Fuel,
  Cross,
  Stethoscope,
  UserCheck
} from 'lucide-react';
import { 
  ServiceModel, 
  PartnerMatchScore, 
  MatchingResult, 
  ServiceRequest, 
  RequestUrgency,
  ServiceRequestStatus,
  ServiceCategory,
  Partner
} from '../../types';
import { ServiceDiscoveryService } from '../../services/ServiceDiscoveryService';
import { ServiceRequestService } from '../../services/ServiceRequestService';
import { ServiceCatalogService } from '../../services/ServiceCatalogService';
import { PartnerService } from '../../services/PartnerService';
import ChoiceRulesModal from '../Services/ChoiceRulesModal';
import ClientChoiceSimulation from '../Services/ClientChoiceSimulation';
import { useAuth } from '../../context/AuthContext';
import { FounderSandboxService } from '../../utils/founderSandbox';
import ChoiceTrackingPanel, { TrackTab } from '../Services/ChoiceTrackingPanel';
import { PartnerChoiceSettings, choicePriceFor, choiceWindowMs, isUrgentLevel, URGENCY_NOTICE } from '../../shared/partnerChoice';
import { computeReputation } from '../../shared/partnerDossier';
import { DEFAULT_PARTNER_PLANS, normalizePartnerPlansConfig, resolveEffectivePlanId } from '../../shared/partnerPlans';
import { subscribeToTokenWallet } from '../../services/walletService';
import { useModuleRegistry, useSubFeature } from '../../context/ModuleRegistryContext';
import { subscribeToContactSettings, AppContactSettings } from '../../services/contactConfigService';
import { AndroidBackButton } from '../Navigation/AndroidBackButton';
import { PageHeader } from '../Navigation/PageHeader';
import { auth } from '../../config/firebase';
import { PartnerSpaceView } from '../Partner/PartnerSpaceView';
import { CityPreset } from '../../types';
import { DirectoryEntry, isOnDutyNow } from '../../shared/directory';
import { CallButton } from '../shared/CallButton';

interface ServicesViewProps {
  onBack: () => void;
  user: any;
  onOpenWallet?: () => void;
  /** Ville courante : nécessaire pour afficher les pharmacies de garde de « Pharmacie de garde ». */
  selectedCity?: CityPreset;
  /** Va sur la carte avec le filtre « Pharmacies de garde » déjà activé. */
  onViewPharmacyDutyOnMap?: () => void;
}

type ViewState =
  | 'CATEGORIES'
  | 'DESCRIPTION'
  | 'MATCHES'
  | 'RECAP'
  | 'SEARCHING'
  | 'TRACKING'
  | 'EVALUATION'
  | 'HISTORY'
  | 'PHARMACY_DUTY';

// Estimated base pricing map in XOF for service categories
const ESTIMATED_PRICES: Record<string, number> = {
  AUTO_ASSISTANCE: 3000,
  MOTO_ASSISTANCE: 2000,
  TOWING: 10000,
  MECHANIC: 5000,
  TIRE_SERVICE: 2500,
  BATTERY: 4000,
  LOCKSMITH: 4000,
  FUEL: 2000,
  PHARMACY: 1500,
  MEDICAL: 5000,
  SECURITY: 15000,
  DRIVER: 8000,
  VTC: 3500,
  ELECTRICIAN: 5000,
  PLUMBER: 5000,
};

export const ServicesView: React.FC<ServicesViewProps> = ({ onBack, user, onOpenWallet, selectedCity, onViewPharmacyDutyOnMap }) => {
  // « Pharmacie de garde » : liste chargée depuis l'annuaire du Fondateur, indépendante du circuit prestataires.
  const [dutyPharmacies, setDutyPharmacies] = useState<DirectoryEntry[]>([]);
  const [dutyPharmaciesLoaded, setDutyPharmaciesLoaded] = useState(false);
  useEffect(() => {
    if (!selectedCity?.id) return;
    let alive = true;
    setDutyPharmaciesLoaded(false);
    fetch(`/api/directory?cityId=${encodeURIComponent(selectedCity.id)}`)
      .then(r => r.json())
      .then(d => { if (alive) setDutyPharmacies(Array.isArray(d?.entries) ? d.entries.filter((e: DirectoryEntry) => e.category === 'pharmacie') : []); })
      .catch(() => { if (alive) setDutyPharmacies([]); })
      .finally(() => { if (alive) setDutyPharmaciesLoaded(true); });
    return () => { alive = false; };
  }, [selectedCity?.id]);
  const { isModuleVisible } = useModuleRegistry();
  const showWallet = isModuleVisible('wallet');
  // Sub-feature hooks
  const catalogSub = useSubFeature('services_catalog');
  const matchingSub = useSubFeature('services_matching');
  const quoteSub = useSubFeature('services_quote');

  const [viewState, setViewState] = useState<ViewState>('CATEGORIES');
  const [services, setServices] = useState<ServiceModel[]>([]);
  const [realPartners, setRealPartners] = useState<Partner[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showPartnerSpace, setShowPartnerSpace] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmDone, setConfirmDone] = useState<string | null>(null);
  const [workDone, setWorkDone] = useState<boolean | null>(null);
  const [agreed, setAgreed] = useState<boolean | null>(null);
  const [criteria, setCriteria] = useState({ punctuality: 5, quality: 5, price: 5, courtesy: 5 });

  // Le client répond à 2 questions : le travail a-t-il vraiment été fait ? Y a-t-il eu un accord ? Cela déclenche (ou bloque) la commission AfriSOS.
  const handleConfirmWork = async () => {
    if (!activeRequest || workDone === null || agreed === null) return;
    setConfirmBusy(true);
    try {
      const token = await (auth.currentUser as any)?.getIdToken?.();
      const res = await fetch('/api/services/request/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ requestId: activeRequest.requestId, workDone, agreed })
      });
      const data = await res.json().catch(() => ({}));
      setConfirmDone(
        data.success
          ? workDone
            ? 'Merci, intervention confirmée.'
            : data.message || 'Merci, AfriSOS examine votre signalement.'
          : data.error || 'Action impossible pour le moment.'
      );
    } catch {
      setConfirmDone('Action impossible pour le moment.');
    } finally {
      setConfirmBusy(false);
    }
  };
  
  // Selection & Input State
  const [selectedService, setSelectedService] = useState<ServiceModel | null>(null);
  const [descriptionText, setDescriptionText] = useState('');
  const [urgency, setUrgency] = useState<RequestUrgency>('NORMAL');
  const [useGpsLocation, setUseGpsLocation] = useState(true);
  const [customAddress, setCustomAddress] = useState('Abidjan, Zone 4');
  
  // Engine & Match Results
  const [matchingResult, setMatchingResult] = useState<MatchingResult | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<PartnerMatchScore | null>(null);
  const [partnerContactPhone, setPartnerContactPhone] = useState<string | null>(null);
  const [expandedPartnerId, setExpandedPartnerId] = useState<string | null>(null);
  // Choix payant du prestataire (caché tant que le Fondateur ne l'active pas)
  const [choiceCfg, setChoiceCfg] = useState<{ enabled: boolean; settings: PartnerChoiceSettings; balance: number } | null>(null);
  const [choiceTarget, setChoiceTarget] = useState<PartnerMatchScore | null>(null);
  const [choiceBusy, setChoiceBusy] = useState(false);
  const [choiceError, setChoiceError] = useState<string | null>(null);
  const [trackTab, setTrackTab] = useState<TrackTab>('suivi');
  const { user: simUser, firebaseUser: simFirebaseUser } = useAuth();
  const isFounderViewer = FounderSandboxService.isFounder(simUser, simFirebaseUser);
  const [showClientSim, setShowClientSim] = useState(false);
  const [profileOpenId, setProfileOpenId] = useState<string | null>(null);
  const [partnerReviews, setPartnerReviews] = useState<Record<string, Array<{ stars: number; comment: string }>>>({});


  const [contactSettings, setContactSettings] = useState<AppContactSettings | null>(null);

  useEffect(() => {
    const unsub = subscribeToContactSettings((settings) => {
      setContactSettings(settings);
    });
    return () => {
      if (unsub) unsub();
    };
  }, []);


  // Request & Wallet State
  const [activeRequest, setActiveRequest] = useState<ServiceRequest | null>(null);
  const [requestHistory, setRequestHistory] = useState<ServiceRequest[]>([]);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [reportMsg, setReportMsg] = useState<Record<string, string>>({});

  // Le numéro du prestataire n'apparaît qu'une fois la demande acceptée dans AfriSOS (sinon : numéro du support).
  const partnerAccepted = Boolean(activeRequest && ['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(activeRequest.status));
  // Le prestataire qui a accepté (le premier à avoir répondu), retrouvé dans la liste des proches.
  const acceptedMatch = matchingResult?.matches.find(m => m.partner.partnerId === (activeRequest?.assignedPartnerId || (activeRequest as any)?.chosenPartnerId)) || null;
  const rawPhone = ((partnerAccepted ? ((activeRequest as any)?.partnerPhone || partnerContactPhone) : null) || contactSettings?.phone || '').trim();
  const hasRealPhone = Boolean(rawPhone && rawPhone.replace(/\D/g, '').length >= 8 && !rawPhone.includes('01 02 03') && !rawPhone.includes('010203'));
  const realSupportPhone = hasRealPhone ? rawPhone : '';
  const userId = user?.id || 'demo_user';
  const [userTokenBalance, setUserTokenBalance] = useState(0);
  useEffect(() => {
    if (!userId || userId === 'guest_user_id') { setUserTokenBalance(0); return; }
    const unsub = subscribeToTokenWallet(userId, (b) => setUserTokenBalance(Number(b) || 0));
    return () => { try { unsub?.(); } catch { /* ignoré */ } };
  }, [userId]);
  const [isLoading, setIsLoading] = useState(false);

  // Rating State
  const [ratingStars, setRatingStars] = useState(5);
  const [ratingComment, setRatingComment] = useState('');

  useEffect(() => {
    // 1. Subscribe to real-time service catalog from Firestore
    const unsubscribeCatalog = ServiceCatalogService.subscribeToCatalog((catalogList) => {
      setServices(catalogList);
    });

    // 2. Fetch real active partners (excluding demo partners)
    PartnerService.getAllPartners(false).then((p) => {
      setRealPartners(p);
    });

    checkActiveRequestAndWallet();

    return () => {
      unsubscribeCatalog();
    };
  }, [userId]);

  const loadServices = async () => {
    setIsLoading(true);
    const catalog = await ServiceCatalogService.getAllServices();
    setServices(catalog);
    setIsLoading(false);
  };

  const checkActiveRequestAndWallet = async () => {
    // Fetch active requests
    const activeReqs = await ServiceRequestService.getUserActiveRequests(userId);
    if (activeReqs.length > 0) {
      const current = activeReqs[0];
      setActiveRequest(current);
      if (['SEARCHING', 'MATCHED', 'SENT', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(current.status)) {
        setViewState('TRACKING');
      }
    }

    // 3. Subscribe to real-time updates if active request exists
    if (activeReqs.length > 0) {
      const unsubscribe = ServiceRequestService.subscribeToRequest(activeReqs[0].requestId, (req) => {
        if (req) {
          setActiveRequest(req);
          if (req.status === 'COMPLETED' && viewState !== 'EVALUATION') {
            setViewState('EVALUATION');
          }
        }
      });
      return () => unsubscribe();
    }
  };

  const loadRequestHistory = async () => {
    setIsLoading(true);
    const history = await ServiceRequestService.getUserRequestHistory(userId);
    setRequestHistory(history);
    setIsLoading(false);
  };

  // Step 1: Select Category
  const handleCategorySelect = (service: ServiceModel) => {
    setSelectedService(service);
    setViewState('DESCRIPTION');
  };

  // Vraie position du client (plus de coordonnées fixes) : sert à chercher les prestataires proches.
  const getRealPosition = (): Promise<{ lat: number; lng: number } | null> =>
    new Promise(resolve => {
      if (!useGpsLocation || typeof navigator === 'undefined' || !('geolocation' in navigator)) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        pos => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
      );
    });
  const clientPosRef = useRef<{ lat: number; lng: number } | null>(null);

  // Step 2: Proceed from Description to Matching Engine
  const executeMatchingEngine = async () => {
    if (!selectedService) return;
    setIsLoading(true);
    setViewState('MATCHES');

    ServiceRequestService.authedCall('/api/services/choice/config').then(c => { if (c?.success) setChoiceCfg({ enabled: c.enabled, settings: c.settings, balance: c.balance }); }).catch(() => {});
    const pos = await getRealPosition();
    clientPosRef.current = pos;
    const lat = pos?.lat;
    const lng = pos?.lng;

    const result = await ServiceDiscoveryService.discoverSmartPartnersForService(
      selectedService.category,
      lat,
      lng,
      urgency
    );

    setMatchingResult(result);
    if (result.matches.length > 0) {
      setExpandedPartnerId(result.matches[0].partner.partnerId);
    }
    setIsLoading(false);
  };

  // Step 3: Select Partner Match -> Proceed to Recap & Wallet Verification
  const handleSelectMatch = (match: PartnerMatchScore) => {
    setSelectedMatch(match);
    setViewState('RECAP');
  };

  const choiceVisible = isModuleVisible('partner_choice') && Boolean(choiceCfg?.enabled);

  const openChoice = async (match: PartnerMatchScore) => {
    setChoiceError(null);
    const cfg = await ServiceRequestService.authedCall('/api/services/choice/config').catch(() => null);
    if (cfg?.success) setChoiceCfg({ enabled: cfg.enabled, settings: cfg.settings, balance: cfg.balance });
    setChoiceTarget(match);
  };

  // Choix payant : on crée la demande avec le prestataire choisi (jetons débités côté serveur).
  const handleChooseAndPay = async () => {
    if (!choiceTarget || !selectedService) return;
    const unconfirmedPrev = [activeRequest, ...requestHistory].some(
      r => r && r.status === 'COMPLETED' && (r as any).partnerCommission?.status === 'PENDING_CONFIRMATION'
    );
    if (unconfirmedPrev) {
      setChoiceError("Confirmez d'abord votre intervention précédente avant de faire une nouvelle demande.");
      return;
    }
    setChoiceBusy(true);
    setChoiceError(null);
    const res = await ServiceRequestService.createRequest({
      serviceId: selectedService.serviceId,
      category: selectedService.category,
      urgency,
      location: {
        lat: clientPosRef.current?.lat,
        lng: clientPosRef.current?.lng,
        address: customAddress,
        locationAvailable: Boolean(useGpsLocation && clientPosRef.current)
      },
      description: descriptionText.trim() || undefined,
      contactPhone: ((user as any)?.phone || (user as any)?.phoneNumber || '') || undefined,
      chosenPartnerId: choiceTarget.partner.partnerId,
      acceptChoiceRules: true
    });
    setChoiceBusy(false);
    if (res.success && res.request) {
      setChoiceTarget(null);
      setActiveRequest(res.request);
      setTrackTab('suivi');
      setViewState('TRACKING');
      ServiceRequestService.subscribeToRequest(res.request.requestId, (req) => {
        if (req) {
          setActiveRequest(req);
          if (req.status === 'COMPLETED') setViewState('EVALUATION');
        }
      });
    } else {
      setChoiceError(res.error || 'Choix impossible pour le moment.');
    }
  };

  // Step 4: Confirm Request & Debit / Hold Wallet
  const handleConfirmRequest = async () => {
    if (!quoteSub.active) {
      alert("⚠️ Les demandes d'intervention et de devis sont momentanément suspendues par la municipalité.");
      return;
    }
    if (!selectedService || !selectedMatch) return;

    const unconfirmedPrev = [activeRequest, ...requestHistory].some(
      r => r && r.status === 'COMPLETED' && (r as any).partnerCommission?.status === 'PENDING_CONFIRMATION'
    );
    if (unconfirmedPrev) {
      alert("Confirmez d'abord votre intervention précédente (travail fait ? accord ?) avant de faire une nouvelle demande.");
      return;
    }

    setIsLoading(true);

    // Create Service Request via Secure Sovereign POST /api/services/request
    const res = await ServiceRequestService.createRequest({
      serviceId: selectedService.serviceId,
      category: selectedService.category,
      urgency,
      location: {
        lat: clientPosRef.current?.lat,
        lng: clientPosRef.current?.lng,
        address: customAddress,
        locationAvailable: Boolean(useGpsLocation && clientPosRef.current)
      },
      description: descriptionText.trim() || undefined,
      contactPhone: ((user as any)?.phone || (user as any)?.phoneNumber || '') || undefined
    });

    if (res.success && res.request) {
      setActiveRequest(res.request);
      setViewState('SEARCHING');

      // Subscribe to real-time updates for this request (no simulated setTimeout)
      ServiceRequestService.subscribeToRequest(res.request.requestId, (req) => {
        if (req) {
          setActiveRequest(req);
          if (['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS'].includes(req.status)) {
            setViewState('TRACKING');
          } else if (req.status === 'COMPLETED' && viewState !== 'EVALUATION') {
            setViewState('EVALUATION');
          }
        }
      });
    } else {
      alert(res.error || "Erreur lors de la création de la demande de service.");
    }

    setIsLoading(false);
  };

  // Action: Partner accepts
  const handleSimulateAcceptance = async () => {
    if (!activeRequest || !activeRequest.assignedPartnerId) return;
    setIsLoading(true);
    await ServiceRequestService.updateStatus(activeRequest.requestId, 'ACCEPTED', activeRequest.assignedPartnerId);
    setIsLoading(false);
  };

  // Action: Partner rejects -> Engine fallbacks to next candidate automatically!
  const handleSimulateRejection = async () => {
    if (!activeRequest) return;
    setIsLoading(true);

    const rejected = activeRequest.rejectedPartnerIds || [];
    const currentPartnerId = activeRequest.assignedPartnerId;
    if (currentPartnerId) rejected.push(currentPartnerId);

    const candidates = activeRequest.partnerCandidates || [];
    const remaining = candidates.filter(id => !rejected.includes(id));

    if (remaining.length > 0) {
      const nextPartnerId = remaining[0];
      await ServiceRequestService.updateStatus(
        activeRequest.requestId, 
        'REJECTED', 
        nextPartnerId, 
        { rejectedPartnerIds: rejected }
      );

      // Re-send to next candidate
      setTimeout(async () => {
        await ServiceRequestService.updateStatus(
          activeRequest.requestId, 
          'SENT', 
          nextPartnerId, 
          { assignedPartnerId: nextPartnerId, matchedPartnerId: nextPartnerId }
        );
      }, 1500);
    } else {
      // All candidates rejected
      await ServiceRequestService.updateStatus(activeRequest.requestId, 'EXPIRED');
    }
    setIsLoading(false);
  };

  // Action: Advance Mission Status
  const handleAdvanceMissionStatus = async () => {
    if (!activeRequest) return;
    setIsLoading(true);

    const flowSequence: ServiceRequestStatus[] = ['ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED'];
    const currentIndex = flowSequence.indexOf(activeRequest.status);
    if (currentIndex >= 0 && currentIndex < flowSequence.length - 1) {
      const nextStatus = flowSequence[currentIndex + 1];
      await ServiceRequestService.updateStatus(activeRequest.requestId, nextStatus);

      if (nextStatus === 'COMPLETED') {
        setViewState('EVALUATION');
      }
    }
    setIsLoading(false);
  };

  // Action: User cancels request
  const handleCancelRequest = async () => {
    if (!activeRequest) return;
    setIsLoading(true);
    await ServiceRequestService.updateStatus(activeRequest.requestId, 'CANCELLED');
    setActiveRequest(null);
    setViewState('CATEGORIES');
    setIsLoading(false);
  };

  // Action: Submit Evaluation
  const handleSubmitEvaluation = async () => {
    if (!activeRequest) {
      setViewState('CATEGORIES');
      return;
    }
    setIsLoading(true);
    try {
      const token = await (auth.currentUser as any)?.getIdToken?.();
      await fetch('/api/services/request/rate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ requestId: activeRequest.requestId, stars: ratingStars, criteria, comment: ratingComment })
      });
    } catch {
      /* la note est facultative : on ne bloque pas le retour à l'accueil */
    }
    setConfirmDone(null);
    setWorkDone(null);
    setAgreed(null);
    setActiveRequest(null);
    setViewState('CATEGORIES');
    setIsLoading(false);
  };

  // Signaler un prestataire (motif obligatoire, examiné par le Fondateur)
  const handleReportPartner = async (requestId: string) => {
    if (!reportReason) {
      setReportMsg(m => ({ ...m, [requestId]: 'Choisissez un motif.' }));
      return;
    }
    setReportBusy(true);
    try {
      const token = await (auth.currentUser as any)?.getIdToken?.();
      const r = await fetch('/api/services/request/report-partner', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ requestId, reason: reportReason, details: reportDetails })
      });
      const j = await r.json().catch(() => ({}));
      setReportMsg(m => ({ ...m, [requestId]: j.success ? 'Merci. AfriSOS examine votre signalement.' : (j.error || 'Envoi impossible. Réessayez.') }));
      if (j.success) {
        setReportingId(null);
        setReportReason('');
        setReportDetails('');
      }
    } catch {
      setReportMsg(m => ({ ...m, [requestId]: 'Connexion impossible. Réessayez.' }));
    }
    setReportBusy(false);
  };

  // Navigation: Logical Back
  const handleLogicalBack = () => {
    if (viewState === 'HISTORY') setViewState('CATEGORIES');
    else if (viewState === 'EVALUATION') setViewState('CATEGORIES');
    else if (viewState === 'TRACKING') setViewState('CATEGORIES');
    else if (viewState === 'SEARCHING') setViewState('RECAP');
    else if (viewState === 'RECAP') setViewState('MATCHES');
    else if (viewState === 'MATCHES') setViewState('DESCRIPTION');
    else if (viewState === 'DESCRIPTION') setViewState('CATEGORIES');
    else if (viewState === 'PHARMACY_DUTY') setViewState('CATEGORIES');
    else onBack();
  };

  const getServiceIcon = (iconName: string) => {
    switch (iconName) {
      case 'Car': return <Car className="w-5 h-5 text-[#D4AF37]" />;
      case 'Truck': return <Truck className="w-5 h-5 text-[#D4AF37]" />;
      case 'Wrench': return <Wrench className="w-5 h-5 text-[#D4AF37]" />;
      case 'Disc': return <Disc className="w-5 h-5 text-[#D4AF37]" />;
      case 'Zap': return <Zap className="w-5 h-5 text-[#D4AF37]" />;
      case 'Key': return <Key className="w-5 h-5 text-[#D4AF37]" />;
      case 'Bike': return <Bike className="w-5 h-5 text-[#D4AF37]" />;
      case 'Fuel': return <Fuel className="w-5 h-5 text-[#D4AF37]" />;
      case 'Cross': return <Cross className="w-5 h-5 text-[#D4AF37]" />;
      case 'Stethoscope': return <Stethoscope className="w-5 h-5 text-[#D4AF37]" />;
      case 'UserCheck': return <UserCheck className="w-5 h-5 text-[#D4AF37]" />;
      default: return <Shield className="w-5 h-5 text-[#D4AF37]" />;
    }
  };

  const filteredServices = services.filter(s => 
    s.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    s.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (showPartnerSpace) {
    return <PartnerSpaceView onBack={() => setShowPartnerSpace(false)} onOpenWallet={onOpenWallet} />;
  }

  return (
    <div className="h-full flex flex-col bg-[#050505] text-[#F5F1E6] light:bg-[#FFFFFF] light:text-[#2D2821] overflow-hidden select-none">
      
      {/* ------------------- HEADER PARTAGÉ ------------------- */}
      <PageHeader
        title={
          viewState === 'CATEGORIES' ? 'Services & Dépannage' :
          viewState === 'DESCRIPTION' ? (selectedService?.name || 'Demande de Service') :
          viewState === 'MATCHES' ? 'Prestataires proches' :
          viewState === 'RECAP' ? 'Confirmation de la Demande' :
          viewState === 'SEARCHING' ? 'Recherche en cours...' :
          viewState === 'TRACKING' ? 'Suivi en Temps Réel' :
          viewState === 'EVALUATION' ? 'Évaluer la Prestation' :
          viewState === 'PHARMACY_DUTY' ? 'Pharmacie de garde' :
          'Historique des Demandes'
        }
        subtitle={
          viewState === 'CATEGORIES' ? 'Numéros d\'urgence & secours 24/7' :
          viewState === 'DESCRIPTION' ? 'Étape 2 : Description & Localisation' :
          viewState === 'MATCHES' ? 'Étape 3 : Votre demande part à tous' :
          viewState === 'RECAP' ? 'Étape 4 : Vérification & Envoi' :
          viewState === 'SEARCHING' ? 'Mise en relation sécurisée' :
          viewState === 'TRACKING' ? `Réf: ${activeRequest?.requestId || 'SOS'}` :
          viewState === 'EVALUATION' ? 'Service terminé avec succès' :
          viewState === 'PHARMACY_DUTY' ? 'Ouvertes maintenant, près de vous' :
          'Vos demandes passées'
        }
        icon={Wrench}
        onBack={handleLogicalBack}
        keepBackOnDesktop={viewState !== 'CATEGORIES'}
        className="mx-0 mt-0 rounded-none mb-0"
        rightAction={
          viewState === 'CATEGORIES' ? (
            <div className="flex items-center gap-2">
              {isFounderViewer && (
                <button
                  type="button"
                  data-testid="client-sim-switch-header"
                  onClick={() => setShowClientSim(true)}
                  className="h-[30px] px-[10px] rounded-[10px] bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] text-[10px] font-extrabold flex items-center gap-1"
                  title="Mode client (test Fondateur)"
                >
                  🧪 <span>Mode client</span>
                </button>
              )}
            <button
              onClick={() => {
                loadRequestHistory();
                setViewState('HISTORY');
              }}
              className="relative before:absolute before:-inset-[7px] before:content-[''] h-[30px] px-[10px] py-[4px] rounded-[10px] bg-white/5 light:bg-black/5 border border-[var(--gold)]/30 text-[var(--gold)] font-bold text-[11px] leading-[14px] flex items-center gap-[4px] active:scale-95 shrink-0 whitespace-nowrap cursor-pointer"
              title="Consulter l'historique"
            >
              <History className="w-[14px] h-[14px] shrink-0" />
              <span className="hidden sm:inline">Historique</span>
            </button>
            </div>
          ) : viewState === 'MATCHES' ? (
            <button 
              onClick={executeMatchingEngine}
              className="relative before:absolute before:-inset-[7px] before:content-[''] w-[30px] h-[30px] rounded-[10px] bg-white/5 light:bg-black/5 border border-[var(--gold)]/30 text-[var(--gold)] flex items-center justify-center active:scale-95 shrink-0 cursor-pointer"
              title="Rafraîchir"
            >
              <RefreshCw className={`w-[14px] h-[14px] ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          ) : undefined
        }
      />

      {/* ------------------- MAIN SCROLL CONTAINER ------------------- */}
      <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 pb-36 space-y-4">

        {/* ------------------- STATE 1: CATEGORIES ------------------- */}
        {viewState === 'CATEGORIES' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            {isFounderViewer && (
              <button
                type="button"
                data-testid="client-sim-switch"
                onClick={() => setShowClientSim(true)}
                className="w-full py-2.5 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#D4AF37] text-xs font-extrabold"
              >
                🧪 Mode client (test Fondateur) : essayer le choix du prestataire
              </button>
            )}
            
            {/* Search Input */}
            <div className="relative">
              <Search className="absolute left-3.5 top-3 w-4 h-4 text-[#B8B3A5] light:text-[#756F66]" />
              <input 
                type="text"
                placeholder="Rechercher un service (Remorquage, Dépannage, Serrurerie...)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] text-xs text-[#F5F1E6] light:text-[#2D2821] focus:outline-none focus:border-[#D4AF37]"
              />
            </div>

            {/* Pharmacie de garde : toujours visible, informationnel (pas de demande de prestataire) */}
            <button
              type="button"
              data-testid="services-pharmacy-duty-card"
              onClick={() => setViewState('PHARMACY_DUTY')}
              className="w-full p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#D4AF37]/40 flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-transform cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] flex items-center justify-center shrink-0 text-base">
                  💊
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-black block">Pharmacie de garde</span>
                  <span className="text-[10px] text-[#B8B3A5] light:text-[#756F66] block">Les pharmacies ouvertes cette nuit, à jour</span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#D4AF37] shrink-0" />
            </button>

            {/* Espace prestataire : candidature ou tableau de bord */}
            <button
              type="button"
              onClick={() => setShowPartnerSpace(true)}
              className="w-full p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#D4AF37]/40 flex items-center justify-between gap-3 text-left active:scale-[0.99] transition-transform cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] flex items-center justify-center shrink-0">
                  <Wrench className="w-4 h-4 text-[#D4AF37]" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-black block">Vous êtes prestataire ?</span>
                  <span className="text-[10px] text-[#B8B3A5] light:text-[#756F66] block">Proposez vos services ou ouvrez votre espace</span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#D4AF37] shrink-0" />
            </button>

            {/* Jetons (le Wallet en FCFA n'existe plus : on paie le prestataire directement) */}
            {showWallet && (
              <div className="p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] flex items-center justify-between" data-testid="services-token-card">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] flex items-center justify-center shrink-0">
                    <WalletIcon className="w-4 h-4 text-[#D4AF37]" />
                  </div>
                  <div>
                    <span className="text-xs text-[#B8B3A5] light:text-[#756F66] block">Mes jetons</span>
                    <span className="text-sm font-black text-[#D4AF37]">{userTokenBalance.toLocaleString('fr-FR')} jetons</span>
                  </div>
                </div>
                {onOpenWallet && (
                  <button
                    onClick={onOpenWallet}
                    className="py-2 px-3 rounded-xl bg-[#D4AF37] hover:bg-[#E6C75A] text-black font-extrabold text-xs active:scale-95 transition-transform min-h-[40px]"
                  >
                    Boutique
                  </button>
                )}
              </div>
            )}

            {/* Services List */}
            {catalogSub.active && (
              <div className="space-y-2">
                <h2 className="text-xs font-extrabold text-[#B8B3A5] light:text-[#756F66] uppercase tracking-wider px-1">
                  Catalogue de Services Disponibles
                </h2>

                {isLoading ? (
                  <div className="p-8 text-center"><Activity className="w-6 h-6 animate-spin text-[#D4AF37] mx-auto" /></div>
                ) : filteredServices.length === 0 ? (
                  <div className="p-8 text-center text-xs text-[#B8B3A5] light:text-[#756F66] bg-[#0A0A0A] light:bg-[#FFFFFF] rounded-2xl border border-[#181818] light:border-[#D8D0C2]">
                    Aucun service ne correspond à votre recherche.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5">
                    {filteredServices
                      .filter(s => s.status !== 'HIDDEN' && s.statut !== 'HIDDEN')
                      .filter(s => {
                        const isFounder = user?.role === 'FOUNDER' || user?.isCoFounder || user?.displayRole === 'COFOUNDER';
                        if (isFounder) return true;
                        if (!quoteSub.active) return false;

                        const rawStatus = s.status || s.statut || 'ACTIVE';
                        if (rawStatus !== 'ACTIVE') return false;

                        const catUpper = (s.category || '').toUpperCase();
                        const activeRealPartnersCount = realPartners.filter(p => 
                          !p.isDemo && 
                          p.status === 'ACTIVE' && 
                          p.serviceCategories?.some(c => c.toUpperCase() === catUpper)
                        ).length;

                        return activeRealPartnersCount > 0;
                      })
                      .map((service) => {
                        return (
                          <button
                            key={service.serviceId}
                            disabled={!catalogSub.active}
                            onClick={() => {
                              if (!quoteSub.active) return;
                              handleCategorySelect(service);
                            }}
                            className="w-full p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] hover:border-[#D4AF37] light:hover:border-[#D4AF37] transition-all text-left flex items-center gap-3.5 group active:scale-[0.99] shadow-sm min-h-[56px]"
                          >
                            <div className="w-11 h-11 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] flex items-center justify-center shrink-0">
                              {getServiceIcon(service.icon)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between gap-2">
                                <h3 className="font-extrabold text-xs text-[#F5F1E6] light:text-[#2D2821] truncate">{service.name}</h3>
                                <span className="text-[10px] font-medium text-[#D4AF37] bg-[#000000] light:bg-[#EDE7DA] px-2 py-0.5 rounded-md border border-[#D4AF37]/30 shrink-0">
                                  Prix estimatif, confirmé par le prestataire
                                </span>
                              </div>
                              <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66] line-clamp-1 mt-0.5">{service.description}</p>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[#B8B3A5] light:text-[#756F66] group-hover:text-[#D4AF37] transition-colors shrink-0" />
                          </button>
                        );
                      })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ------------------- PHARMACIE DE GARDE (informationnel, visible par tous) ------------------- */}
        {viewState === 'PHARMACY_DUTY' && (
          <div className="space-y-3 animate-in fade-in duration-200">
            <div className="p-3.5 rounded-2xl bg-gradient-to-br from-[#D4AF37]/15 to-transparent border border-[#D4AF37]/40">
              <p className="text-xs font-bold">💊 Pharmacies ouvertes de garde</p>
              <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66] mt-1">Liste tenue à jour par l'équipe AfriSOS. Appelez avant de vous déplacer.</p>
            </div>

            {onViewPharmacyDutyOnMap && (
              <button
                type="button"
                data-testid="pharmacy-duty-view-on-map"
                onClick={onViewPharmacyDutyOnMap}
                className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center justify-center gap-2 active:scale-[0.99] transition-transform cursor-pointer"
              >
                <MapPin className="w-4 h-4" /> Voir sur la carte
              </button>
            )}

            {!dutyPharmaciesLoaded && (
              <p className="text-center text-[11px] text-[#B8B3A5] light:text-[#756F66] py-6">Chargement…</p>
            )}

            {dutyPharmaciesLoaded && dutyPharmacies.filter(e => isOnDutyNow(e)).length === 0 && (
              <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] text-center">
                <p className="text-xs font-bold">Bientôt disponible</p>
                <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66] mt-1">Aucune pharmacie de garde renseignée pour l'instant dans votre ville.</p>
              </div>
            )}

            <div className="space-y-2">
              {dutyPharmacies.filter(e => isOnDutyNow(e)).map(ph => (
                <div key={ph.id} className="p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] flex items-center justify-center shrink-0 text-base">💊</div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-black truncate">{ph.name}</p>
                    {ph.address && <p className="text-[10.5px] text-[#B8B3A5] light:text-[#756F66] truncate">{ph.address}</p>}
                  </div>
                  {ph.phone && (
                    <CallButton
                      phone={ph.phone}
                      label={ph.name}
                      className="shrink-0 w-10 h-10 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37]"
                      title={`Appeler ${ph.name}`}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ------------------- STATE 2: DESCRIPTION & LOCATION ------------------- */}
        {viewState === 'DESCRIPTION' && selectedService && (
          <div className="space-y-4 animate-in fade-in duration-200">
            
            {/* Selected Service Card */}
            <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] flex items-center justify-center shrink-0">
                {getServiceIcon(selectedService.icon)}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-extrabold text-sm text-[#F5F1E6] light:text-[#2D2821]">{selectedService.name}</h3>
                <p className="text-xs text-[#B8B3A5] light:text-[#756F66]">{selectedService.description}</p>
              </div>
            </div>



            <div className={!quoteSub.active ? 'opacity-50 pointer-events-none select-none' : ''}>
              {/* Description Form */}
              <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] space-y-3">
                <label className="text-xs font-extrabold text-[#F5F1E6] light:text-[#2D2821] flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#D4AF37]" />
                  Description de votre besoin (Facultatif)
                </label>
                <textarea
                  value={descriptionText}
                  onChange={(e) => setDescriptionText(e.target.value)}
                  disabled={!quoteSub.active}
                  placeholder="Ex: Pneu avant droit crevé sur l'autoroute du Nord, véhicule arrêté en bande d'arrêt..."
                  rows={3}
                  className="w-full p-3 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] text-xs text-[#F5F1E6] light:text-[#2D2821] focus:outline-none focus:border-[#D4AF37] placeholder-[#B8B3A5]/50 light:placeholder-[#756F66]/50"
                />
              </div>

              {/* Urgency Selector */}
              <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] space-y-3 mt-4">
                <label className="text-xs font-extrabold text-[#F5F1E6] light:text-[#2D2821] flex items-center gap-2">
                  <Zap className="w-4 h-4 text-[#D4AF37]" />
                  Niveau d'Urgence
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['LOW', 'NORMAL', 'HIGH', 'CRITICAL'] as RequestUrgency[]).map((level) => {
                    const isActive = urgency === level;
                    const labelMap = { LOW: 'Faible', NORMAL: 'Normale', HIGH: 'Élevée', CRITICAL: '🚨 CRITIQUE' };
                    return (
                      <button
                        key={level}
                        type="button"
                        disabled={!quoteSub.active}
                        onClick={() => setUrgency(level)}
                        className={`py-2 px-1 rounded-xl text-[10px] font-extrabold border transition-all min-h-[44px] ${
                          isActive 
                            ? level === 'CRITICAL'
                              ? 'bg-rose-950 text-rose-300 border-rose-600 shadow-sm'
                              : 'bg-[#D4AF37] text-black border-[#D4AF37] shadow-sm'
                            : 'bg-[#000000] light:bg-[#EDE7DA] text-[#B8B3A5] light:text-[#756F66] border-[#181818] light:border-[#D8D0C2]'
                        }`}
                      >
                        {labelMap[level]}
                      </button>
                    );
                  })}
                </div>
                {choiceVisible && <p data-testid="urgency-notice" className="text-[10px] text-[#B8B3A5] light:text-[#756F66] mt-2 leading-snug">{URGENCY_NOTICE}</p>}
              </div>

              {/* Location Config */}
              <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] space-y-3 mt-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-extrabold text-[#F5F1E6] light:text-[#2D2821] flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#D4AF37]" />
                    Localisation d'Intervention
                  </label>
                  <button
                    type="button"
                    disabled={!quoteSub.active}
                    onClick={() => setUseGpsLocation(!useGpsLocation)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors ${
                      useGpsLocation 
                        ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800' 
                        : 'bg-amber-950/60 text-amber-400 border-amber-800'
                    }`}
                  >
                    {useGpsLocation ? 'GPS Actif' : 'GPS Masqué'}
                  </button>
                </div>

                <input
                  type="text"
                  value={customAddress}
                  disabled={!quoteSub.active}
                  onChange={(e) => setCustomAddress(e.target.value)}
                  placeholder="Adresse ou repère géographique (Ex: Abidjan, Cocody Riviera 3...)"
                  className="w-full p-3 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] text-xs text-[#F5F1E6] light:text-[#2D2821] focus:outline-none focus:border-[#D4AF37]"
                />
              </div>

              {/* Submit to Matching Engine Button */}
              <button
                type="button"
                disabled={!quoteSub.active}
                onClick={executeMatchingEngine}
                className="w-full py-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#E6C75A] text-black font-extrabold text-xs transition-all active:scale-[0.98] shadow-md flex items-center justify-center gap-2 min-h-[48px] mt-4"
              >
                <span>Lancer l'analyse AfriSOS Intelligence</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* ------------------- STATE 3: MATCHES (C7.2 CANDIDATES) ------------------- */}
        {viewState === 'MATCHES' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            
            {/* Overview Header */}
            {matchingResult && !isLoading && (
              <div className="p-3 rounded-xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] flex items-center justify-between text-xs font-mono">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#D4AF37]" />
                  <span>Confiance : <strong className="text-[#D4AF37]">{matchingResult.confidence}%</strong></span>
                </div>
                <span className="text-[10px] text-[#B8B3A5] light:text-[#756F66]">
                  {matchingResult.eligibleCandidatesCount} candidats évalués (Niveau {matchingResult.expansionLevel})
                </span>
              </div>
            )}

            {/* Candidate List */}
            {isLoading ? (
              <div className="p-12 text-center space-y-3">
                <Activity className="w-8 h-8 animate-spin text-[#D4AF37] mx-auto" />
                <p className="text-xs text-[#B8B3A5] light:text-[#756F66] font-mono">
                  Calcul déterministe des meilleurs candidats AfriSOS...
                </p>
              </div>
            ) : !matchingResult || matchingResult.matches.length === 0 ? (
              
              /* Fallback / No Partner State */
              <div className="p-6 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] text-center space-y-4">
                <div className="w-12 h-12 rounded-full bg-amber-950/40 border border-amber-800 text-amber-400 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-[#F5F1E6] light:text-[#2D2821]">Aucun partenaire disponible actuellement</h3>
                  <p className="text-xs text-[#B8B3A5] light:text-[#756F66] mt-1">
                    {matchingResult?.explanation || 'Aucun partenaire ne satisfait vos critères dans ce rayon.'}
                  </p>
                </div>
                <button
                  onClick={executeMatchingEngine}
                  className="w-full py-3 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs active:scale-[0.98]"
                >
                  Réessayer la recherche
                </button>
              </div>

            ) : (

              <div className="space-y-3">
                {matchingResult.matches.map((match, index) => {
                  const partner = match.partner;
                  const isExpanded = expandedPartnerId === partner.partnerId;

                  return (
                    <div 
                      key={partner.partnerId}
                      className={`p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border transition-all ${
                        index === 0 
                          ? 'border-[#D4AF37] shadow-lg shadow-[#D4AF37]/5' 
                          : 'border-[#181818] light:border-[#D8D0C2]'
                      }`}
                    >
                      {/* Top Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0">
                          {match.recommendedTag && (
                            <span className="inline-block px-2 py-0.5 rounded-md text-[9px] font-extrabold bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 uppercase tracking-wide">
                              {match.recommendedTag}
                            </span>
                          )}
                          {['PRO', 'PREMIUM'].includes(resolveEffectivePlanId(partner as any, normalizePartnerPlansConfig(DEFAULT_PARTNER_PLANS))) && (
                            <span data-testid="partner-recommended" className="inline-block ml-1 px-2 py-0.5 rounded-md text-[9px] font-extrabold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">⭐ Recommandé</span>
                          )}
                          <h3 className="font-extrabold text-[#F5F1E6] light:text-[#2D2821] text-sm truncate">{partner.displayName}</h3>
                          <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66] font-mono">{partner.businessName}</p>
                        </div>

                        {/* Score Badge */}
                        <div className="text-right shrink-0">
                          <span className="text-lg font-black text-[#D4AF37] leading-none block">{match.totalScore}</span>
                          <span className="text-[9px] text-[#B8B3A5] light:text-[#756F66] font-mono">/ 100 PTS</span>
                        </div>
                      </div>

                      {/* Badges Row */}
                      <div className="flex flex-wrap items-center gap-2 mt-3">
                        {partner.verificationStatus === 'VERIFIED' ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold bg-emerald-950/60 light:bg-emerald-100 text-emerald-400 light:text-emerald-800 px-2.5 py-0.5 rounded-full border border-emerald-800/80 light:border-emerald-300">
                            <CheckCircle2 className="w-3 h-3" />
                            Certifié AfriSOS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium bg-[#000000] light:bg-[#EDE7DA] text-[#B8B3A5] light:text-[#756F66] px-2 py-0.5 rounded-full border border-[#181818] light:border-[#D8D0C2]">
                            Non Vérifié
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#F5F1E6] light:text-[#2D2821] bg-[#000000] light:bg-[#EDE7DA] px-2 py-0.5 rounded-md border border-[#181818] light:border-[#D8D0C2]">
                          <MapPin className="w-3 h-3 text-[#D4AF37]" />
                          {match.distanceUnavailable ? 'Position masquée' : `${match.distanceKm} km`}
                        </span>

                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[#D4AF37] bg-[#000000] light:bg-[#EDE7DA] px-2 py-0.5 rounded-md border border-[#181818] light:border-[#D8D0C2]">
                          <Star className="w-3 h-3 fill-[#D4AF37]" />
                          {partner.rating.toFixed(1)}
                        </span>
                      </div>

                      {partnerProfileHasContent((partner as any).profile) && (
                        <div className="mt-3 pt-3 border-t border-[#181818] light:border-[#D8D0C2]">
                          <button
                            type="button"
                            onClick={() => {
                              const opening = profileOpenId !== partner.partnerId;
                              setProfileOpenId(opening ? partner.partnerId : null);
                              if (opening && partnerReviews[partner.partnerId] === undefined) {
                                const pid = partner.partnerId;
                                (async () => {
                                  try {
                                    const token = await (auth.currentUser as any)?.getIdToken?.();
                                    const r = await fetch(`/api/services/partner-reviews?partnerId=${encodeURIComponent(pid)}`, { headers: { Authorization: `Bearer ${token}` } });
                                    const j = await r.json().catch(() => ({}));
                                    setPartnerReviews(m => ({ ...m, [pid]: j.success && Array.isArray(j.reviews) ? j.reviews : [] }));
                                  } catch {
                                    setPartnerReviews(m => ({ ...m, [pid]: [] }));
                                  }
                                })();
                              }
                            }}
                            className="w-full flex items-center justify-between text-[11px] font-bold text-[#D4AF37] hover:underline cursor-pointer"
                          >
                            <span>Voir le profil et les réalisations</span>
                            <span className="font-mono text-[9px]">{profileOpenId === partner.partnerId ? 'Masquer' : 'Afficher'}</span>
                          </button>
                          {profileOpenId === partner.partnerId && (
                            <>
                            <PartnerProfileCard profile={(partner as any).profile} jobs={(partner as any).completedJobsCount} className="mt-2.5 text-[#F5F1E6] light:text-[#2D2821]" />
                            {(partnerReviews[partner.partnerId] || []).length > 0 && (
                              <div className="mt-2.5 space-y-1.5">
                                <p className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#B8B3A5] light:text-[#756F66]">Avis des clients</p>
                                {(partnerReviews[partner.partnerId] || []).map((rv, idx) => (
                                  <div key={idx} className="p-2 rounded-lg bg-[#14110f] light:bg-[#F5F1E6] border border-[#181818] light:border-[#D8D0C2] text-[11px] text-[#F5F1E6] light:text-[#2D2821]">
                                    <span className="font-black text-[#D4AF37] light:text-[#8C6D1F]">{'★'.repeat(Math.max(0, Math.min(5, rv.stars)))}</span>
                                    <span className="italic ml-1.5">« {rv.comment} »</span>
                                  </div>
                                ))}
                              </div>
                            )}
                            </>
                          )}
                        </div>
                      )}

                      {/* Explanations Accordion */}
                      {matchingSub.active && (
                        <div className={`mt-3 pt-3 border-t border-[#181818] light:border-[#D8D0C2]`}>
                          <button
                            type="button"
                            disabled={!matchingSub.active}
                            onClick={() => setExpandedPartnerId(isExpanded ? null : partner.partnerId)}
                            className="w-full flex items-center justify-between text-[11px] font-bold text-[#D4AF37] hover:underline"
                          >
                            <span className="flex items-center gap-1">
                              <Info className="w-3.5 h-3.5" />
                              Pourquoi cette recommandation ? ({match.explanations.length} critères)
                            </span>
                            <span className="font-mono text-[9px]">{isExpanded ? 'Masquer' : 'Afficher'}</span>
                          </button>

                          {isExpanded && matchingSub.active && (
                            <div className="mt-2.5 p-3 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] space-y-1.5 text-xs text-[#F5F1E6] light:text-[#2D2821]">
                              {match.explanations.map((exp, idx) => (
                                <p key={idx} className="leading-snug text-[11px] flex items-center gap-1.5">
                                  <span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37] shrink-0"></span>
                                  {exp}
                                </p>
                              ))}
                              <div className="pt-2 text-[9px] text-[#B8B3A5] light:text-[#756F66] font-mono flex justify-between border-t border-[#181818] light:border-[#D8D0C2]">
                                <span>Trust Score : {partner.trustScore}/100</span>
                                <span>Acceptation : {partner.acceptanceRate}%</span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {choiceVisible && choiceCfg && (partner as any).availability === 'AVAILABLE' && (() => {
                        const price = choicePriceFor(computeReputation(partner as any).level, choiceCfg.settings);
                        return (
                          <button
                            type="button"
                            data-testid="choose-partner"
                            onClick={() => openChoice(match)}
                            className="w-full mt-2 py-2 rounded-xl border border-[#D4AF37]/50 text-[#D4AF37] text-[11px] font-extrabold active:scale-[0.98]"
                          >
                            ⭐ Choisir ce prestataire · {price.crossedTokens > 0 && <s className="opacity-60 mr-1">{price.crossedTokens}</s>}{price.tokens} jetons
                          </button>
                        );
                      })()}

                    </div>
                  );
                })}
                <p data-testid="matches-info" className="text-[11px] text-[#B8B3A5] light:text-[#756F66] px-1">
                  Vous ne choisissez pas : votre demande est envoyée à tous ces prestataires proches et disponibles, et le premier qui accepte la prend. Les prestataires « ⭐ Recommandé » sont mis en avant.
                </p>
                <button
                  type="button"
                  data-testid="send-to-nearby"
                  onClick={() => handleSelectMatch(matchingResult.matches[0])}
                  className="w-full py-3 rounded-xl bg-[#D4AF37] hover:bg-[#E6C75A] text-black font-extrabold text-xs transition-all active:scale-[0.98] shadow-sm flex items-center justify-center gap-1.5 min-h-[44px]"
                >
                  <span>Envoyer ma demande aux prestataires proches</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

            )}
          </div>
        )}

        {/* ------------------- STATE 4: RECAP & WALLET CHECK ------------------- */}
        {viewState === 'RECAP' && selectedService && selectedMatch && (
          <div className="space-y-4 animate-in fade-in duration-200">
            
            {/* Recap Details Card */}
            <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] space-y-3">
              <h3 className="font-extrabold text-sm text-[#F5F1E6] light:text-[#2D2821] flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#D4AF37]" />
                Récapitulatif Officiel de la Demande
              </h3>

              <div className="space-y-2 text-xs text-[#F5F1E6] light:text-[#2D2821] border-t border-[#181818] light:border-[#D8D0C2] pt-3">
                <p className="flex justify-between">
                  <span className="text-[#B8B3A5] light:text-[#756F66]">Service :</span>
                  <span className="font-bold">{selectedService.name}</span>
                </p>
                <p className="flex justify-between">
                  <span className="text-[#B8B3A5] light:text-[#756F66]">Partenaire Recommandé :</span>
                  <span className="font-bold text-[#D4AF37]">{acceptedMatch.partner.displayName}</span>
                </p>
                <p className="flex justify-between">
                  <span className="text-[#B8B3A5] light:text-[#756F66]">Niveau d'Urgence :</span>
                  <span className="font-bold">{urgency}</span>
                </p>
                <p className="flex justify-between">
                  <span className="text-[#B8B3A5] light:text-[#756F66]">Lieu d'Intervention :</span>
                  <span className="font-bold truncate max-w-[200px]">{customAddress}</span>
                </p>
                {descriptionText && (
                  <p className="flex justify-between">
                    <span className="text-[#B8B3A5] light:text-[#756F66]">Note :</span>
                    <span className="italic truncate max-w-[200px]">{descriptionText}</span>
                  </p>
                )}
                <div className="border-t border-[#181818] light:border-[#D8D0C2] pt-2 flex justify-between items-center text-sm">
                  <span className="font-bold text-[#F5F1E6] light:text-[#2D2821]">Montant Estimé Service :</span>
                  <span className="font-black text-[#D4AF37] text-base">
                    {(ESTIMATED_PRICES[selectedService.category] || 3000).toLocaleString()} XOF
                  </span>
                </div>
              </div>
            </div>

            {/* Paiement direct au prestataire */}
            <div className="p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] flex items-start gap-2 text-xs" data-testid="services-direct-pay">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span className="text-[#F5F1E6] light:text-[#2D2821] leading-snug">
                Tu ne paies rien maintenant. Le montant estimé se règle directement avec le prestataire, après l'intervention.
              </span>
            </div>

            {/* Confirmation Action Button */}
            <button 
              onClick={handleConfirmRequest}
              disabled={isLoading}
              className="w-full py-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#E6C75A] text-black font-extrabold text-xs transition-all active:scale-[0.98] disabled:opacity-40 disabled:scale-100 flex items-center justify-center gap-2 shadow-md min-h-[48px]"
            >
              {isLoading ? <Activity className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              <span>Confirmer & Lancer la Demande</span>
            </button>
          </div>
        )}

        {/* ------------------- STATE 5: SEARCHING (ANIMATED RADAR) ------------------- */}
        {viewState === 'SEARCHING' && (
          <div className="p-8 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] text-center space-y-6 animate-in fade-in duration-200 my-auto">
            
            {/* Animated Pulsing Radar */}
            <div className="w-20 h-20 rounded-full bg-[#000000] light:bg-[#EDE7DA] border-2 border-[#D4AF37] flex items-center justify-center mx-auto relative">
              <Compass className="w-10 h-10 text-[#D4AF37] animate-spin" style={{ animationDuration: '4s' }} />
              <div className="absolute inset-0 rounded-full border-2 border-[#D4AF37] animate-ping opacity-30"></div>
            </div>

            <div className="space-y-1.5">
              <h3 className="font-extrabold text-base text-[#F5F1E6] light:text-[#2D2821]">
                Recherche d'un partenaire...
              </h3>
              <p className="text-xs text-[#B8B3A5] light:text-[#756F66]">
                AfriSOS Intelligence transmet votre demande prioritaire à <strong className="text-[#D4AF37]">{acceptedMatch?.partner.displayName || 'notre partenaire'}</strong>.
              </p>
            </div>

            {/* Engine Stats (Real Numbers, No Invention) */}
            <div className="p-3.5 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] text-left text-xs font-mono space-y-1.5">
              <p className="flex justify-between text-[#B8B3A5] light:text-[#756F66]">
                <span>Service Requis :</span>
                <span className="text-[#F5F1E6] light:text-[#2D2821] font-bold">{selectedService?.name}</span>
              </p>
              <p className="flex justify-between text-[#B8B3A5] light:text-[#756F66]">
                <span>Zone d'Intervention :</span>
                <span className="text-[#F5F1E6] light:text-[#2D2821] font-bold truncate max-w-[150px]">{customAddress}</span>
              </p>
              {matchingResult && (
                <p className="flex justify-between text-[#B8B3A5] light:text-[#756F66]">
                  <span>Candidats Évalués :</span>
                  <span className="text-[#D4AF37] font-bold">{matchingResult.eligibleCandidatesCount} partenaires</span>
                </p>
              )}
            </div>
          </div>
        )}

        {/* ------------------- STATE 6: TRACKING (REAL-TIME STEP MACHINE) ------------------- */}
        {viewState === 'TRACKING' && activeRequest && (
          <>
          <ChoiceTrackingPanel request={activeRequest} tab={trackTab} setTab={setTrackTab} call={ServiceRequestService.authedCall} />
          <div className={trackTab === 'chat' && ((activeRequest as any).chosenPartnerId || (activeRequest as any).assignedPartnerId) ? 'hidden' : 'space-y-4 animate-in fade-in duration-200'}>
            
            {/* Status Progress Timeline */}
            <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] space-y-4">
              
              <div className="flex items-center justify-between border-b border-[#181818] light:border-[#D8D0C2] pb-3">
                <span className="text-xs font-extrabold text-[#F5F1E6] light:text-[#2D2821] flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-[#D4AF37] animate-pulse" />
                  État de la Prestation
                </span>
                <span className="text-[10px] font-mono px-2.5 py-0.5 rounded-full bg-[#000000] light:bg-[#EDE7DA] text-[#D4AF37] border border-[#D4AF37]/30 font-bold uppercase">
                  {activeRequest.status}
                </span>
              </div>

              {/* Step Flow Bar */}
              {(() => {
                const steps: { key: ServiceRequestStatus; label: string }[] = [
                  { key: 'SENT', label: 'Transmise' },
                  { key: 'ACCEPTED', label: 'Acceptée' },
                  { key: 'EN_ROUTE', label: 'En Route' },
                  { key: 'ARRIVED', label: 'Arrivé' },
                  { key: 'IN_PROGRESS', label: 'En Cours' },
                  { key: 'COMPLETED', label: 'Terminée' }
                ];

                const order = ['SENT', 'ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'IN_PROGRESS', 'COMPLETED'];
                const currentIndex = order.indexOf(activeRequest.status);

                return (
                  <div className="grid grid-cols-6 gap-1 pt-1">
                    {steps.map((step, idx) => {
                      const isDone = idx <= currentIndex;
                      const isCurrent = idx === currentIndex;

                      return (
                        <div key={step.key} className="text-center space-y-1">
                          <div 
                            className={`h-2 rounded-full transition-all ${
                              isCurrent 
                                ? 'bg-[#D4AF37] shadow-sm shadow-[#D4AF37]/50' 
                                : isDone 
                                  ? 'bg-emerald-500' 
                                  : 'bg-[#000000] light:bg-[#EDE7DA]'
                            }`}
                          />
                          <span className={`text-[8px] sm:text-[9px] font-bold block truncate ${
                            isCurrent ? 'text-[#D4AF37]' : isDone ? 'text-emerald-400' : 'text-[#B8B3A5]/50'
                          }`}>
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* Partner Info & Location Card */}
            <div className="p-4 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold text-[#F5F1E6] light:text-[#2D2821]">Partenaire Assigné</h4>
                <span className="text-[10px] text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-800 font-bold">
                  Prestataire Partenaire
                </span>
                <PartnerTierBadge tier={(acceptedMatch?.partner as any)?.dossierTier} />
                {acceptedMatch?.partner && isModuleVisible('partner_reputation') && (
                  <PartnerReputationBadge partner={acceptedMatch.partner as any} />
                )}
              </div>

              <div className="flex items-center justify-between pt-1">
                <div>
                  <h3 className="text-sm font-extrabold text-[#F5F1E6] light:text-[#2D2821]">
                    {acceptedMatch?.partner.displayName || activeRequest.assignedPartnerId || 'Partenaire AfriSOS'}
                  </h3>
                  <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66] font-mono">
                    {hasRealPhone 
                      ? realSupportPhone 
                      : "Mise en relation directe via AfriSOS (coordonnées privées)"}
                  </p>
                </div>

                {hasRealPhone && (
                  <a 
                    href={`tel:${realSupportPhone.replace(/\s+/g, '')}`}
                    className="p-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs flex items-center gap-1.5 active:scale-95 transition-transform shadow-sm"
                  >
                    <Phone className="w-4 h-4" />
                    <span className="hidden sm:inline">Appeler</span>
                  </a>
                )}
                {hasRealPhone && partnerAccepted && (
                  <a
                    href={`https://wa.me/${realSupportPhone.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="partner-whatsapp"
                    className="p-2.5 rounded-xl bg-emerald-600 text-white font-extrabold text-xs flex items-center gap-1.5 active:scale-95 transition-transform shadow-sm"
                  >
                    <span>WhatsApp</span>
                  </a>
                )}
              </div>

              {/* Real-Time Location Status (Strict Distinction: Available vs Unavailable) */}
              <div className="p-3 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] text-xs font-mono space-y-1">
                <div className="flex items-center gap-1.5 text-[#B8B3A5] light:text-[#756F66]">
                  <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Position GPS Partenaire :</span>
                </div>
                {activeRequest.location.locationAvailable ? (
                  <p className="text-emerald-400 font-bold pl-5">
                    Actif • Zone 4, Abidjan (à {acceptedMatch?.distanceKm || '2.4'} km)
                  </p>
                ) : (
                  <p className="text-amber-400 font-bold pl-5">
                    Position GPS masquée / non communiquée
                  </p>
                )}
              </div>
            </div>

            {/* Cancel Button */}
            {['SEARCHING', 'MATCHED', 'SENT', 'ACCEPTED'].includes(activeRequest.status) && (
              <button
                onClick={handleCancelRequest}
                className="w-full py-3 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-rose-800/60 light:border-rose-300 text-rose-400 hover:text-rose-300 font-extrabold text-xs active:scale-95 transition-transform"
              >
                Annuler la demande d'assistance
              </button>
            )}

          </div>
          </>
        )}

        {/* ------------------- STATE 7: EVALUATION / RATING ------------------- */}
        {viewState === 'EVALUATION' && (
          <div className="p-6 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] space-y-5 animate-in fade-in duration-200 text-center my-auto">
            
            <div className="w-16 h-16 rounded-full bg-emerald-950/60 border-2 border-emerald-500 text-emerald-400 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>

            <div className="space-y-1">
              <h3 className="font-extrabold text-base text-[#F5F1E6] light:text-[#2D2821]">
                Intervention Terminée avec Succès
              </h3>
              <p className="text-xs text-[#B8B3A5] light:text-[#756F66]">
                Votre demande d'assistance a été finalisée. Merci d'évaluer la prestation de votre partenaire.
              </p>
            </div>

            {/* Confirmation du travail par le client : 2 questions */}
            {(activeRequest as any)?.partnerCommission?.status === 'PENDING_CONFIRMATION' && !confirmDone && (
              <div className="p-3 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 space-y-3 text-left">
                {([
                  ['Le prestataire est-il venu et a-t-il réellement fait le travail ?', workDone, setWorkDone],
                  ['Vous êtes-vous mis d\'accord avec lui (prix et travail à faire) ?', agreed, setAgreed]
                ] as const).map(([q, val, setVal]) => (
                  <div key={q} className="space-y-1.5">
                    <p className="text-xs font-bold text-[#F5F1E6] light:text-[#2D2821]">{q}</p>
                    <div className="flex gap-2">
                      {[true, false].map(opt => (
                        <button
                          key={String(opt)}
                          type="button"
                          onClick={() => (setVal as (v: boolean) => void)(opt)}
                          className={`flex-1 py-2 rounded-xl text-xs font-extrabold cursor-pointer border ${val === opt ? 'bg-[#D4AF37] text-black border-[#D4AF37]' : 'border-[#181818] light:border-[#D8D0C2] text-[#B8B3A5]'}`}
                        >
                          {opt ? 'Oui' : 'Non'}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                <button type="button" disabled={confirmBusy || workDone === null || agreed === null} onClick={handleConfirmWork} className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold text-xs disabled:opacity-50 cursor-pointer">
                  Envoyer mes réponses
                </button>
              </div>
            )}
            {confirmDone && <p className="text-xs text-[#D4AF37]">{confirmDone}</p>}

            {/* Star Rating Picker */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-[#F5F1E6] light:text-[#2D2821] block">Note globale du partenaire</label>
              <div className="flex items-center justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRatingStars(star)}
                    className="p-2 transition-transform active:scale-125"
                  >
                    <Star 
                      className={`w-7 h-7 ${
                        star <= ratingStars 
                          ? 'fill-[#D4AF37] text-[#D4AF37]' 
                          : 'text-[#B8B3A5]/40 light:text-[#756F66]/40'
                      }`} 
                    />
                  </button>
                ))}
              </div>
            </div>

            {/* Critères détaillés, façon Play Store */}
            <div className="space-y-2 text-left">
              {([
                ['punctuality', 'Ponctualité'],
                ['quality', 'Qualité du travail'],
                ['price', 'Prix respecté'],
                ['courtesy', 'Courtoisie']
              ] as const).map(([key, label]) => (
                <div key={key} className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#B8B3A5] light:text-[#756F66]">{label}</span>
                  <div className="flex">
                    {[1, 2, 3, 4, 5].map(n => (
                      <button key={n} type="button" onClick={() => setCriteria(c => ({ ...c, [key]: n }))} className="p-1">
                        <Star className={`w-5 h-5 ${n <= criteria[key] ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-[#B8B3A5]/40 light:text-[#756F66]/40'}`} />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Optional Comment Field */}
            <textarea
              value={ratingComment}
              onChange={(e) => setRatingComment(e.target.value)}
              placeholder="Commentaire facultatif sur la prestation (ex: Arrivée ponctuelle, mécanicien courtois...)"
              rows={3}
              className="w-full p-3 rounded-xl bg-[#000000] light:bg-[#EDE7DA] border border-[#181818] light:border-[#D8D0C2] text-xs text-[#F5F1E6] light:text-[#2D2821] focus:outline-none focus:border-[#D4AF37]"
            />

            {/* Submit Rating Button */}
            <button
              onClick={handleSubmitEvaluation}
              className="w-full py-3.5 rounded-xl bg-[#D4AF37] hover:bg-[#E6C75A] text-black font-extrabold text-xs transition-all active:scale-[0.98] shadow-md flex items-center justify-center gap-2"
            >
              <Send className="w-4 h-4" />
              <span>Envoyer mon évaluation</span>
            </button>
          </div>
        )}

        {/* ------------------- STATE 8: HISTORY ------------------- */}
        {viewState === 'HISTORY' && (
          <div className="space-y-4 animate-in fade-in duration-200">
            <h2 className="text-xs font-extrabold text-[#B8B3A5] light:text-[#756F66] uppercase tracking-wider px-1">
              Historique des Interventions Passées
            </h2>

            {isLoading ? (
              <div className="p-8 text-center"><Activity className="w-6 h-6 animate-spin text-[#D4AF37] mx-auto" /></div>
            ) : requestHistory.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#B8B3A5] light:text-[#756F66] bg-[#0A0A0A] light:bg-[#FFFFFF] rounded-2xl border border-[#181818] light:border-[#D8D0C2] space-y-2">
                <History className="w-8 h-8 text-[#B8B3A5] mx-auto opacity-50" />
                <p>Aucune demande passée enregistrée dans votre historique.</p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {requestHistory.map((req) => (
                  <div
                    key={req.requestId}
                    className="p-3.5 rounded-2xl bg-[#0A0A0A] light:bg-[#FFFFFF] border border-[#181818] light:border-[#D8D0C2] space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-extrabold text-xs text-[#F5F1E6] light:text-[#2D2821]">
                        {req.category}
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        req.status === 'COMPLETED' 
                          ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-800' 
                          : 'bg-rose-950/60 text-rose-400 border border-rose-800'
                      }`}>
                        {req.status}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#B8B3A5] light:text-[#756F66] font-mono">
                      {new Date(req.createdAt).toLocaleString('fr-FR')}
                    </p>

                    {req.assignedPartnerId && (
                      <div className="pt-1 space-y-1.5">
                        {reportMsg[req.requestId] && (
                          <p className="text-[11px] font-bold text-[#D4AF37] light:text-[#8C6D1F]">{reportMsg[req.requestId]}</p>
                        )}
                        {reportingId === req.requestId ? (
                          <div className="space-y-1.5">
                            <select
                              value={reportReason}
                              onChange={e => setReportReason(e.target.value)}
                              className="w-full p-2 rounded-lg text-[11px] bg-[#14110f] text-[#F5F1E6] light:bg-[#EFE9DD] light:text-[#2D2821] border border-[#D4AF37]/40"
                            >
                              <option value="">Motif du signalement…</option>
                              <option value="NO_SHOW">Ne s'est pas présenté</option>
                              <option value="OVERCHARGE">Prix abusif</option>
                              <option value="BAD_BEHAVIOR">Comportement irrespectueux</option>
                              <option value="POOR_WORK">Travail mal fait</option>
                              <option value="FRAUD">Arnaque ou fraude</option>
                              <option value="OTHER">Autre</option>
                            </select>
                            <textarea
                              value={reportDetails}
                              onChange={e => setReportDetails(e.target.value.slice(0, 500))}
                              rows={2}
                              placeholder="Expliquez en quelques mots (facultatif sauf « Autre »)"
                              className="w-full p-2 rounded-lg text-[11px] bg-[#14110f] text-[#F5F1E6] light:bg-[#EFE9DD] light:text-[#2D2821] border border-[#D4AF37]/40"
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <button type="button" disabled={reportBusy} onClick={() => setReportingId(null)} className="py-2 rounded-lg bg-[#2A2622] text-[#F5F1E6] border border-[#D4AF37]/40 light:bg-[#EFE9DD] light:text-[#2D2821] light:border-[#D8D0C2] text-[11px] font-extrabold disabled:opacity-40 cursor-pointer">Annuler</button>
                              <button type="button" disabled={reportBusy} onClick={() => handleReportPartner(req.requestId)} className="py-2 rounded-lg bg-[#D4AF37] text-black text-[11px] font-extrabold disabled:opacity-40 cursor-pointer">{reportBusy ? 'Envoi…' : 'Envoyer'}</button>
                            </div>
                          </div>
                        ) : (
                          !reportMsg[req.requestId]?.startsWith('Merci') && (
                            <button type="button" onClick={() => { setReportingId(req.requestId); setReportReason(''); setReportDetails(''); }} className="text-[11px] font-bold text-rose-400 light:text-rose-700 underline cursor-pointer">
                              Signaler le prestataire
                            </button>
                          )
                        )}
                      </div>
                    )}

                    {req.rating && (
                      <div className="flex items-center gap-1 text-xs text-[#D4AF37] pt-1">
                        <Star className="w-3.5 h-3.5 fill-[#D4AF37]" />
                        <span>{req.rating.stars} / 5</span>
                        {req.rating.comment && (
                          <span className="text-[11px] text-[#B8B3A5] light:text-[#756F66] italic ml-1 truncate">
                            "{req.rating.comment}"
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </div>
      {showClientSim && <ClientChoiceSimulation onClose={() => setShowClientSim(false)} />}
      {choiceTarget && choiceCfg && (
        <ChoiceRulesModal
          partnerName={choiceTarget.partner.displayName}
          price={choicePriceFor(computeReputation(choiceTarget.partner as any).level, choiceCfg.settings)}
          balance={choiceCfg.balance}
          urgent={isUrgentLevel(urgency)}
          windowMin={Math.round(choiceWindowMs(urgency, choiceCfg.settings) / 60000)}
          busy={choiceBusy}
          error={choiceError}
          onConfirm={handleChooseAndPay}
          onClose={() => setChoiceTarget(null)}
        />
      )}
    </div>
  );
};
