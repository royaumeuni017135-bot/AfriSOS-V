import React, { useState } from 'react';
import { AlertTriangle, ShieldAlert, CheckCircle2, Clock, Plus, Send } from 'lucide-react';
import { FleetAlert, MemberRole } from '../../types';
import { ProButton } from './ProButton';
import { buildAlertsCsv } from '../../utils/csvExport';

interface ProAlertsTabProps {
  alerts: FleetAlert[];
  myRole: MemberRole;
  currentUserId?: string;
  onTriggerAlert: (
    type: 'SOS' | 'ACCIDENT' | 'PANNE' | 'DANGER',
    message: string
  ) => Promise<void>;
  onAcknowledgeAlert: (alertId: string) => Promise<void>;
  onCloseAlert: (alertId: string, closingNote: string) => Promise<void>;
}

export const ProAlertsTab: React.FC<ProAlertsTabProps> = ({
  alerts,
  myRole,
  currentUserId,
  onTriggerAlert,
  onAcknowledgeAlert,
  onCloseAlert
}) => {
  const [showNewAlertForm, setShowNewAlertForm] = useState(false);
  const [alertType, setAlertType] = useState<'SOS' | 'ACCIDENT' | 'PANNE' | 'DANGER'>('SOS');
  const [alertMessage, setAlertMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [closingAlertId, setClosingAlertId] = useState<string | null>(null);
  const [closingNote, setClosingNote] = useState('');

  const isManager = myRole === 'OWNER' || myRole === 'ADMIN' || myRole === 'FIELD_ORGANIZER';

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await onTriggerAlert(
        alertType,
        alertMessage.trim() || `Alerte ${alertType} déclenchée par un membre de la flotte`
      );
      setAlertMessage('');
      setShowNewAlertForm(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmClose = async (alertId: string) => {
    setIsSubmitting(true);
    try {
      await onCloseAlert(alertId, closingNote.trim() || 'Situation résolue');
      setClosingAlertId(null);
      setClosingNote('');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStatusBadge = (alertItem: FleetAlert) => {
    if (alertItem.status === 'OPEN') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300 border border-red-500/40 flex items-center gap-1">
          <ShieldAlert className="w-3 h-3" /> OUVERTE
        </span>
      );
    }
    if (alertItem.status === 'ACKNOWLEDGED') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-500/40 flex items-center gap-1">
          <Clock className="w-3 h-3" /> PRISE EN CHARGE
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
        <CheckCircle2 className="w-3 h-3" /> CLÔTURÉE
      </span>
    );
  };

  const canExport = (myRole === 'OWNER' || myRole === 'ADMIN') && alerts.length > 0;
  const exportCsv = () => {
    try {
      const blob = new Blob([buildAlertsCsv(alerts)], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `alertes-equipe-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { /* export impossible : rien ne casse */ }
  };

  return (
    <div className="space-y-4" data-testid="pro-alerts-tab">
      {canExport && (
        <button type="button" onClick={exportCsv} data-testid="export-alerts-csv" className="w-full min-h-[44px] rounded-2xl border border-[#D4AF37]/50 text-xs font-bold text-[#8A6A12] dark:text-[#D4AF37] cursor-pointer">
          Exporter le rapport des alertes (CSV, ouvre dans Excel)
        </button>
      )}
      {/* Header & Quick Trigger */}
      <div className="p-4 sm:p-5 rounded-3xl bg-[#0F141F] text-white border border-[#D4AF37]/40 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#D4AF37]" />
              Centre d'alertes Flotte ({alerts.filter((a) => a.status !== 'CLOSED').length} active(s))
            </h3>
            <p className="text-[11px] text-[#57524D] dark:text-[#CBD5E1] mt-0.5">
              Suivi en 3 étapes : Ouverte → Prise en charge → Clôturée avec rapport.
            </p>
          </div>
          <ProButton
            variant="danger"
            onClick={() => setShowNewAlertForm(!showNewAlertForm)}
            leftIcon={<Plus className="w-4 h-4" />}
            className="min-h-[44px] text-xs px-3 shrink-0"
            data-testid="pro-open-alert-form-btn"
          >
            <span>Lancer une alerte</span>
          </ProButton>
        </div>

        {showNewAlertForm && (
          <form
            onSubmit={handleCreateAlert}
            className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-3 pt-3"
          >
            <div className="grid grid-cols-4 gap-2">
              {(['SOS', 'ACCIDENT', 'PANNE', 'DANGER'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setAlertType(t)}
                  className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                    alertType === t
                      ? 'bg-red-600 text-white border-red-400'
                      : 'bg-black/5 dark:bg-white/5 text-[#383531] dark:text-[#CBD5E1] border-gray-300 dark:border-white/10 hover:bg-black/10 dark:hover:bg-white/10'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={alertMessage}
              onChange={(e) => setAlertMessage(e.target.value)}
              placeholder="Précisez la situation (ex: Panne moteur pont HKB, besoin d'assistance)..."
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0A0D14] border border-gray-700 text-xs text-white outline-none focus:border-[#D4AF37]"
              data-testid="pro-alert-message-input"
            />
            <div className="flex justify-end gap-2">
              <ProButton
                type="button"
                variant="secondary"
                onClick={() => setShowNewAlertForm(false)}
                className="min-h-[40px] text-xs px-3"
              >
                Annuler
              </ProButton>
              <ProButton
                type="submit"
                variant="danger"
                isLoading={isSubmitting}
                leftIcon={<Send className="w-3.5 h-3.5" />}
                className="min-h-[40px] text-xs px-4"
                data-testid="pro-submit-alert-btn"
              >
                Envoyer l'alerte à la flotte
              </ProButton>
            </div>
          </form>
        )}
      </div>

      {/* Alerts List */}
      <div className="space-y-3">
        {alerts.length === 0 ? (
          <div className="p-6 text-center rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <h4 className="text-xs font-bold text-[#171513] dark:text-white">
              Aucune alerte en cours dans votre flotte
            </h4>
            <p className="text-[11px] text-[#57524D] dark:text-[#CBD5E1]">
              Toutes les équipes sont opérationnelles. En cas d'urgence terrain, les alertes apparaissent ici.
            </p>
          </div>
        ) : (
          alerts.map((a) => {
            const canClose = isManager || a.triggeredByUid === currentUserId;
            return (
              <div
                key={a.id}
                className="p-4 rounded-3xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30 shadow-xs space-y-3"
                data-testid={`pro-alert-card-${a.id}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black bg-red-600 text-white">
                        {a.type}
                      </span>
                      <span className="text-xs font-bold text-[#171513] dark:text-white">
                        {a.triggeredByName}
                      </span>
                      {a.vehicleName && (
                        <span className="text-[11px] font-mono text-[#8A6A12] dark:text-[#D4AF37]">
                          • {a.vehicleName}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#171513] dark:text-gray-200 mt-1.5 font-medium">
                      {a.message}
                    </p>
                  </div>
                  {renderStatusBadge(a)}
                </div>

                {/* History / Status Details */}
                <div className="text-[11px] text-[#57524D] dark:text-[#CBD5E1] space-y-1 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <div>
                    Déclenchée le{' '}
                    <span className="font-mono">
                      {new Date(a.createdAt).toLocaleString('fr-FR', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                  {a.acknowledgedByName && (
                    <div className="text-amber-700 dark:text-amber-300 font-medium">
                      Prise en charge par <strong>{a.acknowledgedByName}</strong>
                    </div>
                  )}
                  {a.status === 'CLOSED' && (
                    <div className="text-emerald-700 dark:text-emerald-300 font-medium">
                      Clôturée par <strong>{a.closedByName || 'Superviseur'}</strong>
                      {a.closingNote ? ` — Note : « ${a.closingNote} »` : ''}
                    </div>
                  )}
                </div>

                {/* Actions for Managers / Author */}
                {a.status !== 'CLOSED' && (
                  <div className="pt-2 flex flex-wrap items-center gap-2">
                    {a.status === 'OPEN' && isManager && (
                      <ProButton
                        variant="secondary"
                        onClick={() => onAcknowledgeAlert(a.id)}
                        disabled={isSubmitting}
                        className="min-h-[40px] text-xs px-3"
                        data-testid={`pro-ack-alert-${a.id}`}
                      >
                        Prendre en charge
                      </ProButton>
                    )}

                    {canClose && closingAlertId !== a.id && (
                      <ProButton
                        variant="primary"
                        onClick={() => setClosingAlertId(a.id)}
                        disabled={isSubmitting}
                        className="min-h-[40px] text-xs px-3"
                        data-testid={`pro-open-close-alert-${a.id}`}
                      >
                        Clôturer l'alerte
                      </ProButton>
                    )}

                    {closingAlertId === a.id && (
                      <div className="w-full flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={closingNote}
                          onChange={(e) => setClosingNote(e.target.value)}
                          placeholder="Note de clôture (ex: Dépanneuse arrivée, chauffeur en sécurité)..."
                          className="flex-1 min-h-[40px] px-3 rounded-xl bg-gray-50 dark:bg-[#121620] border border-gray-200 dark:border-gray-700 text-xs outline-none"
                          data-testid={`pro-close-note-input-${a.id}`}
                        />
                        <ProButton
                          variant="primary"
                          onClick={() => handleConfirmClose(a.id)}
                          isLoading={isSubmitting}
                          className="min-h-[40px] text-xs px-3"
                          data-testid={`pro-confirm-close-alert-${a.id}`}
                        >
                          Confirmer la clôture
                        </ProButton>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
