import React, { useEffect, useMemo, useState } from 'react';
import { collection, deleteField, doc, limit, onSnapshot, orderBy, query, updateDoc } from 'firebase/firestore';
import { RotateCcw, Search } from 'lucide-react';
import { db } from '../../config/firebase';

type Kind = 'incident' | 'publication';
type StatusKey = 'EN_COURS' | 'AMELIORATION' | 'TERMINE' | 'CLOTURE' | 'EXPIRE' | 'MASQUE';

interface Row {
  kind: Kind;
  id: string;
  title: string;
  type: string;
  author: string;
  authorId: string;
  city: string;
  createdAt: string;
  statuses: StatusKey[];
  raw: any;
}

const STATUS_LABEL: Record<StatusKey, string> = {
  EN_COURS: 'En cours',
  AMELIORATION: 'En amélioration',
  TERMINE: 'Terminé / Résolu',
  CLOTURE: 'Clôturé (carte)',
  EXPIRE: 'Expiré',
  MASQUE: 'Masqué'
};

const STATUS_COLOR: Record<StatusKey, string> = {
  EN_COURS: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  AMELIORATION: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30',
  TERMINE: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30',
  CLOTURE: 'bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/30',
  EXPIRE: 'bg-gray-500/10 text-gray-700 dark:text-gray-300 border-gray-500/40',
  MASQUE: 'bg-yellow-500/10 text-yellow-800 dark:text-yellow-300 border-yellow-500/40'
};

function computeStatuses(kind: Kind, x: any): StatusKey[] {
  const out: StatusKey[] = [];
  const nowMs = Date.now();
  const resolved =
    x.currentStatus === 'termine' || x.status === 'RESOLVED' || x.confidenceStatus === 'resolu';
  if (resolved) out.push('TERMINE');
  if (x.mapClosedAt) out.push('CLOTURE');
  if (x.expiresAt && !isNaN(new Date(x.expiresAt).getTime()) && new Date(x.expiresAt).getTime() < nowMs) out.push('EXPIRE');
  if (kind === 'publication' && (x.status === 'HIDDEN' || x.status === 'REMOVED')) out.push('MASQUE');
  if (x.currentStatus === 'en_amelioration') out.push('AMELIORATION');
  if (out.length === 0 || (out.length === 1 && out[0] === 'AMELIORATION')) {
    if (!out.includes('AMELIORATION')) out.push('EN_COURS');
  }
  return out;
}

function toRow(kind: Kind, id: string, x: any): Row {
  const title =
    kind === 'incident'
      ? String(x.title || x.type || 'Incident')
      : String(x.caption || (x.mediaType === 'VIDEO' ? 'Vidéo' : x.mediaType === 'PHOTO' ? 'Photo' : 'Publication'));
  return {
    kind,
    id,
    title: title.slice(0, 140),
    type: kind === 'incident' ? String(x.type || 'autre') : 'publication',
    author: String(x.authorPseudo || x.authorName || 'Membre'),
    authorId: String(x.authorId || ''),
    city: String(x.location?.city || x.location?.addressName || x.city || ''),
    createdAt: String(x.createdAt || ''),
    statuses: computeStatuses(kind, x),
    raw: x
  };
}

const PAGE = 200;

/**
 * Module « Publications » du Fondateur : toutes les publications et tous les incidents de tous les utilisateurs,
 * en temps réel, classés par statut et par type, avec bouton « Restaurer » pour ce qui est terminé ou clôturé.
 * Réservé au Fondateur : lecture publique + écriture Fondateur déjà prévues par les règles Firestore (aucune règle à changer).
 */
