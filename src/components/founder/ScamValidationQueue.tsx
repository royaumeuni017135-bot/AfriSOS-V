import React, { useState, useEffect } from 'react';
import { 
  ShieldAlert, 
  Check, 
  X, 
  RefreshCw, 
  Clock, 
  Phone, 
  Link as LinkIcon, 
  DollarSign, 
  HelpCircle, 
  Loader2, 
  Hash, 
  User, 
  Calendar 
} from 'lucide-react';
import { auth } from '../../config/firebase';

interface ScamReportItem {
  id: string;
  type: 'NUMERO' | 'PRIX' | 'LIEN' | 'AUTRE';
  valeur: string;
  normalizedValue?: string;
  hash?: string;
  category: string;
  description?: string;
  reporterId: string;
  status: 'PENDING' | 'VALIDATED' | 'REJECTED';
  createdAt: string;
}

interface ScamValidationQueueProps {
  triggerQuickAction?: (msg: string) => void;
}

export const ScamValidationQueue: React.FC<ScamValidationQueueProps> = ({ triggerQuickAction }) => {
  const [reports, setReports] = useState<ScamReportItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchPendingReports = async () => {
    setLoading(true);
    setError(null);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error("Authentification Fondateur requise.");
      const token = await user.getIdToken();
      const res = await fetch('/api/admin/scam/pending', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Erreur lors du chargement des signalements.");
      setReports(data.reports || []);
    } catch (err: any) {
      setError(err?.message || "Impossible de charger la file de validation.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPendingReports();
  }, []);

  const handleReview = async (reportId: string, newStatus: 'VALIDATED' | 'REJECTED') => {
    setProcessingId(reportId);
    try {
      const user = auth.currentUser;
      if (!user) throw new Error("Authentification requise.");
      const token = await user.getIdToken();

      let rejectionReason: string | undefined = undefined;
      if (newStatus === 'REJECTED') {
        const inputReason = window.prompt("Motif du rejet (facultatif) :");
        if (inputReason === null) {
          setProcessingId(null);
          return;
        }
        rejectionReason = inputReason.trim() || undefined;
      }

      const res = await fetch('/api/admin/scam/review', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          reportId,
          status: newStatus,
          rejectionReason
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || data.error || "Erreur de traitement.");

      const successMsg = `Signalement #${reportId.slice(0, 8)} ${newStatus === 'VALIDATED' ? 'validé et activé' : 'rejeté'}.`;
      if (triggerQuickAction) {
        triggerQuickAction(successMsg);
      }
      setReports(prev => prev.filter(r => r.id !== reportId));
    } catch (err: any) {
      alert("Erreur: " + (err?.message || err));
    } finally {
      setProcessingId(null);
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'NUMERO': return <Phone className="w-4 h-4 text-amber-500" />;
      case 'LIEN': return <LinkIcon className="w-4 h-4 text-blue-500" />;
      case 'PRIX': return <DollarSign className="w-4 h-4 text-emerald-500" />;
      default: return <HelpCircle className="w-4 h-4 text-purple-500" />;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white dark:bg-[#0A0D14] rounded-2xl border border-[#D4AF37]/40 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-500" />
            <h2 className="text-base font-black font-serif text-[#171513] dark:text-white">
              File de Validation des Arnaques (Scam Reports)
            </h2>
            <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30">
              {reports.length} en attente
            </span>
          </div>
          <p className="text-xs text-[#57524D] dark:text-gray-400 mt-1">
            Seuls les signalements validés par le Fondateur sont comptabilisés par Raphaël via l'outil checkScamSignal.
          </p>
        </div>

        <button
          onClick={fetchPendingReports}
          disabled={loading}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-xs font-mono font-bold text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 transition-all shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Rafraîchir</span>
        </button>
      </div>

      {error && (
        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-600 dark:text-red-400">
          {error}
        </div>
      )}

      {loading && reports.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-[#0A0D14] rounded-2xl border border-gray-200 dark:border-gray-800 text-gray-400">
          <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#D4AF37] mb-2" />
          <span className="text-xs font-mono">Chargement des signalements...</span>
        </div>
      ) : reports.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-[#0A0D14] rounded-2xl border border-gray-200 dark:border-gray-800 text-gray-400 space-y-2">
          <ShieldAlert className="w-8 h-8 mx-auto text-emerald-500 opacity-60" />
          <h3 className="text-sm font-bold text-[#171513] dark:text-white">Aucun signalement d'arnaque en attente</h3>
          <p className="text-xs max-w-sm mx-auto text-gray-500">
            Tous les signalements citoyens ont été modérés ou aucun nouveau signalement n'a été transmis.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {reports.map(report => (
            <div
              key={report.id}
              className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#E5E0D5] dark:border-gray-800 hover:border-[#D4AF37]/50 transition-all space-y-3"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 dark:border-gray-800/60 pb-3">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-gray-100 dark:bg-gray-800">
                    {getTypeIcon(report.type)}
                  </div>
                  <span className="text-xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-800 text-[#171513] dark:text-gray-300">
                    {report.type}
                  </span>
                  <span className="text-xs font-bold text-[#8A6A12] dark:text-[#D4AF37]">
                    {report.category}
                  </span>
                </div>

                <div className="flex items-center gap-3 text-[11px] text-gray-400 font-mono">
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    {new Date(report.createdAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}
                  </span>
                  <span className="flex items-center gap-1">
                    <User className="w-3.5 h-3.5" />
                    Citoyen : {report.reporterId.slice(0, 8)}...
                  </span>
                </div>
              </div>

              {/* Contenu & Valeur */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 space-y-1">
                  <span className="text-[10px] font-mono font-bold uppercase text-gray-400 block">
                    Valeur signalée (Accès Fondateur Exclusif) :
                  </span>
                  <div className="font-mono font-bold text-sm text-[#171513] dark:text-amber-400 select-text">
                    {report.valeur}
                  </div>
                  {report.hash && (
                    <div className="text-[10px] font-mono text-gray-400 flex items-center gap-1 truncate pt-1">
                      <Hash className="w-3 h-3 shrink-0" />
                      Hash SHA-256 : <span className="truncate">{report.hash}</span>
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-[#FAF7F0] dark:bg-black/40 border border-[#E5E0D5] dark:border-gray-800 space-y-1">
                  <span className="text-[10px] font-mono font-bold uppercase text-gray-400 block">
                    Description citoyenne :
                  </span>
                  <p className="text-xs text-gray-700 dark:text-gray-300 italic">
                    {report.description || 'Aucune description fournie.'}
                  </p>
                </div>
              </div>

              {/* Boutons d'action */}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  onClick={() => handleReview(report.id, 'REJECTED')}
                  disabled={processingId === report.id}
                  className="px-4 py-2 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500 hover:text-white border border-red-500/30 text-xs font-mono font-bold flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                >
                  <X className="w-4 h-4" />
                  <span>Rejeter</span>
                </button>

                <button
                  onClick={() => handleReview(report.id, 'VALIDATED')}
                  disabled={processingId === report.id}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-mono font-bold flex items-center gap-1.5 transition-all shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {processingId === report.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  <span>Valider le signalement</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
