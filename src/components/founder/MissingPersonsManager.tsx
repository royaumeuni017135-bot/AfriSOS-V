import React, { useEffect, useState, useCallback } from 'react';
import {
  UserSearch,
  CheckCircle2,
  XCircle,
  Archive,
  Trash2,
  AlertTriangle,
  RefreshCw,
  FileText,
  MessageSquare,
  Flag,
  Clock,
  Settings
} from 'lucide-react';
import { auth } from '../../config/firebase';
import {
  CATEGORY_LABELS,
  GENDER_LABELS,
  MissingPersonPublicItem,
  PrivateMissingPersonPhoto
} from '../Views/MissingPersonsView';
import { MissingPersonsOptionsPanel } from './MissingPersonsOptionsPanel';
import { computeMissingStats } from '../../utils/missingPersonsFilters';

export interface FounderMissingPersonItem extends MissingPersonPublicItem {
  privateData: {
    reporterUid: string;
    relationship: string;
    policeReportNumber: string;
    contactPhone?: string;
    contactIsWhatsapp?: boolean;
    moderationNotes: string;
    rejectionReason: string;
    certifiedAccurate: boolean;
  };
  tips: Array<{
    id: string;
    senderUid?: string;
    message: string;
    seenDistrict?: string;
    createdAt?: string;
  }>;
  reports: Array<{
    id: string;
    reporterUid?: string;
    reason: string;
    createdAt?: string;
  }>;
  needsArchivalReview?: boolean;
}

interface MissingPersonsManagerProps {
  onNotify?: (msg: string) => void;
}

