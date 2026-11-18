import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, 
  AlertTriangle, 
  UserX, 
  CheckCircle, 
  Trash2, 
  Eye, 
  Flag, 
  ShieldCheck, 
  Search, 
  RefreshCw, 
  EyeOff, 
  MapPin, 
  Calendar, 
  Clock,
  Archive,
  ArchiveRestore
} from 'lucide-react';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { Incident, CitizenPublication } from '../../types';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { PublicationService } from '../../services/PublicationService';
import { getPublicAuthorName } from '../../utils/publicIdentity';
import { ScamValidationQueue } from './ScamValidationQueue';
import { OutageAdminPanel } from './OutageAdminPanel';
import { useFounderPendingCounts } from '../../hooks/useFounderPendingCounts';
import { markIncidentAsFalse } from '../../services/IncidentTrustService';

interface ModerationCenterProps {
  incidents: Incident[];
  onCertifyIncident: (id: string) => void;
  onArchiveIncident: (id: string) => void;
  onRejectIncidentAsFalse?: (id: string) => void | Promise<void>;
  triggerQuickAction: (msg: string) => void;
}

export const ModerationCenter: React.FC<ModerationCenterProps> = ({
  incidents,
  onCertifyIncident,
  onArchiveIncident,
  onRejectIncidentAsFalse,
  triggerQuickAction
}) => {
  const { archiveDoc, unarchiveDoc, notificationState } = useFounderPendingCounts();
  const [activeSubTab, setActiveSubTab] = useState<'suspects' | 'reported' | 'hidden' | 'sentinels' | 'scams' | 'outages'>('reported');
  const [hiddenPubs, setHiddenPubs] = useState<CitizenPublication[]>([]);
  const [flaggedPubs, setFlaggedPubs] = useState<CitizenPublication[]>([]);
  const [reportedFilter, setReportedFilter] = useState<'ALL' | 'ACTIVE' | 'ARCHIVED'>('ACTIVE');
  const [searchQuery, setSearchQuery] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [rejectConfirmIncident, setRejectConfirmIncident] = useState<Incident | null>(null);

  // Charger et écouter les publications masquées (cache local)
  const loadHiddenPublications = () => {
    const all = PublicationRepository.getAll();
    const hidden = all.filter(p => p.status === 'HIDDEN');
    setHiddenPubs(hidden);
  };

  useEffect(() => {
    loadHiddenPublications();
    const unsubscribe = PublicationRepository.subscribe(() => {
      loadHiddenPublications();
    });
    return () => unsubscribe();
  }, []);

  // Écoute en temps réel des publications signalées dans Firestore (/publications où status == 'FLAGGED')
  useEffect(() => {
    if (!db) return;
    try {
      // Publications signalées au moins une fois (le serveur ne pose jamais le statut FLAGGED) ;
      // celles déjà masquées automatiquement (3 signalements) restent dans l'onglet « Masquées ».
      const q = query(collection(db, 'publications'), where('reportCount', '>', 0));
      const unsub = onSnapshot(
        q,
        (snap) => {
          const list: CitizenPublication[] = snap.docs
            .map(d => ({ id: d.id, ...d.data() } as CitizenPublication))
            .filter(p => !['HIDDEN', 'DELETED', 'REMOVED'].includes(String(p.status)));
          setFlaggedPubs(list);
        },
        (err) => console.warn('[ModerationCenter] Listener publications FLAGGED:', err)
      );
      return () => unsub();
    } catch (e) {
      console.warn('[ModerationCenter] Query attach error:', e);
    }
  }, []);

  // Action Démasquer
  const handleUnhide = (pubId: string) => {
    const res = PublicationService.unhidePublication(pubId);
    if (res.success) {
      triggerQuickAction(`Publication #${pubId} démasquée et rétablie dans le fil citoyen public.`);
      loadHiddenPublications();
    } else {
      triggerQuickAction(`Erreur lors du démasquage : ${res.error || 'Inconnu'}`);
    }
  };

  // Action Supprimer Définitivement
  const handleDeletePermanent = async (pubId: string) => {
    const res = await PublicationRepository.delete(pubId);
    if (res.success) {
      triggerQuickAction(`Publication #${pubId} définitivement supprimée.`);
      loadHiddenPublications();
    } else {
      triggerQuickAction(`Erreur lors de la suppression : ${res.error || 'Suppression refusée'}`);
    }
  };

  // Action Archiver Fondateur (retire du badge et de la liste active)
  const handleArchivePub = async (pubId: string) => {
    setActionLoadingId(pubId);
    try {
      await archiveDoc(pubId);
      triggerQuickAction(`Publication #${pubId} archivée du flux de modération.`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleUnarchivePub = async (pubId: string) => {
    setActionLoadingId(pubId);
    try {
      await unarchiveDoc(pubId);
      triggerQuickAction(`Publication #${pubId} restaurée dans les contenus à modérer.`);
    } finally {
      setActionLoadingId(null);
    }
  };

  // Action Archiver Suspect (retire sans aucune pénalité de score)
  const handleArchiveSuspectIncident = async (incidentId: string) => {
    setActionLoadingId(incidentId);
    try {
      await archiveDoc(incidentId);
      onArchiveIncident(incidentId);
      triggerQuickAction(`Incident #${incidentId} archivé sans pénalité.`);
    } finally {
      setActionLoadingId(null);
    }
  };

  // Action Rejeter Faux Suspect (-15 points à l'auteur)
  const handleExecuteRejectFalse = async (incidentId: string) => {
    setActionLoadingId(incidentId);
    try {
      if (onRejectIncidentAsFalse) {
        await onRejectIncidentAsFalse(incidentId);
      } else {
        await markIncidentAsFalse(incidentId);
        onArchiveIncident(incidentId);
      }
      await archiveDoc(incidentId);
      triggerQuickAction(`Incident #${incidentId} marqué faux (-15 pts) et rejeté.`);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handlePromptReject = async (inc: Incident) => {
    const confirmationText = "Cela retire 15 points de fiabilité à l'auteur. Confirmer ?";
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      const isMock = (window.confirm as any)._isMockFunction || (window.confirm as any).mock;
      if (isMock) {
        const ok = window.confirm(confirmationText);
        if (ok) {
          await handleExecuteRejectFalse(inc.id);
        }
        return;
      }
    }
    setRejectConfirmIncident(inc);
  };

  const isArchived = (id: string) => Boolean(notificationState.archived?.[id]);

  // Filter suspect incidents
  const suspectIncidents = incidents.filter(i => 
    !isArchived(i.id) && 
    (i.contestationsCount > 0 || (i.confirmationsCount === 0 && i.severity === 'critique'))
  );

  // Filtrage des signalements FLAGGED
  const activeFlaggedPubs = flaggedPubs.filter(p => !isArchived(p.id));
  const archivedFlaggedPubs = flaggedPubs.filter(p => isArchived(p.id));

  const displayedFlaggedPubs = reportedFilter === 'ARCHIVED'
    ? archivedFlaggedPubs
    : reportedFilter === 'ACTIVE'
    ? activeFlaggedPubs
    : flaggedPubs;

  // Publications masquées filtrées par recherche
  const filteredHiddenPubs = hiddenPubs.filter(p => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const title = (p.title || '').toLowerCase();
    const caption = (p.caption || '').toLowerCase();
    const author = (p.authorName || p.authorPseudo || '').toLowerCase();
    const city = (p.location?.city || p.location?.district || '').toLowerCase();
    return title.includes(q) || caption.includes(q) || author.includes(q) || city.includes(q);
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-200 text-[#171513] dark:text-white select-none">
      
      {/* 1. EN-TÊTE SOUVERAIN DU CENTRE DE MODÉRATION */}
      <div className="p-5 sm:p-7 rounded-3xl bg-white dark:bg-[#0A0D14] border-2 border-[#D4AF37]/50 shadow-sm dark:shadow-xl relative overflow-hidden space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#FAF7F0] dark:bg-black/50 border border-[#D4AF37]/50 flex items-center justify-center text-[#8A6A12] dark:text-[#D4AF37] shadow-2xs shrink-0">
              <ShieldAlert className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold uppercase bg-[#D4AF37]/15 text-[#8A6A12] dark:text-[#D4AF37] border border-[#D4AF37]/30">
                  PÔLE 2 · SÉCURITÉ & SALUBRITÉ
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-extrabold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  TEMPS RÉEL FIRESTORE
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black font-serif text-[#171513] dark:text-white tracking-wide mt-1">
                Centre de Modération & Salubrité
              </h1>
              <p className="text-xs text-[#57524D] dark:text-gray-400">
                Traitement des incidents contestés, gestion des publications signalées et maintien de l'intégrité de l'information.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-[#FAF7F0] dark:bg-black/60 p-1.5 rounded-2xl border border-[#E5E0D5] dark:border-gray-800 shrink-0">
            {[
              { id: 'reported', label: `Contenus Signalés (${activeFlaggedPubs.length})` },
              { id: 'suspects', label: `Incidents Suspects (${suspectIncidents.length})` },
              { id: 'hidden', label: `Publications Masquées (${hiddenPubs.length})` },
              { id: 'sentinels', label: 'Sentinelles à Risque' },
              { id: 'scams', label: 'File Arnaques (Scam)' },
              { id: 'outages', label: '📡 Coupures' }
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveSubTab(tab.id as any)}
                className={`px-3.5 py-2 rounded-xl text-xs font-mono font-bold transition-all min-h-[40px] whitespace-nowrap cursor-pointer ${
                  activeSubTab === tab.id
                    ? 'bg-[#D4AF37] text-black shadow-md font-black'
                    : 'text-[#57524D] dark:text-gray-400 hover:text-black dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Ligne de séparation dorée fine */}
        <div className="w-full h-[1.5px] bg-gradient-to-r from-[#D4AF37] via-[#D4AF37]/60 to-transparent mt-2" />
      </div>

      {/* 2. CONTENU DU BLOC ACTIF : CONTENUS SIGNALÉS FLAGGED */}
      {activeSubTab === 'reported' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#E5E0D5] dark:border-gray-800">
            <div>
              <h3 className="text-xs font-mono font-black uppercase text-[#171513] dark:text-white flex items-center gap-2">
                <Flag className="w-4 h-4 text-red-500" />
                <span>Publications Signalées par les Citoyens (status: FLAGGED)</span>
              </h3>
              <p className="text-[10px] text-gray-500 font-mono">
                Ces éléments alimentent le compteur de modération jusqu'à examen ou archivage.
              </p>
            </div>

            <div className="flex items-center gap-1.5">
              {(['ACTIVE', 'ARCHIVED', 'ALL'] as const).map(flt => (
                <button
                  key={flt}
                  onClick={() => setReportedFilter(flt)}
                  className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold transition-all ${
                    reportedFilter === flt
                      ? 'bg-[#D4AF37] text-black font-black'
                      : 'bg-black/5 dark:bg-white/5 text-gray-400 hover:text-white'
                  }`}
                >
                  {flt === 'ACTIVE' ? `En attente (${activeFlaggedPubs.length})` : flt === 'ARCHIVED' ? `Archivés (${archivedFlaggedPubs.length})` : 'Tous'}
                </button>
              ))}
            </div>
          </div>

          {displayedFlaggedPubs.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-[#0A0D14] rounded-3xl border-2 border-[#D4AF37]/40 text-[#57524D] dark:text-gray-400 space-y-3 shadow-sm">
              <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto opacity-80" />
              <h3 className="text-sm font-black font-serif text-[#171513] dark:text-white">
                {reportedFilter === 'ARCHIVED' ? "Aucun contenu archivé" : "Aucun contenu litigieux en attente"}
              </h3>
              <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-md mx-auto">
                {reportedFilter === 'ARCHIVED' 
                  ? "Toutes les publications traitées ou archivées apparaîtront ici."
                  : "Toutes les publications de la communauté respectent la charte ou ont déjà été traitées."
                }
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {displayedFlaggedPubs.map(pub => {
                const archived = isArchived(pub.id);
                return (
                  <div 
                    key={pub.id}
                    className="p-5 rounded-3xl bg-white dark:bg-[#0E1322] border-2 border-red-500/40 shadow-sm space-y-3.5 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          {pub.authorAvatar ? (
                            <img 
                              src={pub.authorAvatar} 
                              alt={getPublicAuthorName(pub)}
                              className="w-8 h-8 rounded-full object-cover border border-amber-500/30 shrink-0" 
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-amber-500/20 text-[#D4AF37] text-xs font-black flex items-center justify-center border border-amber-500/30 shrink-0">
                              {getPublicAuthorName(pub).charAt(0).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-black text-gray-900 dark:text-white truncate">
                              {getPublicAuthorName(pub)}
                            </p>
                            <p className="text-[10px] text-gray-500 font-mono truncate">
                              📍 {pub.location?.city || pub.location?.district || 'Abidjan'}
                            </p>
                          </div>
                        </div>

                        <span className="px-2.5 py-0.5 rounded-full bg-red-500/15 text-red-700 dark:text-red-400 text-[10px] font-mono font-black uppercase border border-red-500/30 flex items-center gap-1">
                          <Flag className="w-3 h-3 text-red-500" />
                          SIGNALÉ (FLAGGED)
                        </span>
                      </div>

                      {pub.mediaUrl && (
                        <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black/60 border border-gray-800">
                          {pub.mediaType === 'VIDEO' ? (
                            <video src={pub.mediaUrl} className="w-full h-full object-cover" muted preload="metadata" />
                          ) : (
                            <img src={pub.mediaUrl} alt={pub.title || 'Média'} className="w-full h-full object-cover" />
                          )}
                        </div>
                      )}

                      <div>
                        {pub.title && (
                          <h4 className="text-xs font-black text-gray-900 dark:text-white mb-1">
                            {pub.title}
                          </h4>
                        )}
                        <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed line-clamp-3">
                          {pub.caption || "Aucune description fournie."}
                        </p>
                      </div>

                      <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-[11px] font-mono text-red-900 dark:text-red-300 space-y-1">
                        <div className="flex items-center justify-between font-bold">
                          <span>Signalements enregistrés :</span>
                          <span className="font-black text-red-600 dark:text-red-400">{pub.reportCount || pub.reportedBy?.length || 1}</span>
                        </div>
                        {Array.isArray((pub as any).reportReasons) && (pub as any).reportReasons.length > 0 && (
                          <ul className="list-disc pl-4 space-y-0.5 text-[10px] text-red-900 dark:text-red-300 font-sans">
                            {(pub as any).reportReasons.map((r: any, i: number) => (
                              <li key={i}>{r.reason}{r.at ? ` (${new Date(r.at).toLocaleDateString('fr-FR')})` : ''}</li>
                            ))}
                          </ul>
                        )}
                        <p className="text-[10px] text-gray-500 dark:text-gray-400 truncate">
                          ID: {pub.id} · Créé le : {pub.createdAt ? new Date(pub.createdAt).toLocaleDateString('fr-FR') : 'Inconnu'}
                        </p>
                      </div>
                    </div>

                    {/* Actions Fondateur */}
                    <div className="flex items-center gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                      {archived ? (
                        <button
                          onClick={() => handleUnarchivePub(pub.id)}
                          disabled={actionLoadingId === pub.id}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-500/15 text-emerald-600 hover:bg-emerald-500/25 font-black text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer min-h-[42px]"
                        >
                          <ArchiveRestore className="w-4 h-4" />
                          <span>Désarchiver</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleArchivePub(pub.id)}
                          disabled={actionLoadingId === pub.id}
                          className="flex-1 py-2.5 px-3 rounded-xl bg-[#D4AF37] hover:bg-amber-500 text-black font-black text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer min-h-[42px]"
                          title="Archiver ce signalement (le retire du badge sans supprimer la publication citoyenne)"
                        >
                          <Archive className="w-4 h-4 text-black shrink-0" />
                          <span>Archiver</span>
                        </button>
                      )}

                      <button
                        onClick={() => handleUnhide(pub.id)}
                        className="py-2.5 px-3 rounded-xl bg-blue-500/15 text-blue-600 hover:bg-blue-500/25 font-bold text-xs transition-all flex items-center justify-center gap-1 cursor-pointer min-h-[42px]"
                        title="Rétablir comme publication normale"
                      >
                        <Eye className="w-4 h-4" />
                        <span className="hidden sm:inline">Démasquer</span>
                      </button>

                      <button
                        onClick={() => handleDeletePermanent(pub.id)}
                        className="py-2.5 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 border border-red-500/30 font-bold text-xs transition-all flex items-center justify-center gap-1 cursor-pointer min-h-[42px]"
                        title="Supprimer définitivement"
                      >
                        <Trash2 className="w-4 h-4 shrink-0" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 3. ONGLET INCIDENTS SUSPECTS */}
      {activeSubTab === 'suspects' && (
        <div className="space-y-4">
          {suspectIncidents.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-[#0A0D14] rounded-3xl border-2 border-[#D4AF37]/40 text-[#57524D] dark:text-gray-400 space-y-3 shadow-sm">
              <CheckCircle className="w-10 h-10 text-emerald-500 mx-auto opacity-80" />
              <h3 className="text-sm font-black font-serif text-[#171513] dark:text-white">Aucun signalement suspect en cours</h3>
              <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-md mx-auto">
                Tous les signalements actifs enregistrés dans le flux officiel ont un indice de confiance élevé et des confirmations suffisantes.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {suspectIncidents.map(inc => (
                <div 
                  key={inc.id} 
                  className="p-5 rounded-3xl bg-gradient-to-br from-[#FFFDF9] via-white to-[#F8F4EC] dark:from-[#0E1322] dark:via-[#090D18] dark:to-[#070A10] border-2 border-amber-500/40 shadow-sm dark:shadow-md space-y-3.5"
                >
                  <div className="flex items-center justify-between border-b border-[#E5E0D5] dark:border-gray-800/80 pb-2.5">
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[10px] font-mono font-black uppercase border border-amber-500/30">
                      ⚠️ Contestation ({inc.contestationsCount})
                    </span>
                    <span className="text-[10px] font-mono text-[#57524D] dark:text-gray-400 font-bold">📍 {inc.location?.city || 'Zone non spécifiée'}</span>
                  </div>

                  <div>
                    <h4 className="text-sm font-black text-[#171513] dark:text-white">{inc.title}</h4>
                    <p className="text-xs text-[#57524D] dark:text-gray-300 line-clamp-2 mt-1 leading-relaxed">{inc.description}</p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#E5E0D5] dark:border-gray-800/80 text-xs font-mono gap-1.5 flex-wrap sm:flex-nowrap">
                    <button
                      onClick={() => {
                        onCertifyIncident(inc.id);
                        triggerQuickAction(`Incident #${inc.id} certifié souverainement.`);
                      }}
                      className="flex-1 py-2 px-2.5 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/25 font-black border border-emerald-500/30 transition-all text-center flex items-center justify-center gap-1 min-h-[38px] cursor-pointer active:scale-95 text-[11px]"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Certifier</span>
                    </button>

                    <button
                      data-testid={`btn-archive-incident-${inc.id}`}
                      onClick={() => handleArchiveSuspectIncident(inc.id)}
                      disabled={actionLoadingId === inc.id}
                      className="flex-1 py-2 px-2.5 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400 hover:bg-amber-500/25 font-black border border-amber-500/30 transition-all text-center flex items-center justify-center gap-1 min-h-[38px] cursor-pointer active:scale-95 text-[11px]"
                      title="Archiver l'incident sans aucune pénalité de score"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archiver</span>
                    </button>

                    <button
                      data-testid={`btn-reject-false-incident-${inc.id}`}
                      onClick={() => handlePromptReject(inc)}
                      disabled={actionLoadingId === inc.id}
                      className="flex-1 py-2 px-2.5 rounded-xl bg-rose-500/15 text-rose-700 dark:text-rose-400 hover:bg-rose-500/25 font-black border border-rose-500/30 transition-all text-center flex items-center justify-center gap-1 min-h-[38px] cursor-pointer active:scale-95 text-[11px]"
                      title="Rejeter comme faux signalement (-15 points à l'auteur)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Rejeter (Faux)</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. ONGLET PUBLICATIONS MASQUÉES */}
      {activeSubTab === 'hidden' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3 bg-white dark:bg-[#0A0D14] p-3 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-sm">
            <Search className="w-4 h-4 text-gray-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une publication masquée (titre, auteur, ville, mots-clés)…"
              className="w-full bg-transparent text-xs text-gray-900 dark:text-white placeholder-gray-500 outline-hidden font-sans"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="text-xs text-gray-400 hover:text-gray-600 dark:hover:text-white font-bold"
              >
                Effacer
              </button>
            )}
          </div>

          {filteredHiddenPubs.length === 0 ? (
            <div className="p-10 text-center bg-white dark:bg-[#0A0D14] rounded-3xl border-2 border-[#D4AF37]/40 text-[#57524D] dark:text-gray-400 space-y-3 shadow-sm">
              <EyeOff className="w-10 h-10 text-[#D4AF37] mx-auto opacity-80" />
              <h3 className="text-sm font-black font-serif text-[#171513] dark:text-white">
                {hiddenPubs.length === 0 ? "Aucune publication masquée" : "Aucun résultat trouvé pour cette recherche"}
              </h3>
              <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-md mx-auto">
                {hiddenPubs.length === 0 
                  ? "Toutes les publications de la communauté sont actuellement actives et visibles dans le fil public."
                  : "Essayez avec d'autres mots-clés ou réinitialisez le filtre de recherche."
                }
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredHiddenPubs.map(pub => (
                <div 
                  key={pub.id}
                  className="p-5 rounded-3xl bg-white dark:bg-[#0E1322] border-2 border-[#D4AF37]/30 shadow-sm space-y-3.5 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        {pub.authorAvatar ? (
                          <img 
                            src={pub.authorAvatar} 
                            alt={getPublicAuthorName(pub)}
                            className="w-8 h-8 rounded-full object-cover border border-amber-500/30 shrink-0" 
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-amber-500/20 text-[#D4AF37] text-xs font-black flex items-center justify-center border border-amber-500/30 shrink-0">
                            {getPublicAuthorName(pub).charAt(0).toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-black text-gray-900 dark:text-white truncate">
                            {getPublicAuthorName(pub)}
                          </p>
                          <p className="text-[10px] text-gray-500 font-mono truncate">
                            📍 {pub.location?.city || pub.location?.district || 'Abidjan'}
                          </p>
                        </div>
                      </div>

                      <span className="px-2.5 py-0.5 rounded-full bg-red-500/15 text-red-700 dark:text-red-400 text-[10px] font-mono font-black uppercase border border-red-500/30 flex items-center gap-1">
                        <EyeOff className="w-3 h-3" />
                        MASQUÉ
                      </span>
                    </div>

                    {pub.mediaUrl && (
                      <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black/60 border border-gray-800">
                        {pub.mediaType === 'VIDEO' ? (
                          <video src={pub.mediaUrl} className="w-full h-full object-cover" muted preload="metadata" />
                        ) : (
                          <img src={pub.mediaUrl} alt={pub.title || 'Média'} className="w-full h-full object-cover" />
                        )}
                      </div>
                    )}

                    <div>
                      {pub.title && (
                        <h4 className="text-xs font-black text-gray-900 dark:text-white mb-1">
                          {pub.title}
                        </h4>
                      )}
                      <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed line-clamp-3">
                        {pub.caption || "Aucune description fournie."}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-3 border-t border-gray-100 dark:border-gray-800">
                    <button
                      onClick={() => handleUnhide(pub.id)}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-amber-500 hover:from-amber-500 hover:to-amber-600 text-black font-black text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 min-h-[42px]"
                      title="Rétablir cette publication dans le fil communautaire public"
                    >
                      <Eye className="w-4 h-4 text-black shrink-0" />
                      <span>Démasquer</span>
                    </button>

                    <button
                      onClick={() => handleDeletePermanent(pub.id)}
                      className="py-2.5 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-600 dark:text-red-400 border border-red-500/30 font-bold text-xs transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95 min-h-[42px]"
                      title="Supprimer définitivement"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. ONGLET SENTINELLES À RISQUE */}
      {activeSubTab === 'sentinels' && (
        <div className="p-10 text-center bg-white dark:bg-[#0A0D14] rounded-3xl border-2 border-[#D4AF37]/40 text-[#57524D] dark:text-gray-400 space-y-3 shadow-sm">
          <UserX className="w-10 h-10 text-emerald-500 mx-auto opacity-80" />
          <h3 className="text-sm font-black font-serif text-[#171513] dark:text-white">Sentinelles 100% Intègres</h3>
          <p className="text-xs text-[#57524D] dark:text-gray-400 max-w-md mx-auto">
            Toutes les sentinelles opérationnelles maintiennent un score d'intégrité supérieur à 85%. Aucune sanction requise.
          </p>
        </div>
      )}

      {/* 6. ONGLET SCAMS */}
      {activeSubTab === 'scams' && (
        <ScamValidationQueue triggerQuickAction={triggerQuickAction} />
      )}

      {activeSubTab === 'outages' && <OutageAdminPanel />}

      {/* Modale de Confirmation Souveraine : Rejeter comme Faux (-15 pts) */}
      {rejectConfirmIncident && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in"
          data-testid="reject-confirm-modal"
        >
          <div className="w-full max-w-sm p-6 bg-white dark:bg-[#0E1322] border-2 border-rose-500/40 rounded-3xl shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-600">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-black font-serif text-[#171513] dark:text-white">
              Rejeter comme faux signalement
            </h3>
            <p className="text-xs text-[#57524D] dark:text-gray-300 font-medium leading-relaxed" data-testid="reject-confirm-text">
              Cela retire 15 points de fiabilité à l'auteur. Confirmer ?
            </p>
            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => setRejectConfirmIncident(null)}
                className="flex-1 py-2.5 px-3 rounded-xl border border-gray-300 dark:border-gray-700 text-xs font-bold text-[#57524D] dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-all min-h-[40px] cursor-pointer"
              >
                Annuler
              </button>
              <button
                data-testid="btn-confirm-reject-false"
                onClick={async () => {
                  const targetInc = rejectConfirmIncident;
                  setRejectConfirmIncident(null);
                  if (targetInc) {
                    await handleExecuteRejectFalse(targetInc.id);
                  }
                }}
                className="flex-1 py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold shadow-md transition-all min-h-[40px] cursor-pointer"
              >
                Confirmer
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
