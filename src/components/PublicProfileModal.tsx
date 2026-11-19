import React, { useState, useEffect, useMemo } from 'react';
import { ShieldCheck, Activity, MapPin, CheckCircle2, Calendar, X, Quote } from 'lucide-react';
import { collection, doc, documentId, getCountFromServer, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, isFirestore } from '../config/firebase';
import { FOUNDER_UID, getPublicAuthorName, isSentinelOrFounder, isFounderAuthor, getSafePublicAvatar } from '../utils/publicIdentity';
import { PublicBadgeService, PublicBadge } from '../services/PublicBadgeService';
import { UserAvatar } from './shared/UserAvatar';
import { FounderNameBadge } from './shared/FounderNameBadge';
import { PublicationRepository } from '../repositories/PublicationRepository';
import { IncidentRepository } from '../repositories/IncidentRepository';
import { UserRepository } from '../repositories/UserRepository';
import { useLiveAvatar } from '../hooks/useLiveAvatar';
import { fetchPublicTrust, PublicTrust } from '../services/TrustPublicService';
import { InfoBubble } from './ui/InfoBubble';

export interface PublicProfileAuthor {
  authorId?: string;
  authorName?: string;
  authorPseudo?: string;
  publicPseudo?: string;
  authorAvatar?: string;
  authorAvatarFrameId?: string;
  authorAvatarAuraId?: string;
  authorAvatarAccessoryId?: string;
  authorLevel?: string;
  role?: string;
  userEmail?: string;
  authorEmail?: string;
  isOfficialNeighborhoodSentinelle?: boolean;
  city?: string;
  district?: string;
  bio?: string;
  createdAt?: string;
  totalReports?: number;
  trustScore?: number;
}

interface PublicProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  author: PublicProfileAuthor | null;
}

/**
 * Calcule localement (repli hors-ligne / synchrone) le nombre de signalements/publications d'un auteur,
 * en dédupliquant les publications et les incidents liés (incidentId / emergencyEventId / préfixe inc_).
 */
export function computeRealAuthorReportsCount(author: PublicProfileAuthor | null): number {
  if (!author) return 0;
  const targetId = (author.authorId || '').trim();
  const isTargetFounder = isFounderAuthor(author);

  const pubs = PublicationRepository.getAll();
  const incidents = IncidentRepository.getAll();
  const uniqueKeys = new Set<string>();

  for (const pub of pubs) {
    if (!pub || (pub as any).isDeleted || (pub as any).status === 'DELETED') continue;
    const matchesAuthor =
      (targetId && pub.authorId === targetId) ||
      (isTargetFounder && isFounderAuthor(pub));

    if (matchesAuthor) {
      const canonicalId = String(
        (pub as any).incidentId ||
        (pub as any).emergencyEventId ||
        pub.id ||
        ''
      ).replace(/^inc_/, '');
      if (canonicalId) {
        uniqueKeys.add(canonicalId);
      }
    }
  }

  for (const inc of incidents) {
    if (!inc || (inc as any).isDeleted || (inc as any).status === 'DELETED') continue;
    const matchesAuthor =
      (targetId && inc.authorId === targetId) ||
      (isTargetFounder && isFounderAuthor(inc));

    if (matchesAuthor) {
      const canonicalId = String(inc.id || '').replace(/^inc_/, '');
      if (canonicalId) {
        uniqueKeys.add(canonicalId);
      }
    }
  }

  return uniqueKeys.size;
}

/**
 * Interroge directement le serveur Firestore avec getCountFromServer sur `incidents` ET `publications`
 * filtrées par `authorId`, sans compter deux fois les publications miroirs d'incidents.
 *
 * Mécanisme de déduplication serveur :
 * - Tout incident est stocké dans `incidents/{inc_<timestamp>}` avec `authorId`.
 * - Toute publication autonome créée via `PublicationService.createPublication` possède un identifiant `pub_<timestamp>_<rand>`.
 * - Toute publication miroir d'incident créée dans `publications` lors d'un vote/commentaire/partage reprend
 *   l'identifiant `inc_<timestamp>` du signalement source (`documentId() >= 'inc_'` et `< 'inc_\uf8ff'`).
 * - Firestore indexe nativement `(authorId ASC, __name__ ASC)`, ce qui permet d'exécuter `getCountFromServer`
 *   sur les publications miroirs sans index composite additionnel ni téléchargement des documents :
 *   `total = count(incidents) + max(0, count(publications) - count(publications miroirs inc_*))`
 */
