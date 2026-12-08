import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { computeMonthlyReport, monthKeyOf, previousMonthKey, reportToCsv } from '../../utils/proMonthlyReport';

interface Props {
  companyName: string;
  alerts: any[];
  members: any[];
  vehicles: any[];
}

const fmtMin = (v: number | null) => (v === null ? '—' : v < 60 ? `${v} min` : `${Math.floor(v / 60)} h ${v % 60} min`);

export const ProMonthlyReport: React.FC<Props> = ({ companyName, alerts, members, vehicles }) => {
  const currentKey = monthKeyOf(new Date());
  const [key, setKey] = useState(currentKey);
  const report = useMemo(() => computeMonthlyReport(alerts, members, vehicles, key), [alerts, members, vehicles, key]);
  const diff = report.alertsTotal - report.alertsPrevMonth;

  const download = () => {
    try {
      const blob = new Blob([reportToCsv(report, companyName)], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rapport-${report.monthKey}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      /* téléchargement indisponible */
    }
  };

  const Cell = ({ label, value, testId }: { label: string; value: string | number; testId?: string }) => (
    <div className="p-3 rounded-2xl bg-white dark:bg-[#0A0D14] border border-[#D4AF37]/30" data-testid={testId}>
      <p className="text-xs text-[#57524D] dark:text-[#CBD5E1] font-bold">{label}</p>
      <p className="text-lg font-mono font-black text-[#171513] dark:text-white">{value}</p>
    </div>
  );

  return (
    <section className="p-4 rounded-3xl bg-amber-50 dark:bg-[#121620] border border-[#D4AF37]/40 space-y-3" data-testid="pro-monthly-report">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h4 className="text-sm font-bold text-[#171513] dark:text-white">Rapport de {report.monthLabel}</h4>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setKey(previousMonthKey(currentKey))} aria-pressed={key !== currentKey}
            className="min-h-[44px] px-3 rounded-xl text-xs font-bold border border-[#D4AF37]/50 text-[#171513] dark:text-white">Mois dernier</button>
          <button type="button" onClick={() => setKey(currentKey)} aria-pressed={key === currentKey}
            className="min-h-[44px] px-3 rounded-xl text-xs font-bold border border-[#D4AF37]/50 text-[#171513] dark:text-white">Ce mois</button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Cell label="Alertes" value={report.alertsTotal} testId="report-alerts" />
        <Cell label="Clôturées" value={`${report.alertsClosed} / ${report.alertsTotal}`} />
        <Cell label="Prise en charge moyenne" value={fmtMin(report.avgAckMinutes)} />
        <Cell label="Clôture moyenne" value={fmtMin(report.avgCloseMinutes)} />
        <Cell label="Véhicules actifs" value={`${report.vehiclesActive} / ${report.vehiclesCount}`} />
        <Cell label="Accords GPS" value={`${report.gpsConsentCount} / ${report.membersCount}`} />
      </div>
      <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">
        {report.alertsPrevMonth === 0 && report.alertsTotal === 0
          ? "Aucune alerte ce mois-ci."
          : diff === 0
          ? 'Autant d’alertes que le mois précédent.'
          : diff > 0
          ? `${diff} alerte(s) de plus que le mois précédent.`
          : `${-diff} alerte(s) de moins que le mois précédent.`}
      </p>
      <button type="button" onClick={download} data-testid="report-download"
        className="w-full min-h-[44px] rounded-2xl bg-[#D4AF37] text-black text-xs font-black flex items-center justify-center gap-2">
        <Download className="w-4 h-4" /> Télécharger le rapport (CSV)
      </button>
    </section>
  );
};
