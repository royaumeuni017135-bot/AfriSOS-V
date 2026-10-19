import React, { useState, useEffect } from 'react';
import { 
  Trash2, 
  RotateCcw, 
  Search, 
  AlertTriangle, 
  Clock, 
  UserX, 
  ShieldAlert, 
  RefreshCw, 
  CheckCircle2,
  X,
  Lock
} from 'lucide-react';
import { auth } from '../../config/firebase';

interface TrashAccountItem {
  uid: string;
  email: string;
  pseudo: string;
  requestedAt: string;
  scheduledFor: string;
  daysRemaining: number;
}

export const AccountTrashCenter: React.FC = () => {
  const [items, setItems] = useState<TrashAccountItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [actionMsg, setActionMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  
  // Modals
  const [selectedItemForDelete, setSelectedItemForDelete] = useState<TrashAccountItem | null>(null);
  const [showEmptyModal, setShowEmptyModal] = useState(false);
  const [emptyConfirmationText, setEmptyConfirmationText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const fetchTrashItems = async () => {
    setLoading(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/founder/trash', {
        headers: {
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
        }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setItems(data.items || []);
      } else {
        setActionMsg({ type: 'error', text: data.error || 'Erreur chargement corbeille.' });
      }
    } catch (err) {
      setActionMsg({ type: 'error', text: 'Impossible de joindre le serveur.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTrashItems();
  }, []);

  const handleRestore = async (uid: string) => {
    setIsProcessing(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/founder/trash/restore', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
        },
        body: JSON.stringify({ uid })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setActionMsg({ type: 'success', text: 'Compte restauré et réactivé avec succès.' });
        fetchTrashItems();
      } else {
        setActionMsg({ type: 'error', text: data.error || 'Erreur lors de la restauration.' });
      }
    } catch (err) {
      setActionMsg({ type: 'error', text: 'Erreur réseau lors de la restauration.' });
    } finally {
      setIsProcessing(false);
      setTimeout(() => setActionMsg(null), 4000);
    }
  };

  const handlePermanentDelete = async () => {
    if (!selectedItemForDelete) return;
    setIsProcessing(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/founder/trash/permanently-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
        },
        body: JSON.stringify({ uid: selectedItemForDelete.uid })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setActionMsg({ type: 'success', text: `Compte ${selectedItemForDelete.email} supprimé définitivement.` });
        setSelectedItemForDelete(null);
        fetchTrashItems();
      } else {
        setActionMsg({ type: 'error', text: data.error || 'Erreur lors de la suppression.' });
      }
    } catch (err) {
      setActionMsg({ type: 'error', text: 'Erreur réseau.' });
    } finally {
      setIsProcessing(false);
      setTimeout(() => setActionMsg(null), 4000);
    }
  };

  const handleEmptyTrash = async () => {
    if (emptyConfirmationText.trim().toUpperCase() !== 'VIDER') return;
    setIsProcessing(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/founder/trash/empty', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
        },
        body: JSON.stringify({ confirmationWord: emptyConfirmationText.trim() })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setActionMsg({ type: 'success', text: data.message || 'Corbeille vidée avec succès.' });
        setShowEmptyModal(false);
        setEmptyConfirmationText('');
        fetchTrashItems();
      } else {
        setActionMsg({ type: 'error', text: data.error || 'Erreur lors de la purge de la corbeille.' });
      }
    } catch (err) {
      setActionMsg({ type: 'error', text: 'Erreur réseau.' });
    } finally {
      setIsProcessing(false);
      setTimeout(() => setActionMsg(null), 4000);
    }
  };

  const handlePurgeExpired = async () => {
    setIsProcessing(true);
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/founder/trash/purge-expired', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {})
        }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setActionMsg({ type: 'success', text: data.message || 'Purge des comptes échus terminée.' });
        fetchTrashItems();
      } else {
        setActionMsg({ type: 'error', text: data.error || 'Erreur lors de la purge.' });
      }
    } catch (err) {
      setActionMsg({ type: 'error', text: 'Erreur réseau.' });
    } finally {
      setIsProcessing(false);
      setTimeout(() => setActionMsg(null), 4000);
    }
  };

  const filteredItems = items.filter(item => {
    const q = searchQuery.toLowerCase();
    return item.email.toLowerCase().includes(q) || item.pseudo.toLowerCase().includes(q) || item.uid.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-red-900/40 via-amber-900/20 to-slate-900 border border-red-500/30 rounded-2xl p-6 text-white relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-500/20 border border-red-500/40 flex items-center justify-center text-red-400">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-black tracking-tight">Corbeille des Comptes Citizens</h2>
                <p className="text-xs text-red-200/80">Délai de rétention de 30 jours avant suppression définitive irreversible.</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchTrashItems}
              disabled={loading || isProcessing}
              className="px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-all"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
            <button
              onClick={handlePurgeExpired}
              disabled={loading || isProcessing}
              className="px-3.5 py-2 rounded-xl bg-amber-500/20 border border-amber-500/40 hover:bg-amber-500/30 text-amber-300 text-xs font-semibold flex items-center gap-1.5 transition-all"
            >
              <Clock className="w-3.5 h-3.5" />
              Purger comptes échus
            </button>
            <button
              onClick={() => setShowEmptyModal(true)}
              disabled={loading || isProcessing || items.length === 0}
              className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg shadow-red-900/30 transition-all disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Vider la corbeille
            </button>
          </div>
        </div>
      </div>

      {/* Toast Notice */}
      {actionMsg && (
        <div className={`p-4 rounded-xl border flex items-center justify-between text-sm font-semibold animate-in fade-in ${
          actionMsg.type === 'success' 
            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' 
            : 'bg-red-500/10 border-red-500/30 text-red-300'
        }`}>
          <div className="flex items-center gap-2">
            {actionMsg.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <AlertTriangle className="w-4 h-4 text-red-400" />}
            <span>{actionMsg.text}</span>
          </div>
          <button onClick={() => setActionMsg(null)} className="text-gray-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="text"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Rechercher par pseudo, e-mail ou UID..."
          className="w-full pl-10 pr-4 py-2.5 bg-slate-900/80 border border-slate-700/60 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus:border-red-500/50"
        />
      </div>

      {/* Table List */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        {loading ? (
          <div className="p-12 text-center text-gray-400 flex flex-col items-center gap-3">
            <RefreshCw className="w-6 h-6 animate-spin text-red-400" />
            <span className="text-xs">Chargement des comptes en corbeille...</span>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="p-12 text-center text-gray-500 flex flex-col items-center gap-2">
            <UserX className="w-8 h-8 text-gray-600" />
            <p className="text-sm font-semibold">Aucun compte dans la corbeille.</p>
            <p className="text-xs text-gray-600">Les demandes de suppression apparaîtront ici.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950 text-gray-400 border-b border-slate-800 font-semibold uppercase tracking-wider">
                <tr>
                  <th className="py-3.5 px-4">Utilisateur</th>
                  <th className="py-3.5 px-4">Demande le</th>
                  <th className="py-3.5 px-4">Suppression prévue</th>
                  <th className="py-3.5 px-4">Délai restant</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 text-gray-300">
                {filteredItems.map(item => {
                  const isExpiringSoon = item.daysRemaining <= 3;
                  return (
                    <tr key={item.uid} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-white text-sm">{item.pseudo}</div>
                        <div className="text-gray-400 text-xs font-mono">{item.email}</div>
                        <div className="text-[10px] text-gray-600 font-mono">UID: {item.uid}</div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-gray-400">
                        {new Date(item.requestedAt).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-gray-400">
                        {new Date(item.scheduledFor).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2.5 py-1 rounded-full font-bold text-[11px] inline-flex items-center gap-1 ${
                          item.daysRemaining <= 0
                            ? 'bg-red-500/20 border border-red-500/40 text-red-400'
                            : isExpiringSoon
                            ? 'bg-amber-500/20 border border-amber-500/40 text-amber-300'
                            : 'bg-slate-800 border border-slate-700 text-gray-300'
                        }`}>
                          <Clock className="w-3 h-3" />
                          {item.daysRemaining <= 0 ? 'Échu (À purger)' : `${item.daysRemaining} j restants`}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleRestore(item.uid)}
                            disabled={isProcessing}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 font-semibold text-xs flex items-center gap-1 transition-all"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Restaurer
                          </button>
                          <button
                            onClick={() => setSelectedItemForDelete(item)}
                            disabled={isProcessing}
                            className="px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-400 font-semibold text-xs flex items-center gap-1 transition-all"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Supprimer
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Single Permanent Delete */}
      {selectedItemForDelete && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-red-500/40 rounded-2xl max-w-md w-full p-6 text-white space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3 text-red-400">
              <ShieldAlert className="w-6 h-6" />
              <h3 className="text-lg font-bold">Confirmation de suppression définitive</h3>
            </div>
            <p className="text-xs text-gray-300 leading-relaxed">
              Êtes-vous sûr de vouloir supprimer définitivement le compte de <strong className="text-white">{selectedItemForDelete.pseudo}</strong> ({selectedItemForDelete.email}) ?
              <br /><br />
              Le compte Firebase Auth, la fiche utilisateur et ses données privées seront détruits sans délai.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => setSelectedItemForDelete(null)}
                disabled={isProcessing}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-gray-300"
              >
                Annuler
              </button>
              <button
                onClick={handlePermanentDelete}
                disabled={isProcessing}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-bold text-white shadow-lg shadow-red-900/40"
              >
                {isProcessing ? 'Suppression...' : 'Supprimer définitivement'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Empty Trash */}
      {showEmptyModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-red-500/50 rounded-2xl max-w-md w-full p-6 text-white space-y-4 animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3 text-red-500">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="text-lg font-bold">Vider la corbeille des comptes</h3>
            </div>
            <p className="text-xs text-gray-300 leading-relaxed">
              Cette action supprimera définitivement <strong className="text-red-400">{items.length} compte(s)</strong> actuellement en corbeille.
              <br />
              Pour confirmer, veuillez saisir exactement le mot <strong className="text-red-400 font-mono">VIDER</strong> ci-dessous :
            </p>
            <input
              type="text"
              value={emptyConfirmationText}
              onChange={e => setEmptyConfirmationText(e.target.value)}
              placeholder="Saisissez VIDER"
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-700 rounded-xl text-sm font-mono text-white focus:outline-none focus:border-red-500"
            />
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                onClick={() => { setShowEmptyModal(false); setEmptyConfirmationText(''); }}
                disabled={isProcessing}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-gray-300"
              >
                Annuler
              </button>
              <button
                onClick={handleEmptyTrash}
                disabled={isProcessing || emptyConfirmationText.trim().toUpperCase() !== 'VIDER'}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-xs font-bold text-white disabled:opacity-40 shadow-lg shadow-red-900/40"
              >
                {isProcessing ? 'Suppression en cours...' : 'Vider la corbeille'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
