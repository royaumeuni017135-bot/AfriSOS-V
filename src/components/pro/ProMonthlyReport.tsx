import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { computeMonthlyReport, monthKeyOf, previousMonthKey, reportToCsv } from '../../utils/proMonthlyReport';
import { useProLanguage } from '../../context/ProLanguageContext';

interface Props {
  companyName: string;
  alerts: any[];
  members: any[];
  vehicles: any[];
}

const fmtMin = (v: number | null) => (v === null ? '—' : v < 60 ? `${v} min` : `${Math.floor(v / 60)} h ${v % 60} min`);

export const ProMonthlyReport: React.FC<Props> = ({ companyName, alerts, members, vehicles }) => {
  const { t } = useProLanguage();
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
        <h4 className="text-sm font-bold text-[#171513] dark:text-white">{t(`Rapport de ${report.monthLabel}`, `Report for ${report.monthLabel}`)}</h4>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setKey(previousMonthKey(currentKey))} aria-pressed={key !== currentKey}
            className="min-h-[44px] px-3 rounded-xl text-xs font-bold border border-[#D4AF37]/50 text-[#171513] dark:text-white">{t('Mois dernier', 'Last month')}</button>
          <button type="button" onClick={() => setKey(currentKey)} aria-pressed={key === currentKey}
            className="min-h-[44px] px-3 rounded-xl text-xs font-bold border border-[#D4AF37]/50 text-[#171513] dark:text-white">{t('Ce mois', 'This month')}</button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Cell label={t('Alertes', 'Alerts')} value={report.alertsTotal} testId="report-alerts" />
        <Cell label={t('Clôturées', 'Closed')} value={`${report.alertsClosed} / ${report.alertsTotal}`} />
        <Cell label={t('Prise en charge moyenne', 'Average response time')} value={fmtMin(report.avgAckMinutes)} />
        <Cell label={t('Clôture moyenne', 'Average time to close')} value={fmtMin(report.avgCloseMinutes)} />
        <Cell label={t('Véhicules actifs', 'Active vehicles')} value={`${report.vehiclesActive} / ${report.vehiclesCount}`} />
        <Cell label={t('Accords GPS', 'GPS consents')} value={`${report.gpsConsentCount} / ${report.membersCount}`} />
      </div>
      <p className="text-xs text-[#57524D] dark:text-[#CBD5E1]">
        {report.alertsPrevMonth === 0 && report.alertsTotal === 0
          ? t('Aucune alerte ce mois-ci.', 'No alerts this month.')
          : diff === 0
          ? t('Autant d’alertes que le mois précédent.', 'Same number of alerts as last month.')
          : diff > 0
          ? t(`${diff} alerte(s) de plus que le mois précédent.`, `${diff} more alert(s) than last month.`)
          : t(`${-diff} alerte(s) de moins que le mois précédent.`, `${-diff} fewer alert(s) than last month.`)}
      </p>
      <button type="button" onClick={download} data-testid="report-download"
        className="w-full min-h-[44px] rounded-2xl bg-[#D4AF37] text-black text-xs font-black flex items-center justify-center gap-2">
        <Download className="w-4 h-4" /> {t('Télécharger le rapport (CSV)', 'Download the report (CSV)')}
      </button>
    </section>
  );
};
