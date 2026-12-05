/** Export CSV (Excel-compatible : séparateur « ; », BOM UTF-8). Protège contre l'injection de formules (=, +, -, @). */
export function csvCell(v: unknown): string {
  let s = String(v ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  return '﻿' + [headers, ...rows].map((r) => r.map(csvCell).join(';')).join('\r\n');
}

const STATUS_FR: Record<string, string> = { OPEN: 'Ouverte', ACKNOWLEDGED: 'Prise en charge', CLOSED: 'Clôturée' };

/** Rapport des alertes d'équipe : une ligne par alerte. */
export function buildAlertsCsv(alerts: Array<{ createdAt: string; type: string; triggeredByName: string; vehicleName?: string | null; message: string; status: string; acknowledgedByName?: string | null; closedAt?: string | null; closingNote?: string | null }>): string {
  return buildCsv(
    ['Date', 'Type', 'Déclenchée par', 'Véhicule', 'Message', 'Statut', 'Prise en charge par', 'Clôturée le', 'Note de clôture'],
    alerts.map((a) => [a.createdAt, a.type, a.triggeredByName, a.vehicleName || '', a.message, STATUS_FR[a.status] || a.status, a.acknowledgedByName || '', a.closedAt || '', a.closingNote || ''])
  );
}
