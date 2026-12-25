import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { PageHeader } from '../Navigation/PageHeader';
import {
  UserSearch,
  PhoneCall,
  AlertTriangle,
  PenLine,
  MapPin,
  Calendar,
  ShieldAlert,
  MessageSquare,
  Flag,
  Trash2,
  Camera,
  CheckCircle2,
  Clock,
  XCircle,
  Loader2,
  Lock,
  X,
  ImageOff,
  BookOpen,
  Phone,
  RefreshCw,
  History
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { assertEmailVerifiedForAction } from '../../utils/emailVerificationGuard';
import { MediaUploadService } from '../../services/MediaUploadService';
import { CITY_PRESETS } from '../../data/locations';
import { missingSinceLabel } from '../../utils/missingPosterCanvas';
import { CommuneAlertCard, FoundWall, PosterButton, ScamWarning, MissingPersonsConfig } from './MissingPersonsExtras';
import { FounderTestSwitch, getFounderTestModeForPage } from '../founder/FounderTestSwitch';
import { MissingPersonsTestBar, TestVerdict } from '../founder/MissingPersonsTestBar';
import { FounderSandboxService } from '../../utils/founderSandbox';
import { filterAndSortMissing, buildSimulatedMissing, DEFAULT_MISSING_FILTERS, MissingFilters } from '../../utils/missingPersonsFilters';

export type MissingPersonCategory =
  | 'ENFANT_MINEUR'
  | 'PERSONNE_AGEE_VULNERABLE'
  | 'VICTIME_NON_IDENTIFIEE';

export type MissingPersonGender = 'M' | 'F' | 'OTHER' | 'UNKNOWN';
export type MissingPersonRelationship = 'FAMILLE' | 'TEMOIN';
export type MissingPersonStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'FOUND' | 'ARCHIVED';

export interface MissingPersonTipItem {
  id: string;
  message: string;
  seenDistrict?: string;
  seenAt?: string;
  createdAt?: string | null;
}

export interface MissingPersonPublicItem {
  id: string;
  firstNameOrUnknown: string;
  approxAge: string;
  gender: MissingPersonGender;
  category: MissingPersonCategory;
  description: string;
  city: string;
  district: string;
  lastSeenDate: string;
  status: MissingPersonStatus;
  photoKeys: string[];
  createdAt: string | null;
  updatedAt: string | null;
  resolvedAt?: string | null;
  policeReportFiled?: boolean;
  myDeclaration?: {
    relationship: MissingPersonRelationship;
    rejectionReason: string;
  };
  tips?: MissingPersonTipItem[];
  statusHistory?: Array<{ from?: string; to?: string; at?: string; actor?: string }>;
}

interface MissingPersonsViewProps {
  onBack: () => void;
  defaultCity?: string;
  onNotify?: (msg: string) => void;
}

export const CATEGORY_LABELS: Record<MissingPersonCategory, string> = {
  ENFANT_MINEUR: 'Enfant mineur',
  PERSONNE_AGEE_VULNERABLE: 'Personne âgée ou vulnérable',
  VICTIME_NON_IDENTIFIEE: 'Victime non identifiée'
};

export const GENDER_LABELS: Record<MissingPersonGender, string> = {
  M: 'Masculin',
  F: 'Féminin',
  OTHER: 'Autre',
  UNKNOWN: 'Non précisé'
};

const MISSING_PERSON_PHOTO_ALT = 'Photo de la personne recherchée';

const getLocalDateInputMax = (): string => {
  // La Côte d'Ivoire utilise UTC+0 : le calendrier et le serveur partagent la même date civile.
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Africa/Abidjan',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const part = (type: string) => parts.find((entry) => entry.type === type)?.value || '';
  return `${part('year')}-${part('month')}-${part('day')}`;
};

const getMissingFreshness = (item: MissingPersonPublicItem): { label: string; tone: string } => {
  const reference = Date.parse(String(item.updatedAt || item.createdAt || ''));
  if (!reference || Number.isNaN(reference)) return { label: 'Date non précisée', tone: 'text-gray-400' };
  const ageDays = Math.max(0, Math.floor((Date.now() - reference) / 86400000));
  if (ageDays <= 7) return { label: 'Information récente', tone: 'text-emerald-300 light:text-emerald-700' };
  if (ageDays <= 30) return { label: 'À confirmer', tone: 'text-amber-300 light:text-amber-700' };
  return { label: 'Information ancienne', tone: 'text-red-300 light:text-red-700' };
};

export const PrivateMissingPersonPhoto: React.FC<{
  missingId: string;
  photoKey: string;
  alt: string;
  className?: string;
  getToken: () => Promise<string | null>;
  onOpenViewer?: (src: string) => void;
}> = ({ missingId, photoKey, alt, className, getToken, onOpenViewer }) => {
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setSignedUrl(null);
    setFailed(false);
    async function loadSignedUrl() {
      try {
        const token = await getToken();
        if (!token) {
          if (!cancelled) setFailed(true);
          return;
        }
        const params = new URLSearchParams({ id: missingId, key: photoKey });
        const res = await fetch(`/api/missing-persons/photo-signed-url?${params.toString()}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (!res.ok) {
          if (!cancelled) setFailed(true);
          return;
        }
        const data = await res.json();
        if (!cancelled && data.signedUrl) {
          setSignedUrl(data.signedUrl);
        } else if (!cancelled) {
          setFailed(true);
        }
      } catch {
        if (!cancelled) setFailed(true);
      }
    }
    loadSignedUrl();
    return () => {
      cancelled = true;
    };
  }, [missingId, photoKey, getToken]);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt || MISSING_PERSON_PHOTO_ALT}
        className={`flex flex-col items-center justify-center gap-1.5 bg-[#1F1F23] light:bg-[#EAE5D9] text-gray-400 light:text-[#57524D] text-xs font-medium ${className || ''}`}
      >
        <ImageOff className="w-5 h-5 opacity-80" />
        <span>Photo indisponible</span>
      </div>
    );
  }

  if (!signedUrl) {
    return (
      <div className={`flex items-center justify-center bg-[#1F1F23] light:bg-[#EAE5D9] text-gray-400 light:text-[#57524D] ${className || ''}`}>
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    );
  }

  const imgEl = (
    <img
      src={signedUrl}
      alt={alt || MISSING_PERSON_PHOTO_ALT}
      className={className}
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
    />
  );

  if (!onOpenViewer) return imgEl;

  return (
    <button
      type="button"
      onClick={() => onOpenViewer(signedUrl)}
      aria-label="Agrandir la photo de la personne recherchée"
      className="block w-full h-full p-0 border-0 bg-transparent cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37]"
    >
      {imgEl}
    </button>
  );
};

const MissingPersonPhotoGallery: React.FC<{
  missingId: string;
  photoKeys?: string[];
  getToken: () => Promise<string | null>;
  onOpenViewer: (src: string) => void;
}> = ({ missingId, photoKeys, getToken, onOpenViewer }) => {
  const keys = Array.isArray(photoKeys) ? photoKeys.filter(Boolean) : [];

  if (keys.length === 0) {
    return (
      <div
        role="img"
        aria-label={MISSING_PERSON_PHOTO_ALT}
        className="w-full aspect-[4/3] rounded-xl bg-[#1F1F23] light:bg-[#EAE5D9] border border-white/10 light:border-[#E5E0D5] flex flex-col items-center justify-center gap-1.5 text-gray-400 light:text-[#57524D] text-xs font-medium"
      >
        <ImageOff className="w-6 h-6 opacity-80" />
        <span>Aucune photo disponible</span>
      </div>
    );
  }

  const [primaryKey, ...secondaryKeys] = keys;

  return (
    <div className="w-full space-y-2">
      <div className="w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#1F1F23] light:bg-[#EAE5D9] border border-white/10 light:border-[#E5E0D5]">
        <PrivateMissingPersonPhoto
          missingId={missingId}
          photoKey={primaryKey}
          alt={MISSING_PERSON_PHOTO_ALT}
          className="w-full h-full object-cover"
          getToken={getToken}
          onOpenViewer={onOpenViewer}
        />
      </div>
      {secondaryKeys.length > 0 && (
        <div className={`grid gap-2 ${secondaryKeys.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
          {secondaryKeys.map((key) => (
            <div
              key={key}
              className="w-full aspect-[4/3] rounded-xl overflow-hidden bg-[#1F1F23] light:bg-[#EAE5D9] border border-white/10 light:border-[#E5E0D5]"
            >
              <PrivateMissingPersonPhoto
                missingId={missingId}
                photoKey={key}
                alt={MISSING_PERSON_PHOTO_ALT}
                className="w-full h-full object-cover"
                getToken={getToken}
                onOpenViewer={onOpenViewer}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const MissingPersonPhotoViewer: React.FC<{
  src: string;
  onClose: () => void;
}> = ({ src, onClose }) => {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const pushedHistoryRef = useRef(false);
  const closingRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const closeViewerOnly = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (pushedHistoryRef.current && window.history.state?.missingPersonPhotoViewer) {
      pushedHistoryRef.current = false;
      (window as any).__afrisosSuppressPhotoViewerPop = true;
      window.history.back();
    }
    onCloseRef.current();
  }, []);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    if (!window.history.state?.missingPersonPhotoViewer) {
      window.history.pushState({ missingPersonPhotoViewer: true }, '');
      pushedHistoryRef.current = true;
    }

    const handlePopState = (e: PopStateEvent) => {
      if ((window as any).__afrisosSuppressPhotoViewerPop) {
        return;
      }
      e.stopImmediatePropagation();
      pushedHistoryRef.current = false;
      closingRef.current = true;
      onCloseRef.current();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeViewerOnly();
      }
    };

    const overlayEl = overlayRef.current;
    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 1) e.preventDefault();
    };
    const handleWheel = (e: WheelEvent) => {
      if (e.ctrlKey) e.preventDefault();
    };
    const handleGesture = (e: Event) => {
      e.preventDefault();
    };

    // Phase de capture pour intercepter le bouton Retour avant le routeur global de l'application
    window.addEventListener('popstate', handlePopState, true);
    window.addEventListener('keydown', handleKeyDown);
    if (overlayEl) {
      overlayEl.addEventListener('touchmove', handleTouchMove, { passive: false });
      overlayEl.addEventListener('wheel', handleWheel, { passive: false });
      overlayEl.addEventListener('gesturestart', handleGesture, { passive: false });
      overlayEl.addEventListener('gesturechange', handleGesture, { passive: false });
    }

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('popstate', handlePopState, true);
      window.removeEventListener('keydown', handleKeyDown);
      if (overlayEl) {
        overlayEl.removeEventListener('touchmove', handleTouchMove);
        overlayEl.removeEventListener('wheel', handleWheel);
        overlayEl.removeEventListener('gesturestart', handleGesture);
        overlayEl.removeEventListener('gesturechange', handleGesture);
      }
    };
  }, [closeViewerOnly]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={overlayRef}
      role="dialog"
      aria-modal="true"
      aria-label="Aperçu photo — toucher en dehors de la photo pour revenir"
      data-testid="missing-photo-viewer"
      onClick={closeViewerOnly}
      className="fixed inset-0 z-[9999] bg-black/95 flex items-center justify-center p-4 select-none cursor-pointer"
      style={{ touchAction: 'none' }}
    >
      <img
        src={src}
        alt={MISSING_PERSON_PHOTO_ALT}
        draggable={false}
        onClick={(e) => e.stopPropagation()}
        className="max-w-full max-h-[88vh] w-auto h-auto object-contain select-none cursor-default rounded-lg"
        style={{ touchAction: 'none' }}
      />
    </div>,
    document.body
  );
};

export const MissingPersonsView: React.FC<MissingPersonsViewProps> = ({
  onBack,
  defaultCity = '',
  onNotify
}) => {
  const { isGuest, firebaseUser, triggerAuthRequiredModal, user } = useAuth();
  const [activeTab, setActiveTab] = useState<'public' | 'mine' | 'guide'>('public');
  // « Nouvelle fiche » s'ouvre en fenêtre au centre de l'écran, par-dessus la page
  const [declareOpen, setDeclareOpen] = useState(false);
  const [serverCfg, setCfg] = useState<MissingPersonsConfig>({
    guideEnabled: false, posterEnabled: false, alertsEnabled: false, wallEnabled: true, remindersEnabled: false,
    guideSteps: [], guideNumbers: []
  });
  const [cityFilter, setCityFilter] = useState<string>('');
  const [filters, setFilters] = useState<MissingFilters>(DEFAULT_MISSING_FILTERS);
  const [detailItem, setDetailItem] = useState<MissingPersonPublicItem | null>(null);
  const [viewerPhotoSrc, setViewerPhotoSrc] = useState<string | null>(null);
  const isFounderUser = FounderSandboxService.isFounder(user, firebaseUser);
  const [testOn, setTestOn] = useState<boolean>(() => getFounderTestModeForPage('missing'));
  const [verdicts, setVerdicts] = useState<Record<string, TestVerdict>>({});
  const isTestMode = isFounderUser && testOn;
  const cfg: MissingPersonsConfig = isTestMode
    ? {
        ...serverCfg,
        guideEnabled: true, posterEnabled: true, alertsEnabled: true, wallEnabled: true, remindersEnabled: true, familyNotifsEnabled: true,
        guideSteps: serverCfg.guideSteps.length ? serverCfg.guideSteps : ['Appelle la police ou la gendarmerie sans attendre.', 'Prépare une photo récente et la description.', 'Déclare la fiche ici pour qu\'elle soit vérifiée.'],
        guideNumbers: serverCfg.guideNumbers.length ? serverCfg.guideNumbers : [{ label: 'Police secours', number: '111' }]
      }
    : serverCfg;
  const [items, setItems] = useState<MissingPersonPublicItem[]>([]);
  const [myItems, setMyItems] = useState<MissingPersonPublicItem[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [followedIds, setFollowedIds] = useState<string[]>([]);
  const [foundCount, setFoundCount] = useState(0);
  const [wallRefreshKey, setWallRefreshKey] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Formulaire de déclaration
  const [firstNameOrUnknown, setFirstNameOrUnknown] = useState('');
  const [approxAge, setApproxAge] = useState('');
  const [gender, setGender] = useState<MissingPersonGender>('UNKNOWN');
  const [category, setCategory] = useState<MissingPersonCategory>('ENFANT_MINEUR');
  const [description, setDescription] = useState('');
  const [city, setCity] = useState(defaultCity || '');
  const [district, setDistrict] = useState('');
  const [lastSeenDate, setLastSeenDate] = useState('');
  const [relationship, setRelationship] = useState<MissingPersonRelationship>('FAMILLE');
  const [policeReportNumber, setPoliceReportNumber] = useState('');
  const [certifiedAccurate, setCertifiedAccurate] = useState(false);
  const [photoKeys, setPhotoKeys] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Modales "J'ai une information" & "Signaler cette fiche"
  const [tipTarget, setTipTarget] = useState<MissingPersonPublicItem | null>(null);
  const [tipMessage, setTipMessage] = useState('');
  const [tipDistrict, setTipDistrict] = useState('');
  const [tipSeenAt, setTipSeenAt] = useState('');
  const [sendingTip, setSendingTip] = useState(false);

  const [reportTarget, setReportTarget] = useState<MissingPersonPublicItem | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [sendingReport, setSendingReport] = useState(false);

  const shownItems = useMemo(
    () => filterAndSortMissing<MissingPersonPublicItem>(
      (isTestMode ? (buildSimulatedMissing() as unknown as MissingPersonPublicItem[]) : items),
      filters
    ),
    [isTestMode, items, filters]
  );
  const hasActiveFilter = !!(filters.category || filters.query.trim() || cityFilter.trim());

  const getToken = useCallback(async (): Promise<string | null> => {
    if (!firebaseUser) return null;
    try {
      return await firebaseUser.getIdToken();
    } catch {
      return null;
    }
  }, [firebaseUser]);

  const fetchFiches = useCallback(async () => {
    if (isGuest || !firebaseUser) {
      setItems([]);
      setMyItems([]);
      setFollowedIds([]);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const token = await getToken();
      if (!token) {
        setErrorMsg('Connexion requise pour consulter les avis de personnes disparues.');
        setLoading(false);
        return;
      }
      const params = new URLSearchParams({ mine: 'true' });
      if (cityFilter.trim()) {
        params.set('city', cityFilter.trim());
      }
      const res = await fetch(`/api/missing-persons?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Impossible de charger les fiches.');
      } else {
        setItems(Array.isArray(data.items) ? data.items : []);
        setMyItems(Array.isArray(data.myItems) ? data.myItems : []);
        setFollowedIds(Array.isArray(data.followedIds) ? data.followedIds.filter((id: unknown): id is string => typeof id === 'string') : []);
      }
    } catch {
      setErrorMsg('Erreur réseau lors du chargement des avis de recherche.');
    } finally {
      setLoading(false);
    }
  }, [isGuest, firebaseUser, cityFilter, getToken]);

  useEffect(() => {
    fetchFiches();
  }, [fetchFiches]);

  const handleRefreshPage = () => { void fetchFiches(); setWallRefreshKey((value) => value + 1); };

  // Ouvre automatiquement la fiche ciblée par une notification après le chargement des avis.
  useEffect(() => {
    if (!items.length && !myItems.length) return;
    let missingId = '';
    try {
      missingId = sessionStorage.getItem('afrisos_missing_person_focus') || '';
      if (missingId) sessionStorage.removeItem('afrisos_missing_person_focus');
    } catch { /* sessionStorage indisponible */ }
    if (!missingId) return;
    const publicItem = items.find((item) => item.id === missingId);
    const ownItem = myItems.find((item) => item.id === missingId);
    const target = publicItem || ownItem;
    if (target) {
      setActiveTab(publicItem ? 'public' : 'mine');
      setDetailItem(target);
    } else {
      onNotify?.('Cette fiche n’est plus disponible ou n’est pas accessible.');
    }
  }, [items, myItems, onNotify]);

  useEffect(() => {
    if (isGuest || !firebaseUser) return;
    (async () => {
      try {
        const t = await getToken(); if (!t) return;
        const r = await fetch('/api/missing-persons/config', { headers: { Authorization: `Bearer ${t}` } });
        const d = await r.json().catch(() => ({}));
        if (d?.success && d.config) setCfg(d.config);
      } catch { /* options désactivées par défaut */ }
    })();
  }, [isGuest, firebaseUser, getToken]);

  const handleOpenDeclareTab = () => {
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal('Connecte-toi pour déclarer une personne disparue.');
      return;
    }
    if (!assertEmailVerifiedForAction()) return;
    setErrorMsg(null);
    setFeedbackMsg(null);
    setDeclareOpen(true);
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal('Connecte-toi pour ajouter une photo.');
      return;
    }
    if (!assertEmailVerifiedForAction()) return;
    if (photoKeys.length >= 3) {
      setErrorMsg('Maximum 3 photos par fiche.');
      return;
    }

    setUploadingPhoto(true);
    setErrorMsg(null);
    try {
      const result = await MediaUploadService.uploadFile(file, 'missing-persons');
      if (result.success && result.objectKey) {
        setPhotoKeys((prev) => [...prev, result.objectKey!].slice(0, 3));
      } else {
        setErrorMsg(result.error || 'Échec du téléversement de la photo.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de l\'envoi de la photo.');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSubmitDeclaration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal('Connecte-toi pour envoyer une déclaration.');
      return;
    }
    if (!assertEmailVerifiedForAction()) return;

    if (!lastSeenDate || lastSeenDate > getLocalDateInputMax()) {
      setErrorMsg('La date de dernière apparition ne peut pas être postérieure à aujourd’hui.');
      return;
    }
    if (!certifiedAccurate) {
      setErrorMsg('Tu dois cocher la case certifiant que ces informations sont vraies.');
      return;
    }
    if (photoKeys.length < 1 || photoKeys.length > 3) {
      setErrorMsg('Ajoute entre 1 et 3 photos.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const token = await getToken();
      const res = await fetch('/api/missing-persons', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          firstNameOrUnknown,
          approxAge,
          gender,
          category,
          description,
          city: city.trim(),
          district: district.trim(),
          lastSeenDate,
          relationship,
          policeReportNumber,
          certifiedAccurate,
          photoKeys
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Impossible d\'enregistrer la déclaration.');
      } else {
        setFirstNameOrUnknown('');
        setApproxAge('');
        setDescription('');
        setDistrict('');
        setLastSeenDate('');
        setPoliceReportNumber('');
        setCertifiedAccurate(false);
        setPhotoKeys([]);
        setFeedbackMsg(data.message || 'Déclaration enregistrée (en attente de vérification).');
        onNotify?.('Déclaration enregistrée (en attente de validation).');
        setDeclareOpen(false);
        setActiveTab('mine');
        await fetchFiches();
      }
    } catch {
      setErrorMsg('Erreur réseau lors de l\'envoi de la déclaration.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdrawFiche = async (ficheId: string) => {
    if (isGuest || !firebaseUser) return;
    setErrorMsg(null);
    try {
      const token = await getToken();
      const res = await fetch(`/api/missing-persons/${encodeURIComponent(ficheId)}/withdraw`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Impossible de retirer cette fiche.');
      } else {
        setFeedbackMsg('Ta fiche et ses photos ont été supprimées immédiatement.');
        onNotify?.('Fiche et photos supprimées.');
        await fetchFiches();
      }
    } catch {
      setErrorMsg('Erreur réseau lors de la suppression.');
    }
  };

  const handleToggleFollow = async (item: MissingPersonPublicItem) => {
    if (isGuest || !firebaseUser) { triggerAuthRequiredModal('Connecte-toi pour suivre une fiche et recevoir ses mises à jour.'); return; }
    if (!assertEmailVerifiedForAction()) return;
    const following = !followedIds.includes(item.id);
    try {
      const token = await getToken();
      if (!token) throw new Error('Connexion expirée.');
      const response = await fetch('/api/missing-persons/' + encodeURIComponent(item.id) + '/follow', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ following }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.message || 'Impossible de modifier le suivi.');
      setFollowedIds(Array.isArray(data.followedIds) ? data.followedIds : (following ? [...followedIds, item.id] : followedIds.filter(id => id !== item.id)));
      onNotify?.(following ? 'Tu suis maintenant cette fiche. Tu seras averti de ses changements.' : 'Tu ne suis plus cette fiche.');
    } catch (error: any) { onNotify?.(error?.message || 'Erreur réseau pendant la modification du suivi.'); }
  };

  const handleResolveFiche = async (item: MissingPersonPublicItem) => {
    if (isGuest || !firebaseUser) return;
    if (!window.confirm('Confirmer que la personne a été retrouvée ? La fiche sera clôturée et retirée des avis actifs.')) return;
    const showOnWall = window.confirm('Autorises-tu aussi AfriSOS à publier cette bonne nouvelle sur le mur des personnes retrouvées ? Aucune coordonnée privée ne sera affichée.');
    try {
      const token = await getToken();
      const response = await fetch('/api/missing-persons/' + encodeURIComponent(item.id) + '/resolve', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify({ showOnWall }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) throw new Error(data.message || 'Impossible de clôturer cette fiche.');
      setDetailItem(null); setFeedbackMsg(data.message || 'Fiche clôturée.'); await fetchFiches();
    } catch (error: any) { setErrorMsg(error?.message || 'Erreur réseau pendant la clôture.'); }
  };

  const handleShareMissing = async (item: MissingPersonPublicItem) => {
    const shareText = ['AVIS DE RECHERCHE — AfriSOS', item.firstNameOrUnknown + ' • ' + item.approxAge, 'Zone : ' + item.city + ' — ' + item.district, 'Dernière apparition : ' + item.lastSeenDate, item.description, 'Si tu as une information, transmets-la dans AfriSOS. Ne partage aucune accusation ni information non vérifiée.'].join('\n');
    try {
      if (navigator.share) await navigator.share({ title: 'Avis de recherche AfriSOS', text: shareText });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(shareText); onNotify?.('Résumé de la fiche copié pour partage.'); }
      else onNotify?.('Le partage n’est pas disponible sur cet appareil.');
    } catch (error: any) { if (error?.name !== 'AbortError') onNotify?.('Impossible de partager cette fiche.'); }
  };

  const handleOpenTipModal = (item: MissingPersonPublicItem) => {
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal('Connecte-toi pour transmettre une information.');
      return;
    }
    if (!item.id.startsWith('sim-') && !assertEmailVerifiedForAction()) return;
    setTipTarget(item);
    setTipMessage('');
    setTipDistrict('');
    setTipSeenAt('');
  };

  const handleSendTip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tipTarget) return;
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal('Connecte-toi pour transmettre une information.');
      return;
    }
    if (tipTarget.id.startsWith('sim-')) {
      setTipTarget(null);
      onNotify?.('TEST : information simulée, rien n\'est envoyé.');
      return;
    }
    if (!assertEmailVerifiedForAction()) return;

    setSendingTip(true);
    setErrorMsg(null);
    try {
      const token = await getToken();
      const res = await fetch(`/api/missing-persons/${encodeURIComponent(tipTarget.id)}/tip`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          message: tipMessage,
          seenDistrict: tipDistrict,
          seenAt: tipSeenAt
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Impossible d\'envoyer cette information.');
      } else {
        setTipTarget(null);
        setFeedbackMsg('Ton information a été transmise en privé au déclarant et au Fondateur.');
        onNotify?.('Information transmise en privé.');
      }
    } catch {
      setErrorMsg('Erreur réseau lors de l\'envoi.');
    } finally {
      setSendingTip(false);
    }
  };

  const handleOpenReportModal = (item: MissingPersonPublicItem) => {
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal('Connecte-toi pour signaler une fiche.');
      return;
    }
    if (!item.id.startsWith('sim-') && !assertEmailVerifiedForAction()) return;
    setReportTarget(item);
    setReportReason('');
  };

  const handleSendReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    if (isGuest || !firebaseUser) {
      triggerAuthRequiredModal('Connecte-toi pour signaler une fiche.');
      return;
    }
    if (reportTarget.id.startsWith('sim-')) {
      setReportTarget(null);
      onNotify?.('TEST : signalement simulé, rien n\'est envoyé.');
      return;
    }
    if (!assertEmailVerifiedForAction()) return;

    setSendingReport(true);
    setErrorMsg(null);
    try {
      const token = await getToken();
      const res = await fetch(`/api/missing-persons/${encodeURIComponent(reportTarget.id)}/report`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ reason: reportReason })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setErrorMsg(data.message || 'Impossible d\'envoyer ce signalement.');
      } else {
        setReportTarget(null);
        setFeedbackMsg('Signalement transmis au Fondateur.');
      }
    } catch {
      setErrorMsg('Erreur réseau lors du signalement.');
    } finally {
      setSendingReport(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] light:bg-[#FAF7F0] text-white light:text-[#171513] pb-24">
      {/* En-tête (identique aux autres pages) */}
      <PageHeader
        title="Personnes disparues"
        subtitle="Entraide citoyenne vérifiée • Sans adresse précise ni GPS"
        icon={UserSearch}
        onBack={onBack}
        className="mx-0"
        rightAction={
          <FounderTestSwitch page="missing" isActive={testOn} onToggle={setTestOn} />
        }
      />

      <div className="max-w-3xl mx-auto p-4 space-y-4">
        {/* Bandeau obligatoire Police / Secours */}
        <div className="px-2.5 py-3 sm:p-3.5 rounded-2xl bg-red-500/10 light:bg-red-50 border border-red-500/30 light:border-red-700/30 text-red-100 light:text-red-900 space-y-2">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-red-400 light:text-red-800 shrink-0 mt-0.5" />
            <p className="text-xs font-bold leading-relaxed">
              AfriSOS ne remplace pas la police. En cas de disparition, préviens d&apos;abord les autorités.
            </p>
          </div>
          <div className="flex flex-nowrap items-center justify-between gap-1 sm:gap-2 pt-1">
            <a
              href="tel:110"
              className="flex-auto min-w-0 inline-flex items-center justify-center gap-0.5 min-[390px]:gap-1 px-1.5 sm:px-2.5 py-1.5 rounded-lg bg-red-500/20 border border-red-500/40 text-[8.5px] min-[380px]:text-[9.5px] min-[410px]:text-[10.5px] sm:text-[11px] font-bold tracking-tight whitespace-nowrap text-red-200 light:text-red-900"
            >
              <PhoneCall className="w-2.5 h-2.5 min-[390px]:w-3 min-[390px]:h-3 shrink-0" />
              <span>Police : <span className="font-mono">110 / 170</span></span>
            </a>
            <a
              href="tel:180"
              className="flex-auto min-w-0 inline-flex items-center justify-center gap-0.5 min-[390px]:gap-1 px-1.5 sm:px-2.5 py-1.5 rounded-lg bg-red-500/20 border border-red-500/40 text-[8.5px] min-[380px]:text-[9.5px] min-[410px]:text-[10.5px] sm:text-[11px] font-bold tracking-tight whitespace-nowrap text-red-200 light:text-red-900"
            >
              <PhoneCall className="w-2.5 h-2.5 min-[390px]:w-3 min-[390px]:h-3 shrink-0" />
              <span>Pompiers : <span className="font-mono">180</span></span>
            </a>
            <a
              href="tel:112"
              className="flex-auto min-w-0 inline-flex items-center justify-center gap-0.5 min-[390px]:gap-1 px-1.5 sm:px-2.5 py-1.5 rounded-lg bg-red-500/20 border border-red-500/40 text-[8.5px] min-[380px]:text-[9.5px] min-[410px]:text-[10.5px] sm:text-[11px] font-bold tracking-tight whitespace-nowrap text-red-200 light:text-red-900"
            >
              <PhoneCall className="w-2.5 h-2.5 min-[390px]:w-3 min-[390px]:h-3 shrink-0" />
              <span>Urgences : <span className="font-mono">112</span></span>
            </a>
          </div>
        </div>

        {!isGuest && firebaseUser && (
          <div className="flex justify-end">
            <button type="button" onClick={handleRefreshPage} disabled={loading} aria-label="Actualiser les données de Personnes disparues" title="Actualiser uniquement cette page" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/15 light:border-[#E5E0D5] bg-white/5 light:bg-white text-xs font-bold disabled:opacity-50">
              <RefreshCw className={loading ? 'w-3.5 h-3.5 animate-spin' : 'w-3.5 h-3.5'} /> Actualiser
            </button>
          </div>
        )}

                <div className="grid grid-cols-3 gap-2" data-testid="missing-summary">
                  <div className="rounded-xl border border-white/10 light:border-[#E5E0D5] bg-white/5 light:bg-white p-2 text-center">
                    <strong className="block text-lg font-black">{items.length}</strong><span className="text-[9px] text-gray-400 light:text-[#6B6661]">Avis actifs</span>
                  </div>
                  <div className="rounded-xl border border-white/10 light:border-[#E5E0D5] bg-white/5 light:bg-white p-2 text-center">
                    <strong className="block text-lg font-black">{myItems.length}</strong><span className="text-[9px] text-gray-400 light:text-[#6B6661]">Mes fiches</span>
                  </div>
                  <div className="rounded-xl border border-white/10 light:border-[#E5E0D5] bg-white/5 light:bg-white p-2 text-center">
                    <strong className="block text-lg font-black text-emerald-300">{foundCount}</strong><span className="text-[9px] text-gray-400 light:text-[#6B6661]">Retrouvées</span>
                  </div>
                </div>

        {/* Compte connecté obligatoire pour lire les fiches */}
        {(isGuest || !firebaseUser) ? (
          <div className="p-6 rounded-2xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] text-center space-y-3">
            <Lock className="w-8 h-8 text-amber-400 mx-auto" />
            <h2 className="text-sm font-bold">Compte connecté obligatoire</h2>
            <p className="text-xs text-gray-400 light:text-[#6B6661] max-w-md mx-auto">
              Pour protéger la dignité des personnes et éviter toute collecte abusive, la consultation des avis de recherche est réservée aux citoyens connectés.
            </p>
            <button
              onClick={() => triggerAuthRequiredModal('Connecte-toi pour consulter les avis de personnes disparues.')}
              className="px-4 py-2.5 rounded-xl bg-[#D4AF37] text-black font-bold text-xs"
            >
              Se connecter
            </button>
          </div>
        ) : (
          <>
            {/* Navigation par onglets */}
            <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2">
              <button
                onClick={() => setActiveTab('public')}
                className={`flex-auto min-w-0 px-2 sm:px-3 py-2 rounded-xl text-[10.5px] min-[400px]:text-xs font-bold leading-tight border transition-all text-center whitespace-nowrap ${
                  activeTab === 'public'
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                    : 'bg-white/5 light:bg-white border-white/10 light:border-[#E5E0D5] text-gray-300 light:text-[#171513]'
                }`}
              >
                Avis vérifiés ({items.length})
              </button>
              <button
                onClick={() => setActiveTab('mine')}
                className={`flex-auto min-w-0 px-2 sm:px-3 py-2 rounded-xl text-[10.5px] min-[400px]:text-xs font-bold leading-tight border transition-all text-center whitespace-nowrap ${
                  activeTab === 'mine'
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                    : 'bg-white/5 light:bg-white border-white/10 light:border-[#E5E0D5] text-gray-300 light:text-[#171513]'
                }`}
              >
                Mes fiches ({myItems.length})
              </button>
              <button
                onClick={() => setActiveTab('guide')}
                data-testid="missing-tab-guide"
                className={`flex-auto min-w-0 px-2 sm:px-3 py-2 rounded-xl text-[10.5px] min-[400px]:text-xs font-bold leading-tight border transition-all text-center whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                  activeTab === 'guide'
                    ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                    : 'bg-white/5 light:bg-white border-white/10 light:border-[#E5E0D5] text-gray-300 light:text-[#171513]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0 hidden min-[390px]:inline" />
                <span>Guide pratique</span>
              </button>
            </div>

            {feedbackMsg && (
              <div className="p-3 rounded-xl bg-emerald-500/15 light:bg-emerald-100 border border-emerald-400/40 light:border-emerald-700/40 text-emerald-100 light:text-[#0F5132] font-medium text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{feedbackMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-500/15 light:bg-red-100 border border-red-400/40 light:border-red-700/35 text-red-100 light:text-red-900 font-medium text-xs flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* ONGLET 1 : LISTE PUBLIQUE DES FICHES APPROUVÉES (filtre par commune uniquement, pas de recherche par nom) */}
            {activeTab === 'public' && (
              <div className="space-y-4">
                {isTestMode && (
                  <MissingPersonsTestBar
                    verdicts={verdicts}
                    onVerdict={(id, v) => setVerdicts((p) => ({ ...p, [id]: v }))}
                    onReset={() => setVerdicts({})}
                    onNotify={onNotify}
                  />
                )}
                <CommuneAlertCard cfg={cfg} getToken={getToken} onNotify={onNotify} simulate={isTestMode} />

                {/* Bandeau éditorial citoyen : illustration décorative, sans nouvelle action ni doublon du bouton Déclarer. */}
                <section className="relative isolate overflow-hidden rounded-[1.8rem] border border-[#D4AF37]/30 light:border-[#D8C99E] bg-gradient-to-br from-[#171511] via-[#211D13] to-[#100F0C] light:from-[#FFFDF7] light:via-[#F8F2E4] light:to-[#F0E8D8] px-4 py-5 sm:px-6 sm:py-6 shadow-[0_18px_45px_rgba(0,0,0,0.18)]">
                  <div className="absolute -right-8 -top-10 w-36 h-36 rounded-full border border-[#D4AF37]/10" />
                  <div className="absolute -right-2 -bottom-14 w-32 h-32 rounded-full border border-[#D4AF37]/10" />
                  <div className="relative flex flex-col sm:flex-row items-center sm:items-center gap-4 sm:gap-7">
                    <div className="relative shrink-0 w-[124px] h-[124px] sm:w-36 sm:h-36" aria-hidden="true">
                      <div className="absolute inset-1 rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/[0.07]" />
                      <div className="absolute inset-3 rounded-full border border-dashed border-[#D4AF37]/35" />
                      <div className="absolute left-1 top-7 w-10 h-10 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/45 flex items-center justify-center text-[#E8CA70]">
                        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 19c.7-3.1 3-4.8 6.5-4.8s5.8 1.7 6.5 4.8"/></svg>
                      </div>
                      <div className="absolute right-0 top-2 w-9 h-9 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/45 flex items-center justify-center text-[#E8CA70]">
                        <svg viewBox="0 0 24 24" className="w-[18px] h-[18px]" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 19c.7-3.1 3-4.8 6.5-4.8s5.8 1.7 6.5 4.8"/></svg>
                      </div>
                      <div className="absolute right-2 bottom-1 w-11 h-11 rounded-full bg-[#D4AF37]/20 border border-[#D4AF37]/55 flex items-center justify-center text-[#F0D47E]">
                        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="1.7"><circle cx="12" cy="8" r="3.2"/><path d="M5.5 19c.7-3.1 3-4.8 6.5-4.8s5.8 1.7 6.5 4.8"/></svg>
                      </div>
                      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-[#D4AF37] text-[#171511] border-[3px] border-[#211D13] light:border-[#F8F2E4] flex items-center justify-center shadow-md">
                        <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10.8" cy="10.8" r="6.2"/><path d="m15.4 15.4 4.3 4.3"/></svg>
                      </div>
                      <span className="absolute -right-1 bottom-3 min-w-5 h-5 px-1 rounded-full bg-[#F4D77F] text-[#29200A] text-[10px] font-black flex items-center justify-center border-2 border-[#211D13] light:border-[#F8F2E4]">1</span>
                    </div>
                    <div className="min-w-0 w-full sm:flex-1 space-y-2 text-center sm:text-left">
                      <span className="inline-flex items-center gap-2 text-[9px] sm:text-[10px] uppercase tracking-[0.22em] font-extrabold text-[#E2C66F] light:text-[#84651A]"><span className="w-5 h-px bg-current" /> LA VIGILANCE NOUS RASSEMBLE</span>
                      <h2 className="text-xl sm:text-2xl font-black tracking-tight leading-tight text-white light:text-[#211D13]">Chaque regard peut compter.</h2>
                      <p className="max-w-xl mx-auto sm:mx-0 text-xs sm:text-sm leading-relaxed text-white/75 light:text-[#625944]">Un avis de recherche peut concerner quelqu’un près de chez toi. Prends connaissance des informations vérifiées et transmets tout élément utile en toute confidentialité.</p>
                      <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-1">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4AF37]/25 bg-[#D4AF37]/10 px-3 py-1.5 text-[10px] font-bold text-[#F1D98D] light:text-[#725817]"><span className="w-1.5 h-1.5 rounded-full bg-[#D4AF37]" /> Avis vérifiés</span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 light:border-[#D8C99E] bg-white/5 light:bg-white/60 px-3 py-1.5 text-[10px] font-semibold text-white/75 light:text-[#625944]">Informations confidentielles</span>
                      </div>
                    </div>
                  </div>
                </section>

                <div className="flex items-center gap-2 rounded-2xl border border-white/10 light:border-[#E8E0D0] bg-white/[0.025] light:bg-white/70 p-2">
                  <div className="relative flex-1">
                    <MapPin className="w-4 h-4 text-[#D4AF37] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={cityFilter}
                      onChange={(e) => setCityFilter(e.target.value)}
                      placeholder="Filtrer par commune ou ville (ex: Cocody, Yopougon...)"
                      className="w-full pl-9 pr-3 py-3 rounded-xl bg-[#11100D]/70 light:bg-[#FFFEFA] border border-white/10 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] placeholder:text-white/35 light:placeholder:text-[#9A9285] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/35"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Catégorie"
                    value={filters.category}
                    onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value }))}
                    className="px-3 py-2.5 rounded-xl bg-[#171511] light:bg-[#FFFEFA] border border-white/10 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] min-h-[42px] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/35"
                  >
                    <option value="">Toutes les catégories</option>
                    {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <select
                    aria-label="Tri"
                    value={filters.sort}
                    onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value as MissingFilters['sort'] }))}
                    className="px-3 py-2 rounded-xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] min-h-[40px]"
                  >
                    <option value="RECENT">Disparus récemment</option>
                    <option value="OLDEST">Disparus depuis longtemps</option>
                  </select>
                  <input
                    type="text"
                    value={filters.query}
                    onChange={(e) => setFilters((f) => ({ ...f, query: e.target.value }))}
                    placeholder="Mot de la description (vêtement, signe…)"
                    className="flex-1 min-w-[160px] px-3 py-2.5 rounded-xl bg-[#171511] light:bg-[#FFFEFA] border border-white/10 light:border-[#E5E0D5] text-xs text-white light:text-[#171513] min-h-[42px] placeholder:text-white/35 light:placeholder:text-[#9A9285] focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/35"
                  />
                </div>

                {loading && !isTestMode ? (
                  <div className="p-8 text-center text-xs text-gray-400 flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Chargement des avis vérifiés...
                  </div>
                ) : shownItems.length === 0 ? (
                  <div className="relative overflow-hidden p-7 sm:p-10 rounded-[1.8rem] bg-gradient-to-br from-[#1B1915] to-[#11100D] light:from-[#FFFEFA] light:to-[#F7F1E5] border border-[#D4AF37]/25 light:border-[#E5E0D5] text-center space-y-4 shadow-[0_14px_38px_rgba(0,0,0,0.14)]">
                    <div className="relative mx-auto w-28 h-24 flex items-center justify-center" aria-hidden="true">
                      <div className="absolute w-20 h-20 rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/[0.06]" />
                      <div className="absolute w-14 h-14 rounded-full border border-dashed border-[#D4AF37]/45" />
                      <div className="relative w-11 h-11 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37]">
                        <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4.2 4.2M8 10.5h5M10.5 8v5"/></svg>
                      </div>
                      <span className="absolute right-3 top-1 w-7 h-7 rounded-full bg-[#D4AF37]/15 border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37]">
                        <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M12 3v18M3 12h18"/></svg>
                      </span>
                    </div>
                    <h3 className="text-sm font-black text-white light:text-[#211D13]">{hasActiveFilter ? 'Aucun résultat pour le moment' : 'La recherche continue ensemble'}</h3>
                    <p className="max-w-sm mx-auto text-xs leading-relaxed text-gray-400 light:text-[#6B6661]">
                      {hasActiveFilter
                        ? 'Aucune fiche ne correspond à ces critères. Modifie ta recherche ou retire un filtre.'
                        : 'Aucun avis actif à afficher pour le moment. Les nouveaux avis vérifiés apparaîtront ici.'}
                    </p>
                    {hasActiveFilter && (
                      <button
                        type="button"
                        onClick={() => { setFilters(DEFAULT_MISSING_FILTERS); setCityFilter(''); }}
                        className="px-3 py-2 rounded-xl border border-white/20 light:border-[#E5E0D5] text-xs font-bold min-h-[40px]"
                      >
                        Effacer les filtres
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {shownItems.map((item) => (
                      <div
                        key={item.id}
                        className="group relative overflow-hidden p-4 sm:p-5 rounded-[1.5rem] bg-gradient-to-br from-[#1A1916] to-[#11100E] light:from-[#FFFEFA] light:to-[#F8F4EB] border border-[#D4AF37]/20 light:border-[#E5E0D5] shadow-[0_10px_28px_rgba(0,0,0,0.12)] space-y-4 transition-all duration-200 hover:border-[#D4AF37]/45 hover:-translate-y-0.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="inline-block text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded bg-amber-500/20 light:bg-amber-100 text-amber-100 light:text-[#6B4200] border border-amber-400/40 light:border-amber-700/40 mb-1">
                              {CATEGORY_LABELS[item.category] || item.category}
                            </span>
                            <h3 className="text-base font-black">
                              {item.firstNameOrUnknown} • {item.approxAge}
                            </h3>
                            <p className="text-xs text-gray-400 light:text-[#57524D]">
                              Sexe : {GENDER_LABELS[item.gender] || item.gender}
                            </p>
                          </div>
                          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 light:bg-emerald-100 text-emerald-100 light:text-[#0F5132] border border-emerald-400/40 light:border-emerald-700/35">
                            VÉRIFIÉ
                          </span>
                        </div>

                        <MissingPersonPhotoGallery
                          missingId={item.id}
                          photoKeys={item.photoKeys}
                          getToken={getToken}
                          onOpenViewer={setViewerPhotoSrc}
                        />

                        <p className="text-xs text-gray-200 light:text-[#171513] leading-relaxed">
                          {item.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-gray-400">
                          <span className={getMissingFreshness(item).tone + ' font-semibold'}>{getMissingFreshness(item).label}</span>
                          {item.updatedAt && <span>Mis à jour : {new Date(item.updatedAt).toLocaleDateString('fr-FR')}</span>}
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-amber-400" />
                            {item.city} — {item.district}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-amber-400" />
                            Vu(e) le : {item.lastSeenDate}
                          </span>
                          <span className="font-bold text-red-300 light:text-red-800">{missingSinceLabel(item.lastSeenDate)}</span>
                          {item.policeReportFiled && (
                            <span className="px-2 py-0.5 rounded bg-sky-500/15 light:bg-sky-100 text-sky-100 light:text-sky-950 border border-sky-400/40 light:border-sky-700/35 text-[10px] font-bold">Plainte déposée</span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10 light:border-[#E5E0D5]">
                          <button
                            onClick={() => handleOpenTipModal(item)}
                            className="flex-1 py-2 px-3 rounded-xl bg-[#D4AF37]/15 light:bg-[#D4AF37]/20 border border-[#D4AF37]/40 light:border-[#A98720]/50 text-[#E6C65A] light:text-[#5C4404] text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#D4AF37]/25"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            Je l&apos;ai vu(e) / j&apos;ai une info
                          </button>
                          <button
                            onClick={() => setDetailItem(item)}
                            className="py-2 px-3 rounded-xl bg-white/5 border border-white/10 text-xs font-bold min-h-[36px]"
                          >
                            Voir la fiche
                          </button>
                          <button
                            onClick={() => handleOpenReportModal(item)}
                            className="py-2 px-3 rounded-xl bg-white/5 border border-white/10 text-gray-400 hover:text-red-400 text-xs font-bold flex items-center gap-1"
                          >
                            <Flag className="w-3.5 h-3.5" />
                            Signaler cette fiche
                          </button>
                          {cfg.posterEnabled && <PosterButton item={item} getToken={getToken} />}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'public' && <FoundWall cfg={cfg} getToken={getToken} simulate={isTestMode} onCount={setFoundCount} refreshKey={wallRefreshKey} />}

            {/* ONGLET 3 : GUIDE D'URGENCE (premiers réflexes, numéros utiles & prévention arnaques) */}
            {activeTab === 'guide' && (
              <div className="space-y-4" data-testid="missing-guide-panel">
                <div className="p-4 rounded-2xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] space-y-3">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-5 h-5 text-[#D4AF37] light:text-[#7A5900] shrink-0" />
                    <h2 className="text-sm font-black">Les premiers réflexes à adopter</h2>
                  </div>
                  <p className="text-[11px] leading-relaxed text-gray-300 light:text-[#4A4642]">
                    AfriSOS n&apos;est pas un service de police ni de secours. Ce guide rassemble seulement des rappels pratiques.
                  </p>
                  <ol className="list-decimal pl-5 space-y-2 text-xs leading-relaxed text-gray-200 light:text-[#171513]">
                    {(cfg.guideSteps.length > 0
                      ? cfg.guideSteps
                      : [
                          "Préviens immédiatement la police ou la gendarmerie la plus proche — n'attends pas 24 heures, surtout pour un enfant ou une personne vulnérable.",
                          'Rassemble une photo récente et nette, les vêtements portés, le dernier lieu connu et les signes distinctifs.',
                          'Vérifie auprès des proches, de l’école, du lieu de travail, des hôpitaux et des gares à proximité.',
                          'Tu peux ensuite publier une fiche sur AfriSOS avec le bouton « Déclarer ». Elle ne devient visible aux autres citoyens qu’après vérification.',
                          'Ne verse jamais d’argent à un inconnu et signale aux autorités toute demande suspecte.'
                        ]
                    ).map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                </div>

                <div className="p-4 rounded-2xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] space-y-2.5">
                  <h3 className="text-sm font-black flex items-center gap-2">
                    <Phone className="w-4 h-4 text-[#D4AF37] light:text-[#7A5900] shrink-0" />
                    Numéros utiles
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {[
                      { label: 'Police', number: '110' },
                      { label: 'Police / Secours', number: '170' },
                      { label: 'Pompiers', number: '180' },
                      { label: 'Urgences', number: '112' },
                      ...cfg.guideNumbers.filter(
                        (n) => !['110', '170', '180', '112'].includes(n.number.replace(/\s/g, ''))
                      )
                    ].map((entry, idx) => (
                      <a
                        key={`${entry.number}-${idx}`}
                        href={`tel:${entry.number.replace(/\s/g, '')}`}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-white/5 light:bg-[#F7F4EC] border border-white/10 light:border-[#E5E0D5] text-xs font-bold text-gray-100 light:text-[#171513] hover:border-[#D4AF37]/60"
                      >
                        <span className="truncate">{entry.label}</span>
                        <span className="font-mono text-[#D4AF37] light:text-[#7A5900] shrink-0">{entry.number}</span>
                      </a>
                    ))}
                  </div>
                </div>

                <ScamWarning />
                <div className="flex justify-start">
                  <button
                    type="button"
                    onClick={() => setActiveTab('public')}
                    className="min-h-[44px] px-3 py-3 rounded-xl border border-white/15 light:border-[#E5E0D5] bg-white/5 light:bg-[#F7F4EC] text-xs font-bold"
                  >
                    Consulter les avis vérifiés
                  </button>
                </div>
              </div>
            )}

            {/* ONGLET 2 : MES DÉCLARATIONS (avec bouton "Retirer ma fiche") */}
            {activeTab === 'mine' && (
              <div className="space-y-3">
                {myItems.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] text-center text-xs text-gray-400">
                    Tu n&apos;as aucune déclaration enregistrée.
                  </div>
                ) : (
                  myItems.map((item) => (
                    <div
                      key={item.id}
                      className="p-4 rounded-2xl bg-white/5 light:bg-white border border-white/10 light:border-[#E5E0D5] space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold">
                            {item.firstNameOrUnknown} ({item.approxAge})
                          </h3>
                          <p className="text-[11px] text-gray-400">
                            {item.city} — {item.district} • {CATEGORY_LABELS[item.category] || item.category}
                          </p>
                        </div>
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                            item.status === 'PENDING'
                              ? 'bg-amber-500/15 light:bg-amber-100 border-amber-400/40 light:border-amber-700/40 text-amber-100 light:text-[#6B4200]'
                              : item.status === 'APPROVED' || item.status === 'FOUND'
                              ? 'bg-emerald-500/15 light:bg-emerald-100 border-emerald-400/40 light:border-emerald-700/35 text-emerald-100 light:text-[#0F5132]'
                              : item.status === 'REJECTED'
                              ? 'bg-red-500/15 light:bg-red-100 border-red-400/40 light:border-red-700/35 text-red-100 light:text-red-900'
                              : 'bg-white/10 light:bg-[#EAE5D9] border-white/25 light:border-[#B8B0A0] text-gray-200 light:text-[#171513]'
                          }`}
                        >
                          {item.status === 'PENDING' && 'EN ATTENTE DE VALIDATION'}
                          {item.status === 'APPROVED' && 'PUBLIÉE'}
                          {item.status === 'REJECTED' && 'REFUSÉE'}
                          {item.status === 'FOUND' && 'RETROUVÉ(E)'}
                          {item.status === 'ARCHIVED' && 'ARCHIVÉE'}
                        </span>
                      </div>

                      {item.status === 'REJECTED' && item.myDeclaration?.rejectionReason && (
                        <div className="p-2.5 rounded-xl bg-red-500/15 light:bg-red-100 border border-red-400/40 light:border-red-700/35 text-xs font-medium text-red-100 light:text-red-900 flex items-center gap-2">
                          <XCircle className="w-4 h-4 shrink-0" />
                          <span>Motif du refus : {item.myDeclaration.rejectionReason}</span>
                        </div>
                      )}

                      {item.status === 'PENDING' && (
                        <div className="p-2.5 rounded-xl bg-amber-500/15 light:bg-amber-100 border border-amber-400/40 light:border-amber-700/40 text-xs font-medium text-amber-100 light:text-[#6B4200] flex items-center gap-2">
                          <Clock className="w-4 h-4 shrink-0" />
                          <span>
                            Ta fiche est en attente : elle n&apos;est visible par aucun autre citoyen tant qu&apos;elle n&apos;est pas validée.
                          </span>
                        </div>
                      )}

                      <MissingPersonPhotoGallery
                        missingId={item.id}
                        photoKeys={item.photoKeys}
                        getToken={getToken}
                        onOpenViewer={setViewerPhotoSrc}
                      />

                      {item.statusHistory && item.statusHistory.length > 0 && (
                        <details className="pt-2 border-t border-white/10 light:border-[#E5E0D5]">
                          <summary className="cursor-pointer text-[11px] font-bold text-gray-300 light:text-[#57524D] flex items-center gap-1.5"><History className="w-3.5 h-3.5" /> Historique des statuts ({item.statusHistory.length})</summary>
                          <ol className="mt-2 space-y-1 text-[10px] text-gray-400">
                            {item.statusHistory.map((entry, index) => <li key={index}>{entry.from || '—'} → {entry.to || '—'} · {entry.at ? new Date(entry.at).toLocaleString('fr-FR') : 'Date inconnue'}</li>)}
                          </ol>
                        </details>
                      )}

                      {item.tips && item.tips.length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-white/10 light:border-[#E5E0D5]">
                          <p className="text-[11px] font-bold text-[#E6C65A] light:text-[#6E5306]">
                            Informations reçues ({item.tips.length}) :
                          </p>
                          {item.tips.map((t) => (
                            <div key={t.id} className="p-2.5 rounded-xl bg-white/5 light:bg-[#F7F4EC] text-xs space-y-1">
                              <p>{t.message}</p>
                              {t.seenDistrict && (
                                <p className="text-[10px] text-gray-400 light:text-[#57524D]">Lieu signalé : {t.seenDistrict}</p>
                              )}
                              {t.seenAt && <p className="text-[10px] text-gray-400 light:text-[#57524D]">Observation : {new Date(t.seenAt).toLocaleString('fr-FR')}</p>}
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="pt-2 flex flex-wrap justify-end gap-2">
                        {item.status === 'APPROVED' && <button type="button" onClick={() => handleResolveFiche(item)} className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 light:text-emerald-800 text-xs font-bold">La personne a été retrouvée</button>}
                        <button
                          onClick={() => handleWithdrawFiche(item.id)}
                          className="px-3 py-1.5 rounded-xl bg-red-500/15 light:bg-red-100 border border-red-400/40 light:border-red-700/35 text-red-100 light:text-red-900 text-xs font-bold flex items-center gap-1.5 hover:bg-red-500/25 light:hover:bg-red-200"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Retirer ma fiche
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* ONGLET 3 : FORMULAIRE DE DÉCLARATION */}
            {declareOpen && typeof document !== 'undefined' && createPortal(
              <div
                className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/70 backdrop-blur-sm p-3"
                role="dialog"
                aria-modal="true"
                aria-label="Déclarer une personne disparue"
                data-testid="missing-declare-popup"
                onClick={(e) => { if (e.target === e.currentTarget) setDeclareOpen(false); }}
              >
              <form
                onSubmit={handleSubmitDeclaration}
                className="w-full max-w-lg max-h-[88vh] overflow-y-auto overscroll-contain p-4 rounded-3xl bg-[#111318] light:bg-white text-white light:text-[#171513] border border-[#D4AF37]/40 shadow-2xl space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-black uppercase tracking-wider">
                    Déclarer une personne disparue
                  </h2>
                  <button type="button" onClick={() => setDeclareOpen(false)} aria-label="Fermer" className="min-w-[44px] min-h-[44px] rounded-xl border border-white/15 light:border-[#E5E0D5] text-lg font-black">✕</button>
                </div>
                {errorMsg && (
                  <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 light:text-red-700 text-xs flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513] mb-1">
                      Prénom ou « Inconnu(e) » *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={firstNameOrUnknown}
                      onChange={(e) => setFirstNameOrUnknown(e.target.value)}
                      placeholder="Ex: Koffi ou Inconnu"
                      className="w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513] mb-1">
                      Âge approximatif *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={40}
                      value={approxAge}
                      onChange={(e) => setApproxAge(e.target.value)}
                      placeholder="Ex: 9 ans, env. 75 ans"
                      className="w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513] mb-1">
                      Catégorie obligatoire *
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as MissingPersonCategory)}
                      className="w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs"
                    >
                      <option value="ENFANT_MINEUR">Enfant mineur</option>
                      <option value="PERSONNE_AGEE_VULNERABLE">Personne âgée ou vulnérable</option>
                      <option value="VICTIME_NON_IDENTIFIEE">Victime non identifiée</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513] mb-1">
                      Sexe *
                    </label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as MissingPersonGender)}
                      className="w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs"
                    >
                      <option value="UNKNOWN">Non précisé</option>
                      <option value="M">Masculin</option>
                      <option value="F">Féminin</option>
                      <option value="OTHER">Autre</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513] mb-1">
                    Description (vêtements portés, signes particuliers) *
                  </label>
                  <textarea
                    required
                    minLength={10}
                    maxLength={800}
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Décris les vêtements, la taille approximative et les signes distinctifs (sans numéro de téléphone dans ce texte)."
                    className="w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513] mb-1">
                      Commune / Ville *
                    </label>
                    <select
                      required
                      value={CITY_PRESETS.some(c => c.name === city) ? city : (city ? '__autre' : '')}
                      onChange={(e) => { const v = e.target.value; setDistrict(''); setCity(v === '__autre' ? ' ' : v); }}
                      className="w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs"
                    >
                      <option value="">Choisir…</option>
                      {CITY_PRESETS.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                      <option value="__autre">Autre (je l&apos;écris)</option>
                    </select>
                    {city && !CITY_PRESETS.some(c => c.name === city) && (
                      <input
                        type="text" required maxLength={80} value={city.trim() ? city : ''}
                        onChange={(e) => setCity(e.target.value || ' ')}
                        placeholder="Nom de la commune ou ville"
                        className="mt-2 w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs"
                      />
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513] mb-1">
                      Quartier uniquement (sans adresse précise ni GPS) *
                    </label>
                    {(CITY_PRESETS.find(c => c.name === city)?.districts.length || 0) > 0 ? (
                      <select
                        required value={district} onChange={(e) => setDistrict(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs"
                      >
                        <option value="">Choisir…</option>
                        {CITY_PRESETS.find(c => c.name === city)!.districts.map(d => <option key={d} value={d}>{d}</option>)}
                      </select>
                    ) : (
                      <input
                        type="text" required maxLength={80} value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        placeholder="Ex: Maroc / Niangon"
                        className="w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs"
                      />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513] mb-1">
                      Date de dernière apparition *
                    </label>
                    <input
                      type="date"
                      required
                      value={lastSeenDate}
                      max={getLocalDateInputMax()}
                      onChange={(e) => setLastSeenDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513] mb-1">
                      Ton lien avec la personne *
                    </label>
                    <select
                      value={relationship}
                      onChange={(e) => setRelationship(e.target.value as MissingPersonRelationship)}
                      className="w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs"
                    >
                      <option value="FAMILLE">Membre de la famille / Proche</option>
                      <option value="TEMOIN">Témoin / Secours citoyen</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513] mb-1">
                    Numéro de plainte / main courante (facultatif — visible uniquement par le Fondateur)
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={policeReportNumber}
                    onChange={(e) => setPoliceReportNumber(e.target.value)}
                    placeholder="Ex: PV n° 2026/0412 - Commissariat du 16e"
                    className="w-full px-3 py-2 rounded-xl bg-black/40 light:bg-[#FAF7F0] border border-white/10 light:border-[#E5E0D5] text-xs"
                  />
                </div>

                {/* Téléversement de 1 à 3 photos dans le bucket privé */}
                <div className="space-y-2">
                  <label className="block text-[11px] font-bold text-gray-300 light:text-[#171513]">
                    Photos (1 à 3 obligatoires — stockées en privé jusqu&apos;à validation) *
                  </label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUploadPhoto}
                    className="hidden"
                  />
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      disabled={uploadingPhoto || photoKeys.length >= 3}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Camera className="w-4 h-4" />
                      )}
                      Ajouter une photo ({photoKeys.length}/3)
                    </button>
                    {photoKeys.map((k, idx) => (
                      <span
                        key={k}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 light:bg-emerald-100 border border-emerald-400/40 light:border-emerald-700/35 text-[11px] font-medium text-emerald-100 light:text-[#0F5132]"
                      >
                        Photo #{idx + 1} prête
                        <button
                          type="button"
                          onClick={() => setPhotoKeys((prev) => prev.filter((item) => item !== k))}
                          className="text-red-200 light:text-red-800 hover:text-red-100 ml-1"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Case obligatoire de certification */}
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-500/15 light:bg-amber-100 border border-amber-400/40 light:border-amber-700/40 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={certifiedAccurate}
                    onChange={(e) => setCertifiedAccurate(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span className="text-xs text-amber-100 light:text-[#6B4200] font-semibold leading-relaxed">
                    Je certifie que ces informations sont vraies. Une fausse déclaration peut entraîner la suppression de mon compte.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-xl bg-amber-500 text-black font-black text-xs uppercase tracking-wider hover:bg-amber-400 disabled:opacity-50"
                >
                  {submitting ? 'Envoi en cours...' : 'Envoyer pour vérification'}
                </button>
              </form>
              </div>,
              document.body
            )}
          </>
        )}
      </div>

      {/* Modale "J'ai une information" */}
      {detailItem && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setDetailItem(null)}>
          <div
            role="dialog"
            aria-label="Fiche détaillée"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto p-5 rounded-t-3xl sm:rounded-3xl bg-[#141414] light:bg-white border border-white/15 light:border-[#E5E0D5] space-y-3 text-white light:text-[#171513]"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] font-bold uppercase text-amber-300 light:text-[#8A6A12]">{CATEGORY_LABELS[detailItem.category] || detailItem.category}</span>
                <h3 className="text-lg font-black">{detailItem.firstNameOrUnknown} • {detailItem.approxAge}</h3>
              </div>
              <button type="button" aria-label="Fermer" onClick={() => setDetailItem(null)} className="w-10 h-10 rounded-full bg-white/10 light:bg-black/5 font-black">✕</button>
            </div>
            <MissingPersonPhotoGallery
              missingId={detailItem.id}
              photoKeys={detailItem.photoKeys}
              getToken={getToken}
              onOpenViewer={setViewerPhotoSrc}
            />
            <p className="text-sm leading-relaxed">{detailItem.description}</p>
            <ul className="text-xs space-y-1 text-gray-300 light:text-[#171513]">
              <li>Sexe : {GENDER_LABELS[detailItem.gender] || detailItem.gender}</li>
              <li>Lieu : {detailItem.city} — {detailItem.district}</li>
              <li>Vu(e) pour la dernière fois le : {detailItem.lastSeenDate} ({missingSinceLabel(detailItem.lastSeenDate)})</li>
              <li className={getMissingFreshness(detailItem).tone}>{getMissingFreshness(detailItem).label}{detailItem.updatedAt ? ' · mis à jour le ' + new Date(detailItem.updatedAt).toLocaleDateString('fr-FR') : ''}</li>
              <li>{detailItem.policeReportFiled ? 'Plainte déposée' : 'Plainte non précisée'}</li>
            </ul>
            <ScamWarning />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => handleToggleFollow(detailItem)} aria-pressed={followedIds.includes(detailItem.id)} className="min-h-[44px] px-3 rounded-xl border border-sky-400/30 text-sky-200 light:text-sky-800 text-xs font-bold">
                {followedIds.includes(detailItem.id) ? 'Ne plus suivre' : 'Suivre cette fiche'}
              </button>
              <button type="button" onClick={() => handleShareMissing(detailItem)} className="min-h-[44px] px-3 rounded-xl border border-white/15 text-xs font-bold">Partager</button>
              <button
                type="button"
                onClick={() => { const it = detailItem; setDetailItem(null); handleOpenTipModal(it); }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#D4AF37] text-[#171513] text-xs font-black"
              >
                Je l&apos;ai vu(e) / j&apos;ai une info
              </button>
              {cfg.posterEnabled && <PosterButton item={detailItem} getToken={getToken} />}
            </div>
          </div>
        </div>
      )}

      {tipTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleSendTip}
            className="w-full max-w-md p-5 rounded-2xl bg-[#141414] border border-white/15 space-y-3"
          >
            <h3 className="text-sm font-bold text-white">
              Transmettre une information ({tipTarget.firstNameOrUnknown})
            </h3>
            <p className="text-[11px] text-gray-400">
              Ton message sera transmis en privé au déclarant et au Fondateur. Tes coordonnées personnelles ne sont jamais affichées publiquement.
            </p>
            <ScamWarning />
            <input
              type="text"
              maxLength={100}
              value={tipDistrict}
              onChange={(e) => setTipDistrict(e.target.value)}
              placeholder="Commune / quartier où la personne a été aperçue"
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-white"
            />
            <label className="block text-[10px] text-gray-400">Date et heure approximatives de l'observation (facultatif)</label>
            <input type="datetime-local" value={tipSeenAt} onChange={(e) => setTipSeenAt(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-white" />
            <textarea
              required
              minLength={10}
              maxLength={600}
              rows={3}
              value={tipMessage}
              onChange={(e) => setTipMessage(e.target.value)}
              placeholder="Décris précisément ce que tu as vu (heure, tenue, direction...)"
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTipTarget(null)}
                className="px-3 py-2 rounded-xl bg-white/5 text-xs text-gray-300"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={sendingTip}
                className="px-4 py-2 rounded-xl bg-[#D4AF37] text-black font-bold text-xs"
              >
                {sendingTip ? 'Envoi...' : 'Envoyer en privé'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modale "Signaler cette fiche" */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <form
            onSubmit={handleSendReport}
            className="w-full max-w-md p-5 rounded-2xl bg-[#141414] border border-white/15 space-y-3"
          >
            <h3 className="text-sm font-bold text-white">
              Signaler cette fiche ({reportTarget.firstNameOrUnknown})
            </h3>
            <textarea
              required
              minLength={5}
              maxLength={400}
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Indique pourquoi cette fiche te semble abusive ou inexacte..."
              className="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="px-3 py-2 rounded-xl bg-white/5 text-xs text-gray-300"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={sendingReport}
                className="px-4 py-2 rounded-xl bg-red-500 text-white font-bold text-xs"
              >
                {sendingReport ? 'Envoi...' : 'Signaler'}
              </button>
            </div>
          </form>
        </div>
      )}
      {viewerPhotoSrc && (
        <MissingPersonPhotoViewer
          src={viewerPhotoSrc}
          onClose={() => setViewerPhotoSrc(null)}
        />
      )}
      {!declareOpen && !viewerPhotoSrc && (
        <button
          type="button"
          onClick={handleOpenDeclareTab}
          data-testid="missing-declare-fab"
          aria-label="Déclarer une personne disparue"
          title="Déclarer une personne disparue"
          className="fixed right-4 bottom-[calc(var(--afrisos-bottom-nav-h,0px)+env(safe-area-inset-bottom,0px)+16px)] z-30 w-14 h-14 rounded-full bg-amber-500 hover:bg-amber-400 active:scale-95 text-black shadow-xl shadow-amber-950/40 border-2 border-amber-300/70 flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer"
        >
          <PenLine className="w-5 h-5 -rotate-12 stroke-[2.3]" />
          <span className="text-[9px] font-black leading-none tracking-tight">Déclarer</span>
        </button>
      )}
    </div>
  );
};