export const FounderPublicationsCenter: React.FC<{ founderUid?: string }> = ({ founderUid }) => {
  const [pubs, setPubs] = useState<Row[]>([]);
  const [incs, setIncs] = useState<Row[]>([]);
  const [max, setMax] = useState(PAGE);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StatusKey>('ALL');
  const [kindFilter, setKindFilter] = useState<'ALL' | Kind>('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [mine, setMine] = useState(false);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!db) { setError('Base de données non disponible.'); return; }
    setError('');
    const unsubP = onSnapshot(
      query(collection(db, 'publications'), orderBy('createdAt', 'desc'), limit(max)),
      (snap) => setPubs(snap.docs.map(d => toRow('publication', d.id, d.data()))),
      (e) => setError(`Lecture des publications impossible : ${e?.message || 'erreur'}`)
    );
    const unsubI = onSnapshot(
      query(collection(db, 'incidents'), orderBy('createdAt', 'desc'), limit(max)),
      (snap) => setIncs(snap.docs.map(d => toRow('incident', d.id, d.data()))),
      (e) => setError(`Lecture des incidents impossible : ${e?.message || 'erreur'}`)
    );
    return () => { unsubP(); unsubI(); };
  }, [max]);

  const all = useMemo(
    () => [...pubs, ...incs].sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()),
    [pubs, incs]
  );

  const types = useMemo(() => {
    const s = new Set<string>();
    all.forEach(r => { if (r.kind === 'incident') s.add(r.type); });
    return Array.from(s).sort();
  }, [all]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter(r => {
      if (kindFilter !== 'ALL' && r.kind !== kindFilter) return false;
      if (typeFilter !== 'ALL' && r.type !== typeFilter) return false;
      if (statusFilter !== 'ALL' && !r.statuses.includes(statusFilter)) return false;
      if (mine && r.authorId !== founderUid) return false;
      if (q && !`${r.title} ${r.author} ${r.city} ${r.type} ${r.id}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [all, kindFilter, typeFilter, statusFilter, mine, founderUid, search]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: all.length };
    (Object.keys(STATUS_LABEL) as StatusKey[]).forEach(k => { c[k] = all.filter(r => r.statuses.includes(k)).length; });
    return c;
  }, [all]);

  const canRestore = (r: Row) => r.statuses.includes('TERMINE') || r.statuses.includes('CLOTURE') || r.statuses.includes('EXPIRE');

  const restore = async (r: Row) => {
    if (!db || busyId) return;
    setBusyId(r.id);
    try {
      const patch: Record<string, any> = { updatedAt: new Date().toISOString() };
      if (r.raw.mapClosedAt) patch.mapClosedAt = deleteField();
      if (r.raw.currentStatus === 'termine') patch.currentStatus = 'en_cours';
      if (r.raw.status === 'RESOLVED') patch.status = 'ACTIVE';
      if (r.kind === 'incident' && r.raw.confidenceStatus === 'resolu') patch.confidenceStatus = 'en_verification';
      // L'application masque aussi ce qui est « expiré » ou « résolu » en interne : on les remet à zéro
      if (r.raw.status === 'EXPIRED') patch.status = 'ACTIVE';
      if (r.raw.intelligenceStatus === 'EXPIRED' || r.raw.intelligenceStatus === 'RESOLVED') patch.intelligenceStatus = deleteField();
      // Date d'expiration déjà passée : on relance pour 24 h, sinon le contenu resterait invisible
      const nowMs = Date.now();
      const until24h = new Date(nowMs + 24 * 3600 * 1000).toISOString();
      if (r.raw.expiresAt && new Date(r.raw.expiresAt).getTime() < nowMs) patch.expiresAt = until24h;
      if (r.raw.validUntil && new Date(r.raw.validUntil).getTime() < nowMs) patch.validUntil = until24h;
      await updateDoc(doc(db, r.kind === 'incident' ? 'incidents' : 'publications', r.id), patch);
      setMessage('✅ Restauré : il est de nouveau en cours (si la date était passée, il est relancé pour 24 h).');
    } catch (e: any) {
      setMessage(`❌ Restauration impossible : ${e?.message || 'erreur inconnue'}`);
    } finally {
      setBusyId('');
      setTimeout(() => setMessage(''), 4000);
    }
  };

  const chip = (active: boolean) =>
    `px-3 py-2 rounded-2xl text-[11px] font-bold whitespace-nowrap min-h-[40px] cursor-pointer border transition-all ${
      active
        ? 'bg-[#D4AF37] text-black border-[#D4AF37]'
        : 'bg-white dark:bg-[#0A0D14] text-[#171513] dark:text-gray-300 border-[#E5E0D5] dark:border-gray-700'
    }`;

  return (
    <div className="space-y-3" data-testid="founder-publications-center">
      <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 space-y-1 shadow-xs">
        <h3 className="text-xs font-extrabold uppercase font-mono text-[#171513] dark:text-white">
          Publications de tout le monde ({rows.length}/{all.length})
        </h3>
        <p className="text-[11px] text-[#6B6661] dark:text-gray-400">
          En temps réel : en cours, en amélioration, terminés, clôturés, expirés. Appuie sur « Restaurer » si un contenu a été terminé, clôturé ou expiré par erreur.
        </p>
      </div>

      {error && <p className="text-xs text-red-600 font-bold px-1">{error}</p>}
      {message && <p className="text-xs font-bold px-1 text-[#171513] dark:text-white">{message}</p>}

      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        <button type="button" className={chip(statusFilter === 'ALL')} onClick={() => setStatusFilter('ALL')}>Toutes ({counts.ALL})</button>
        {(Object.keys(STATUS_LABEL) as StatusKey[]).map(k => (
          <button key={k} type="button" className={chip(statusFilter === k)} onClick={() => setStatusFilter(k)}>
            {STATUS_LABEL[k]} ({counts[k] || 0})
          </button>
        ))}
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        <button type="button" className={chip(kindFilter === 'ALL')} onClick={() => setKindFilter('ALL')}>Tout type</button>
        <button type="button" className={chip(kindFilter === 'publication')} onClick={() => setKindFilter('publication')}>📷 Publications</button>
        <button type="button" className={chip(kindFilter === 'incident')} onClick={() => setKindFilter('incident')}>⚠️ Incidents</button>
        <button type="button" className={chip(mine)} onClick={() => setMine(m => !m)}>👑 De moi seulement</button>
      </div>

      {types.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          <button type="button" className={chip(typeFilter === 'ALL')} onClick={() => setTypeFilter('ALL')}>Toutes catégories</button>
          {types.map(t => (
            <button key={t} type="button" className={chip(typeFilter === t)} onClick={() => setTypeFilter(t)}>{t}</button>
          ))}
        </div>
      )}

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Chercher un texte, un pseudo, une ville…"
          className="w-full min-h-[44px] pl-9 pr-3 rounded-2xl text-sm bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-700 text-[#171513] dark:text-white placeholder:text-gray-500 dark:placeholder:text-gray-400"
        />
      </div>

      {rows.length === 0 ? (
        <p className="text-center text-xs text-[#6B6661] dark:text-gray-400 py-8">Aucun contenu pour ce filtre.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map(r => (
            <li key={`${r.kind}-${r.id}`} className="p-3 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 flex items-start gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-[10px] font-mono uppercase text-[#6B6661] dark:text-gray-400">
                  {r.kind === 'incident' ? `⚠️ Incident · ${r.type}` : '📷 Publication'}
                </p>
                <p className="text-sm font-bold text-[#171513] dark:text-white break-words">{r.title}</p>
                <p className="text-[11px] text-[#6B6661] dark:text-gray-400 break-words">
                  {r.author}{r.city ? ` · ${r.city}` : ''}{r.createdAt ? ` · ${new Date(r.createdAt).toLocaleString('fr-FR')}` : ''}
                </p>
                <div className="flex flex-wrap gap-1">
                  {r.statuses.map(s => (
                    <span key={s} className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${STATUS_COLOR[s]}`}>{STATUS_LABEL[s]}</span>
                  ))}
                </div>
              </div>
              {canRestore(r) && (
                <button
                  type="button"
                  disabled={busyId === r.id}
                  onClick={() => restore(r)}
                  className="shrink-0 min-h-[44px] px-3 rounded-xl bg-emerald-600 text-white text-[11px] font-black flex items-center gap-1.5 cursor-pointer active:scale-[0.98]"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Restaurer
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {all.length >= max && (
        <button type="button" onClick={() => setMax(m => m + PAGE)} className="w-full min-h-[44px] rounded-2xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-700 text-xs font-bold text-[#171513] dark:text-white cursor-pointer">
          Charger plus
        </button>
      )}
    </div>
  );
};