export async function fetchAuthorReportsCountFromServer(author: PublicProfileAuthor | null): Promise<number | null> {
  if (!author || !isFirestore(db)) return null;
  const isTargetFounder = isFounderAuthor(author);
  const rawAuthorId = (author.authorId || '').trim();
  const targetAuthorId = isTargetFounder
    ? FOUNDER_UID
    : rawAuthorId;

  if (!targetAuthorId || targetAuthorId.startsWith('guest_')) {
    return null;
  }

  try {
    const incidentsRef = collection(db, 'incidents');
    const publicationsRef = collection(db, 'publications');

    const incQuery = query(incidentsRef, where('authorId', '==', targetAuthorId));
    const pubQuery = query(publicationsRef, where('authorId', '==', targetAuthorId));
    const mirrorPubQuery = query(
      publicationsRef,
      where('authorId', '==', targetAuthorId),
      where(documentId(), '>=', 'inc_'),
      where(documentId(), '<', 'inc_\uf8ff')
    );

    const [incSnap, pubSnap, mirrorPubSnap] = await Promise.all([
      getCountFromServer(incQuery),
      getCountFromServer(pubQuery),
      getCountFromServer(mirrorPubQuery)
    ]);

    const incidentsCount = incSnap.data().count;
    const publicationsCount = pubSnap.data().count;
    const mirrorPublicationsCount = mirrorPubSnap.data().count;
    const standalonePublicationsCount = Math.max(0, publicationsCount - mirrorPublicationsCount);

    return incidentsCount + standalonePublicationsCount;
  } catch (err) {
    console.warn('[PublicProfileModal] Erreur getCountFromServer:', err);
    return null;
  }
}

