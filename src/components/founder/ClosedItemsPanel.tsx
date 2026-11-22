import React, { useCallback, useEffect, useState } from 'react';
import { collection, deleteField, doc, getDocs, limit, query, updateDoc, where } from 'firebase/firestore';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { db } from '../../config/firebase';
import { reopenOnMap } from '../../services/MapClosureService';

type Kind = 'sos' | 'incident' | 'publication';

interface ClosedRow {
  kind: Kind;
  id: string;
  title: string;
  detail: string;
  closedAt: string;
}

const KIND_LABEL: Record<Kind, string> = { sos: '🚨 SOS', incident: '⚠️ Incident', publication: '📷 Publication' };

/**
 * Onglet « Clôturés » du Centre d'urgence : liste ce qui a été clôturé (SOS, incidents, publications)
 * et permet de le RÉACTIVER d'un clic (il réapparaît sur la carte). Réservé au Fondateur par les règles Firestore.
 */
export const ClosedItemsPanel: React.FC<{ triggerQuickAction: (msg: string) => void }> = ({ triggerQuickAction }) => {
  const [rows, setRows] = useState<ClosedRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');

  const load = useCallback(async () => {
    if (!db) { setError('Base de données non disponible.'); return; }
    setLoading(true);
    setError('');
    const out: ClosedRow[] = [];
    try {
      const [sosSnap, incSnap, pubSnap] = await Promise.all([
        getDocs(query(collection(db, 'sosAlerts'), where('status', '==', 'RESOLVED'), limit(60))),
        getDocs(query(collection(db, 'incidents'), where('mapClosedAt', '>', ''), limit(60))),
        getDocs(query(collection(db, 'publications'), where('mapClosedAt', '>', ''), limit(60)))
      ]);
      sosSnap.forEach(d => {
        const x: any = d.data();
        out.push({ kind: 'sos', id: d.id, title: `SOS ${x.emergencyType || ''} · ${x.userName || 'Membre'}`, detail: x.city || x.location?.addressName || '', closedAt: x.resolvedAt || x.updatedAt || '' });
      });
      incSnap.forEach(d => {
        const x: any = d.data();
        out.push({ kind: 'incident', id: d.id, title: String(x.title || x.type || 'Incident'), detail: x.location?.addressName || x.city || '', closedAt: x.mapClosedAt || '' });
      });
      pubSnap.forEach(d => {
        const x: any = d.data();
        out.push({ kind: 'publication', id: d.id, title: String(x.caption || (x.mediaType === 'VIDEO' ? 'Vidéo' : 'Photo')).slice(0, 80), detail: x.location?.addressName || '', closedAt: x.mapClosedAt || '' });
      });
      out.sort((a, b) => new Date(b.closedAt || 0).getTime() - new Date(a.closedAt || 0).getTime());
      setRows(out);
    } catch (e: any) {
      setError(`Lecture impossible : ${e?.message || 'erreur inconnue'}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const reactivate = async (row: ClosedRow) => {
    if (!db || busyId) return;
    setBusyId(row.id);
    try {
      if (row.kind === 'sos') {
        await updateDoc(doc(db, 'sosAlerts', row.id), {
          status: 'ACTIVE',
          resolvedAt: deleteField(),
          resolvedBy: deleteField(),
          resolutionNote: deleteField(),
          updatedAt: new Date().toISOString()
        });
      } else {
        const r = await reopenOnMap(row.kind, row.id);
        if (!r.ok) throw new Error(r.error);
      }
      setRows(prev => prev.filter(r => !(r.kind === row.kind && r.id === row.id)));
      triggerQuickAction('✅ Réactivé : il réapparaît sur la carte.');
    } catch (e: any) {
      triggerQuickAction(`❌ Réactivation impossible : ${e?.message || 'erreur inconnue'}`);
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-3" data-testid="closed-items-panel">
      <div className="p-4 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between shadow-xs">
        <div>
          <h3 className="text-xs font-extrabold uppercase font-mono text-[#171513] dark:text-white">Éléments clôturés ({rows.length})</h3>
          <p className="text-[11px] text-[#6B6661] dark:text-gray-400">Tu t'es trompé ? Appuie sur « Réactiver » : l'élément revient sur la carte.</p>
        </div>
        <button
          onClick={load}
          disabled={loading}
          className="p-2.5 rounded-xl bg-[#FAF7F0] dark:bg-gray-900 border border-[#E5E0D5] dark:border-gray-700 text-[#171513] dark:text-gray-300 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
          title="Actualiser"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#D4AF37]' : ''}`} />
        </button>
      </div>

      {error && <p className="text-xs font-bold text-rose-600">{error}</p>}

      {!loading && !error && rows.length === 0 && (
        <div className="p-6 text-center text-xs text-[#6B6661] dark:text-gray-400 bg-white dark:bg-[#0A0D14] rounded-2xl border border-[#E5E0D5] dark:border-gray-800">
          Rien n'a été clôturé pour le moment.
        </div>
      )}

      <div className="space-y-2">
        {rows.map(row => (
          <div key={`${row.kind}-${row.id}`} className="p-3 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[10px] font-mono font-black text-[#8A6A12] dark:text-[#D4AF37]">{KIND_LABEL[row.kind]}</p>
              <p className="text-xs font-bold text-[#171513] dark:text-white truncate">{row.title}</p>
              <p className="text-[10px] text-[#6B6661] dark:text-gray-400 truncate">
                {row.detail}{row.closedAt ? ` · clôturé le ${new Date(row.closedAt).toLocaleString('fr-FR')}` : ''}
              </p>
            </div>
            <button
              onClick={() => reactivate(row)}
              disabled={busyId === row.id}
              className="shrink-0 px-3 py-2 rounded-xl bg-[#D4AF37] text-black text-[11px] font-extrabold min-h-[44px] flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{busyId === row.id ? '…' : 'Réactiver'}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