export const MissingPersonsManager: React.FC<MissingPersonsManagerProps> = ({ onNotify }) => {
  const [items, setItems] = useState<FounderMissingPersonItem[]>([]);
  const [loading, setLoading] = useState(true);
  // Arrivée depuis l'alerte « Nouvelle fiche à vérifier » : on ouvre sur les fiches en attente
  const focusIdRef = React.useRef<string | null>((() => { try { return sessionStorage.getItem('afrisos_founder_missing_focus'); } catch { return null; } })());
  const [statusFilter, setStatusFilter] = useState<string>(focusIdRef.current ? 'PENDING' : 'ALL');
  const [search, setSearch] = useState('');
  const [communeFilter, setCommuneFilter] = useState('');
  const [sortBy, setSortBy] = useState<'NEW' | 'OLD' | 'TIPS'>('NEW');
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [replyById, setReplyById] = useState<Record<string, string>>({});
  const [replyBusyId, setReplyBusyId] = useState<string | null>(null);

  const sendMessageToReporter = async (id: string) => {
    const message = (replyById[id] || '').trim();
    if (message.length < 3) { setFeedback({ type: 'error', message: 'Écris au moins 3 caractères.' }); return; }
    setReplyBusyId(id);
    setFeedback(null);
    try {
      const token = await getToken();
      const res = await fetch(`/api/admin/missing-persons/${encodeURIComponent(id)}/message`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ message })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) setFeedback({ type: 'error', message: data.message || 'Envoi impossible.' });
      else { setFeedback({ type: 'success', message: 'Message envoyé au déclarant.' }); setReplyById((m) => ({ ...m, [id]: '' })); }
    } catch {
      setFeedback({ type: 'error', message: 'Connexion impossible.' });
    } finally {
      setReplyBusyId(null);
    }
  };
  const [showFeatureSettings, setShowFeatureSettings] = useState(false);

  const getToken = useCallback(async (): Promise<string | null> => {
    const user = auth?.currentUser;
    if (!user) return null;
    try {
      return await user.getIdToken();
    } catch {
      return null;
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getToken();
      if (!token) {
        setLoading(false);
        return;
      }
      const res = await fetch('/api/admin/missing-persons', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && Array.isArray(data.items)) {
        setItems(data.items);
        const initialNotes: Record<string, string> = {};
        for (const it of data.items) {
          initialNotes[it.id] = it.privateData?.moderationNotes || '';
        }
        setNotesById(initialNotes);
      } else {
        setFeedback({
          type: 'error',
          message: data.message || 'Impossible de charger les fiches.'
        });
      }
    } catch {
      setFeedback({ type: 'error', message: 'Erreur réseau lors du chargement.' });
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleModerate = async (
    id: string,
    action: 'APPROVE' | 'REJECT' | 'MARK_FOUND' | 'ARCHIVE' | 'DELETE',
    reason = '',
    showOnWall = false
  ) => {
    setFeedback(null);
    try {
      const token = await getToken();
      const res = await fetch(`/api/admin/missing-persons/${encodeURIComponent(id)}/moderate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          action,
          reason,
          showOnWall,
          moderationNotes: notesById[id] || ''
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', message: data.message || 'Échec de l\'action.' });
      } else {
        setRejectId(null);
        setRejectReason('');
        setFeedback({ type: 'success', message: data.message || 'Action appliquée.' });
        onNotify?.(data.message || 'Action appliquée.');
        await loadAll();
      }
    } catch {
      setFeedback({ type: 'error', message: 'Erreur réseau lors de la modération.' });
    }
  };

  const normTxt = (v: string) => (v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  React.useEffect(() => {
    const id = focusIdRef.current;
    if (!id || loading) return;
    const el = document.getElementById(`missing-item-${id}`);
    if (el) {
      try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch { /* ignore */ }
      try { sessionStorage.removeItem('afrisos_founder_missing_focus'); } catch { /* ignore */ }
    }
  }, [loading, items]);

  const communes = Array.from(new Set(items.map((i) => i.city).filter(Boolean))).sort();
  const sq = normTxt(search.trim());
  const filteredItems = items
    .filter((it) => {
      if (communeFilter && it.city !== communeFilter) return false;
      if (sq && !normTxt(`${it.firstNameOrUnknown} ${it.description} ${it.city} ${it.district} ${it.id}`).includes(sq)) return false;
      if (statusFilter === 'ALL') return true;
      if (statusFilter === 'STALE_90D') return Boolean(it.needsArchivalReview);
      return it.status === statusFilter;
    })
    .sort((a, b) => {
      if (sortBy === 'TIPS') return (b.tips?.length || 0) - (a.tips?.length || 0);
      const d = (Date.parse(b.lastSeenDate) || 0) - (Date.parse(a.lastSeenDate) || 0);
      return sortBy === 'NEW' ? d : -d;
    });
  const stats = computeMissingStats(items);
  const totalTips = items.reduce((n, i) => n + (i.tips?.length || 0), 0);
  const totalReports = items.reduce((n, i) => n + (i.reports?.length || 0), 0);

  const pendingCount = items.filter((i) => i.status === 'PENDING').length;
  const approvedCount = items.filter((i) => i.status === 'APPROVED').length;
  const foundCount = items.filter((i) => i.status === 'FOUND').length;
  const staleCount = items.filter((i) => i.needsArchivalReview).length;

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-[#111318] border border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
            <UserSearch className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-white">
              Modération • Personnes disparues
            </h2>
            <p className="text-xs text-gray-400">
              Validation avant publication, consultation des numéros de plainte, informations reçues et archivage (90j / purge photos 30j).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFeatureSettings((value) => !value)}
            aria-expanded={showFeatureSettings}
            className="px-3 py-2 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-xs font-bold text-[#E6C65A] flex items-center gap-1.5 hover:bg-[#D4AF37]/25"
          >
            <Settings className="w-3.5 h-3.5" />
            {showFeatureSettings ? 'Fermer les configurations' : 'Configurer les fonctionnalités'}
          </button>
          <button
            onClick={loadAll}
            className="px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-bold text-gray-200 flex items-center gap-1.5 hover:bg-white/10"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Actualiser
          </button>
        </div>
      </div>
      {showFeatureSettings && (
        <div id="missing-feature-settings">
          <MissingPersonsOptionsPanel onNotify={onNotify} />
        </div>
      )}

      {/* Tableau de bord */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" data-testid="missing-stats">
        {[
          { l: 'À valider', v: stats.pending, c: 'text-amber-300' },
          { l: 'Actives', v: stats.approved, c: 'text-emerald-300' },
          { l: 'Retrouvé(e)s', v: stats.found, c: 'text-sky-300' },
          { l: 'Infos reçues', v: totalTips, c: 'text-white' },
          { l: 'Signalements', v: totalReports, c: 'text-red-300' },
          { l: 'Inactives +90j', v: staleCount, c: 'text-gray-300' },
          { l: 'Refusées', v: stats.rejected, c: 'text-gray-300' },
          { l: 'Archivées', v: stats.archived, c: 'text-gray-300' }
        ].map((t) => (
          <div key={t.l} className="p-3 rounded-2xl bg-[#111318] border border-white/10">
            <div className={`text-xl font-black ${t.c}`}>{t.v}</div>
            <div className="text-[10px] uppercase tracking-wide text-gray-400">{t.l}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Chercher (nom, mot, quartier, n° de fiche)"
          className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-[#111318] border border-white/10 text-xs text-white min-h-[40px]"
        />
        <select aria-label="Commune" value={communeFilter} onChange={(e) => setCommuneFilter(e.target.value)} className="px-3 py-2 rounded-xl bg-[#111318] border border-white/10 text-xs text-white min-h-[40px]">
          <option value="">Toutes les communes</option>
          {communes.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select aria-label="Tri" value={sortBy} onChange={(e) => setSortBy(e.target.value as 'NEW' | 'OLD' | 'TIPS')} className="px-3 py-2 rounded-xl bg-[#111318] border border-white/10 text-xs text-white min-h-[40px]">
          <option value="NEW">Disparus récemment</option>
          <option value="OLD">Disparus depuis longtemps</option>
          <option value="TIPS">Plus d'infos reçues</option>
        </select>
      </div>

      {/* Compteurs et filtres */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'ALL', label: `Toutes (${items.length})` },
          { id: 'PENDING', label: `En attente (${pendingCount})` },
          { id: 'APPROVED', label: `Actives (${approvedCount})` },
          { id: 'FOUND', label: `Retrouvé(e)s (${foundCount})` },
          { id: 'REJECTED', label: 'Refusées' },
          { id: 'ARCHIVED', label: 'Archivées' },
          { id: 'STALE_90D', label: `Inactives +90j (${staleCount})` }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setStatusFilter(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all ${
              statusFilter === tab.id
                ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
                : 'bg-[#111318] text-gray-300 border-white/10'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs ${
            feedback.type === 'success'
              ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/15 border-red-500/30 text-red-300'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {loading ? (
        <div className="p-8 text-center text-xs text-gray-400">Chargement des fiches...</div>
      ) : filteredItems.length === 0 ? (
        <div className="p-8 rounded-2xl bg-[#111318] border border-white/10 text-center text-xs text-gray-400">
          Aucune fiche dans cette catégorie.
        </div>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              id={`missing-item-${item.id}`}
              className={`p-4 rounded-2xl bg-[#111318] border space-y-3 ${focusIdRef.current === item.id ? 'border-[#D4AF37] ring-2 ring-[#D4AF37]/40' : 'border-white/10'}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      {CATEGORY_LABELS[item.category] || item.category}
                    </span>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white/10 text-gray-200">
                      Statut : {item.status}
                    </span>
                    {item.needsArchivalReview && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/40">
                        <Clock className="w-3 h-3" /> Sans mise à jour depuis +90 jours (à archiver)
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-black text-white mt-1">
                    {item.firstNameOrUnknown} • {item.approxAge} ({GENDER_LABELS[item.gender] || item.gender})
                  </h3>
                  <p className="text-xs text-gray-400">
                    Lieu : {item.city} — {item.district} • Vu(e) le : {item.lastSeenDate}
                  </p>
                </div>
              </div>

              <p className="text-xs text-gray-200">{item.description}</p>

              {/* Photos privées signées */}
              {item.photoKeys && item.photoKeys.length > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {item.photoKeys.map((k) => (
                    <PrivateMissingPersonPhoto
                      key={k}
                      missingId={item.id}
                      photoKey={k}
                      alt={item.firstNameOrUnknown}
                      className="w-full h-28 object-cover rounded-xl border border-white/10"
                      getToken={getToken}
                    />
                  ))}
                </div>
              )}

              {/* Données privées réservées au Fondateur */}
              <div className="p-3 rounded-xl bg-black/40 border border-white/10 text-xs space-y-1.5">
                <p className="font-bold text-[#D4AF37] flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" /> Données privées (Fondateur uniquement)
                </p>
                <p className="text-gray-300">
                  UID déclarant : <span className="font-mono">{item.privateData?.reporterUid || '—'}</span> • Lien :{' '}
                  <span className="font-bold">{item.privateData?.relationship || '—'}</span>
                </p>
                <p className="text-gray-300">
                  N° plainte / main courante :{' '}
                  <span className="font-mono text-amber-300">
                    {item.privateData?.policeReportNumber || 'Non renseigné'}
                  </span>
                </p>
                {item.privateData?.rejectionReason && (
                  <p className="text-red-300">Motif de refus : {item.privateData.rejectionReason}</p>
                )}
                <div className="pt-1">
                  <label className="block text-[10px] text-gray-400 mb-1">
                    Notes de modération internes :
                  </label>
                  <input
                    type="text"
                    value={notesById[item.id] ?? ''}
                    onChange={(e) =>
                      setNotesById((prev) => ({ ...prev, [item.id]: e.target.value }))
                    }
                    placeholder="Notes visibles uniquement par le Fondateur..."
                    className="w-full px-2.5 py-1.5 rounded-lg bg-black/60 border border-white/10 text-xs text-white"
                  />
                </div>
              </div>

              {/* Informations reçues ("J'ai une information") */}
              {item.tips && item.tips.length > 0 && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs space-y-1">
                  <p className="font-bold text-emerald-300 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" /> Informations citoyennes reçues ({item.tips.length})
                  </p>
                  {item.tips.map((t) => (
                    <div key={t.id} className="text-gray-200 border-t border-white/5 pt-1">
                      <p>{t.message}</p>
                      {t.seenDistrict && (
                        <span className="text-[10px] text-gray-400">Lieu : {t.seenDistrict}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Contact du déclarant : numéro privé + message dans l'application */}
              <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs space-y-2" data-testid="missing-founder-contact">
                <p className="font-bold text-[#D4AF37] flex items-center gap-1.5"><MessageSquare className="w-3.5 h-3.5" /> Contacter le déclarant</p>
                {item.privateData?.contactPhone ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono">{item.privateData.contactPhone}</span>
                    <a href={`tel:${item.privateData.contactPhone}`} className="px-2.5 py-1 rounded-lg border border-white/15 font-bold">Appeler</a>
                    {item.privateData.contactIsWhatsapp && (
                      <a href={`https://wa.me/${item.privateData.contactPhone.replace(/[^\d]/g, '')}`} target="_blank" rel="noopener noreferrer" className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold">WhatsApp</a>
                    )}
                  </div>
                ) : (
                  <p className="text-gray-400">Aucun numéro renseigné : seul le message dans l’application est possible.</p>
                )}
                <textarea
                  value={replyById[item.id] || ''}
                  onChange={(e) => setReplyById((m) => ({ ...m, [item.id]: e.target.value }))}
                  maxLength={600}
                  rows={2}
                  placeholder="Écrire un message au déclarant (reçu dans son application)…"
                  className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs"
                />
                <button type="button" disabled={replyBusyId === item.id} onClick={() => void sendMessageToReporter(item.id)} className="px-3 py-2 rounded-xl bg-[#D4AF37] text-black font-black disabled:opacity-60">
                  {replyBusyId === item.id ? 'Envoi…' : 'Envoyer le message'}
                </button>
              </div>

              {/* Signalements d'abus */}
              {item.reports && item.reports.length > 0 && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs space-y-1">
                  <p className="font-bold text-red-300 flex items-center gap-1.5">
                    <Flag className="w-3.5 h-3.5" /> Signalements sur cette fiche ({item.reports.length})
                  </p>
                  {item.reports.map((r) => (
                    <p key={r.id} className="text-gray-200 border-t border-white/5 pt-1">
                      {r.reason}
                    </p>
                  ))}
                </div>
              )}

              {/* Actions du Fondateur */}
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                <button
                  onClick={() => handleModerate(item.id, 'APPROVE')}
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approuver
                </button>
                <button
                  onClick={() => setRejectId(item.id)}
                  className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-1"
                >
                  <XCircle className="w-3.5 h-3.5" /> Refuser
                </button>
                <button
                  onClick={() => handleModerate(item.id, 'MARK_FOUND')}
                  className="px-3 py-1.5 rounded-xl bg-blue-500/20 border border-blue-500/40 text-blue-300 text-xs font-bold flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Marquer RETROUVÉ(E)
                </button>
                <button
                  onClick={() => handleModerate(item.id, 'MARK_FOUND', '', true)}
                  title="À utiliser seulement si la famille est d'accord"
                  className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Retrouvé(e) + mur (accord famille)
                </button>
                <button
                  onClick={() => handleModerate(item.id, 'ARCHIVE')}
                  className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/20 text-gray-300 text-xs font-bold flex items-center gap-1"
                >
                  <Archive className="w-3.5 h-3.5" /> Archiver
                </button>
                <button
                  onClick={() => handleModerate(item.id, 'DELETE')}
                  className="px-3 py-1.5 rounded-xl bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-bold flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Supprimer
                </button>
              </div>

              {rejectId === item.id && (
                <div className="p-3 rounded-xl bg-black/60 border border-amber-500/30 space-y-2">
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Motif du refus (ex: photo floue, informations incomplètes...)"
                    className="w-full px-3 py-1.5 rounded-lg bg-black border border-white/15 text-xs text-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setRejectId(null)}
                      className="px-2.5 py-1 rounded-lg bg-white/5 text-xs text-gray-400"
                    >
                      Annuler
                    </button>
                    <button
                      onClick={() => handleModerate(item.id, 'REJECT', rejectReason)}
                      className="px-3 py-1 rounded-lg bg-amber-500 text-black font-bold text-xs"
                    >
                      Confirmer le refus
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