export const PublicProfileModal: React.FC<PublicProfileModalProps> = ({ isOpen, onClose, author }) => {
  const [badge, setBadge] = useState<PublicBadge | null>(null);
  const [liveProfileData, setLiveProfileData] = useState<{
    bio?: string;
    city?: string;
    district?: string;
    displayName?: string;
    pseudo?: string;
    publicPseudo?: string;
    trustScore?: number;
    totalReports?: number;
    createdAt?: string;
  } | null>(null);
  const [reportsTick, setReportsTick] = useState(0);
  const [serverReportsCount, setServerReportsCount] = useState<number | null>(null);
  const [trustPublic, setTrustPublic] = useState<PublicTrust | null>(null);

  const isFounder = useMemo(() => (author ? isFounderAuthor(author) : false), [author]);

  const liveAvatarData = useLiveAvatar(
    author?.authorId,
    author ? getSafePublicAvatar(author as any, author.authorAvatar) : undefined,
    author?.authorAvatarFrameId,
    author?.authorAvatarAuraId,
    author?.authorAvatarAccessoryId
  );

  useEffect(() => {
    if (!isOpen || !author?.authorId) return;
    const unsub = PublicBadgeService.subscribeBadge(author.authorId, (b) => {
      setBadge(b);
    });
    return () => unsub();
  }, [isOpen, author?.authorId]);

  // Synchronisation réactive lors de mises à jour locales des publications ou incidents
  useEffect(() => {
    if (!isOpen) return;
    const bump = () => setReportsTick((t) => t + 1);
    const unsubPubs = PublicationRepository.subscribe(bump);
    window.addEventListener('afrisos_incidents_updated', bump);
    return () => {
      unsubPubs();
      window.removeEventListener('afrisos_incidents_updated', bump);
    };
  }, [isOpen]);

  // Comptage serveur exact via getCountFromServer sur incidents et publications (dédupliqué)
  useEffect(() => {
    if (!isOpen || !author) {
      setServerReportsCount(null);
      return;
    }
    let cancelled = false;
    fetchAuthorReportsCountFromServer(author).then((count) => {
      if (!cancelled && typeof count === 'number') {
        setServerReportsCount(count);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, author, reportsTick]);

  // Lecture temps réel des vraies informations du profil uniquement depuis les sources autorisées :
  // - Pour un profil tiers : JAMAIS d'écoute sur users/{authorId} (refusé par firestore.rules).
  // - Pour le Fondateur : lecture de la source publique publicConfig/founderProfile (allow read: if true).
  // - Pour l'utilisateur courant consultant son propre profil : lecture de son profil local / propre document.
  useEffect(() => {
    if (!isOpen || !author) {
      setLiveProfileData(null);
      return;
    }

    const unsubs: Array<() => void> = [];
    const localUser = UserRepository.get();
    const currentAuthUid = auth?.currentUser?.uid || '';
    const isOwnProfile = Boolean(
      author.authorId && (
        (currentAuthUid && author.authorId === currentAuthUid) ||
        (localUser?.id && author.authorId === localUser.id)
      )
    );

    const syncFromLocalUser = (u: any) => {
      if (!u) return;
      const isSameUser =
        (author.authorId && u.id === author.authorId) ||
        (isFounder && isFounderAuthor(u));
      if (isSameUser) {
        setLiveProfileData((prev) => ({
          ...prev,
          bio: u.bio !== undefined ? u.bio : prev?.bio,
          city: u.city || prev?.city,
          district: u.district || prev?.district,
          displayName: u.name || prev?.displayName,
          pseudo: u.pseudo || prev?.pseudo,
          publicPseudo: u.publicPseudo || prev?.publicPseudo,
          trustScore: isFounder ? 99 : (typeof u.trustScore === 'number' ? u.trustScore : prev?.trustScore),
          totalReports: typeof u.totalReports === 'number' ? u.totalReports : prev?.totalReports,
          createdAt: u.createdAt || prev?.createdAt
        }));
      }
    };

    if (isOwnProfile) {
      syncFromLocalUser(localUser);
      const handleLocalUpdate = (e: Event) => {
        const detail = (e as CustomEvent).detail || UserRepository.get();
        syncFromLocalUser(detail);
      };
      window.addEventListener('afrisos_user_updated', handleLocalUpdate);
      unsubs.push(() => window.removeEventListener('afrisos_user_updated', handleLocalUpdate));
    }

    if (isFirestore(db) && isFounder) {
      const founderPublicRef = doc(db, 'publicConfig', 'founderProfile');
      const unsubFounder = onSnapshot(
        founderPublicRef,
        (snap) => {
          if (snap.exists()) {
            const d = snap.data();
            setLiveProfileData((prev) => ({
              ...prev,
              bio: d.bio !== undefined ? d.bio : prev?.bio,
              city: d.city || prev?.city,
              district: d.district || prev?.district,
              displayName: d.displayName || prev?.displayName,
              pseudo: d.pseudo || prev?.pseudo,
              publicPseudo: d.publicPseudo || prev?.publicPseudo,
              trustScore: 99,
              createdAt: d.createdAt || prev?.createdAt
            }));
          }
        },
        () => {}
      );
      unsubs.push(unsubFounder);
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [isOpen, author, isFounder]);

  // Indicateurs de confiance réels (serveur) : indice de fiabilité et part de signalements confirmés.
  useEffect(() => {
    if (!isOpen || !author?.authorId) {
      setTrustPublic(null);
      return;
    }
    let cancelled = false;
    fetchPublicTrust(author.authorId).then((t) => { if (!cancelled) setTrustPublic(t); });
    return () => { cancelled = true; };
  }, [isOpen, author?.authorId]);

  const realTotalReports = useMemo(() => {
    void reportsTick;
    if (typeof serverReportsCount === 'number') {
      return serverReportsCount;
    }
    return computeRealAuthorReportsCount(author);
  }, [author, serverReportsCount, reportsTick]);

  if (!isOpen || !author) return null;

  const isSentinel = isSentinelOrFounder(author);
  const enrichedAuthor = {
    ...author,
    authorName: liveProfileData?.displayName || author.authorName,
    authorPseudo: liveProfileData?.pseudo || author.authorPseudo,
    publicPseudo: liveProfileData?.publicPseudo || author.publicPseudo
  };
  const displayName = getPublicAuthorName(enrichedAuthor);

  // Fiabilité : 99 % pour le compte Fondateur, sinon le vrai score ou valeur par défaut
  const reliabilityValue: number | null = isFounder ? 99 : (trustPublic?.reliability ?? null);
  const communityValue: number | null = isFounder ? 99 : (trustPublic?.communityPct ?? null);

  const resolvedCity = liveProfileData?.city || author.city || 'Abidjan';
  const resolvedDistrict = liveProfileData?.district || author.district || '';
  const generalZone = resolvedDistrict
    ? `${resolvedCity} - ${resolvedDistrict}`
    : resolvedCity;

  const resolvedBio = (liveProfileData?.bio !== undefined ? liveProfileData.bio : (author.bio || '')).trim();

  const statusBadgeText = isFounder
    ? '👑 Fondateur Suprême'
    : isSentinel
      ? (author.authorLevel || '🛡️ Sentinelle Officielle')
      : (author.authorLevel || '🌱 Citoyen Vigilant');

  return (
    <div
      data-desktop-overlay="true"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-200"
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#0D0D0D] border border-gray-200 dark:border-gray-800 p-5 shadow-2xl relative space-y-4 animate-in zoom-in-95 duration-200 text-gray-950 dark:text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:text-black dark:hover:text-white transition-all cursor-pointer"
          title="Fermer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex flex-col items-center text-center space-y-2 pt-2">
          <UserAvatar
            src={liveAvatarData.avatar || getSafePublicAvatar(author as any, author.authorAvatar)}
            frameId={liveAvatarData.frameId || author.authorAvatarFrameId}
            auraId={liveAvatarData.auraId || author.authorAvatarAuraId}
            accessoryId={liveAvatarData.accessoryId || author.authorAvatarAccessoryId}
            size={80}
          />

          <div>
            <div className="flex items-center justify-center gap-1.5">
              {isFounder ? (
                <FounderNameBadge />
              ) : (
                <>
                  <h3 className="text-base font-black font-serif text-gray-950 dark:text-white">
                    {displayName}
                  </h3>
                  {isSentinel && (
                    <span title="Sentinelle Officielle">
                      <ShieldCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
                    </span>
                  )}
                </>
              )}
            </div>

            <span
              className={`inline-block text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full mt-1 border ${
                isFounder || isSentinel
                  ? 'bg-[#D4AF37]/20 text-[#A98720] dark:text-[#D4AF37] border-[#D4AF37]/50'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 border-gray-300 dark:border-gray-700'
              }`}
            >
              {statusBadgeText}
            </span>

            {badge && badge.verified && (
              <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/40 text-xs font-black shadow-xs">
                <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>🏢 {badge.companyName ? `Compte Pro : ${badge.companyName}` : 'Compte Pro Vérifié'}</span>
              </div>
            )}
          </div>
        </div>

        {/* Description / Bio réelle enregistrée par l'utilisateur ou le Fondateur */}
        {resolvedBio && (
          <div className="p-3 rounded-2xl bg-[#D4AF37]/10 dark:bg-[#D4AF37]/5 border border-[#D4AF37]/30 text-center space-y-1">
            <div className="flex items-center justify-center gap-1 text-[10px] font-mono uppercase tracking-wider text-[#A98720] dark:text-[#D4AF37] font-bold">
              <Quote className="w-3 h-3" />
              <span>À propos</span>
            </div>
            <p className="text-xs text-gray-800 dark:text-gray-200 italic leading-relaxed break-words">
              « {resolvedBio} »
            </p>
          </div>
        )}

        {/* Anonymity Banner Notice (uniquement pour les citoyens non-Fondateur / non-Sentinelle) */}
        {!isSentinel && !isFounder && (
          <div className="p-2.5 rounded-2xl bg-amber-500/10 dark:bg-amber-500/5 border border-amber-500/20 text-center text-[10px] text-amber-800 dark:text-amber-300 font-medium">
            🔒 <strong>Protection de la vie privée :</strong> Identité masquée sous un pseudonyme permanent.
          </div>
        )}

        {/* Key Metrics Grid */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="p-3 rounded-2xl bg-gray-50 dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800 space-y-1">
            <span className="text-[10px] text-gray-500 dark:text-gray-400 font-mono uppercase flex items-center gap-1">
              <Activity className="w-3 h-3 text-[#D4AF37]" />
              <span>Signalements</span>
            </span>
            <span className="text-sm font-black font-mono text-gray-950 dark:text-white block">
              {realTotalReports}
            </span>
          </div>

          <div className="p-3 rounded-2xl bg-gray-50 dark:bg-gray-900/80 border border-gray-200 dark:border-gray-800 space-y-1">
            <span className="text-[10px] text-gray-500 dark:text-gray-400 font-mono uppercase flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
              <span>Confirmés</span>
            </span>
            <span className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400 block">
              {trustPublic && typeof trustPublic.confirmedCount === 'number' ? trustPublic.confirmedCount : '—'}
            </span>
          </div>
        </div>

        {/* Confiance : indice de fiabilité + confiance communautaire (valeurs réelles) */}
        <div className="space-y-2.5 p-3 rounded-2xl bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-800/80">
          {([
            {
              key: 'reliability',
              label: 'Indice de fiabilité',
              value: reliabilityValue,
              suffix: '/100',
              detail: trustPublic && !trustPublic.founder && trustPublic.reportsCount !== null
                ? `${trustPublic.confirmedCount ?? 0} confirmé(s), ${trustPublic.contestedCount ?? 0} contesté(s) sur ${trustPublic.reportsCount} signalement(s)`
                : null,
              help: "Note sur 100 de la qualité de ses signalements des 90 derniers jours. Elle monte quand d'autres citoyens présents sur place confirment ses signalements, et baisse quand ils sont contestés ou jugés faux. Elle ne bouge pas de plus de 10 points par jour.",
            },
            {
              key: 'community',
              label: 'Confiance communautaire',
              value: communityValue,
              suffix: ' %',
              detail: trustPublic && !trustPublic.founder && trustPublic.reportsCount
                ? `${trustPublic.confirmedCount ?? 0} signalement(s) confirmé(s) par d'autres citoyens sur ${trustPublic.reportsCount}`
                : null,
              help: "Part de ses signalements qui ont été confirmés par d'autres citoyens. Exemple : 7 signalements confirmés sur 10 = 70 %.",
            },
          ] as const).map(row => (
            <div key={row.key} className="space-y-1" data-testid={`public-trust-${row.key}`}>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1">
                  {row.label}
                  <InfoBubble variant="icon" title={row.label}>{row.help}</InfoBubble>
                </span>
                <span className="font-black font-mono text-emerald-600 dark:text-emerald-400">
                  {row.value === null ? 'Pas encore calculé' : `${row.value}${row.suffix}`}
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-gray-200 dark:bg-gray-800 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-[#A98720] via-[#D4AF37] to-emerald-400" style={{ width: `${row.value === null ? 0 : Math.max(0, Math.min(100, row.value))}%` }} />
              </div>
              {row.detail && <p className="text-[10px] text-gray-500 dark:text-gray-400">{row.detail}</p>}
            </div>
          ))}
        </div>

        {/* General Metadata */}
        <div className="p-3 rounded-2xl bg-gray-50 dark:bg-gray-900/50 border border-gray-200 dark:border-gray-800/80 space-y-2 text-xs text-gray-600 dark:text-gray-400">
          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
            <span className="truncate">
              Secteur d'action : <strong className="text-gray-900 dark:text-gray-200">{generalZone}</strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span>
              {isFounder
                ? 'Fondateur & Autorité Souveraine de la plateforme AfriSOS'
                : 'Membre actif de la communauté de sécurité civique AfriSOS'}
            </span>
          </div>
        </div>

        {/* Footer info */}
        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-2xl bg-[#D4AF37] hover:bg-[#F5D061] text-black font-black text-xs transition-all active:scale-98 cursor-pointer"
        >
          Fermer le profil
        </button>
      </div>
    </div>
  );
};
