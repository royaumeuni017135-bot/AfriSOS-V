// Rapport mensuel Espace Pro (calculé à partir des données de l'équipe, sans coût serveur).
// Fonctions pures : les mois sont calculés en UTC (Abidjan = UTC).

export interface ReportAlert {
  type: string;
  status: string;
  createdAt: string;
  acknowledgedAt?: string | null;
  closedAt?: string | null;
}
export interface ReportMember {
  onDuty?: boolean;
  status?: string;
  gpsConsent?: { given?: boolean } | null;
}
export interface ReportVehicle {
  status?: string;
  assignedDriverId?: string | null;
}

export interface MonthlyReport {
  monthKey: string; // ex. 2026-12
  monthLabel: string; // ex. décembre 2026
  alertsTotal: number;
  alertsPrevMonth: number;
  alertsClosed: number;
  alertsOpen: number;
  byType: Record<string, number>;
  avgAckMinutes: number | null;
  avgCloseMinutes: number | null;
  membersCount: number;
  onDutyNow: number;
  gpsConsentCount: number;
  vehiclesCount: number;
  vehiclesActive: number;
  vehiclesAssigned: number;
}

const MONTHS_FR = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
  'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'
];

export function monthKeyOf(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function previousMonthKey(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

export function monthLabelOf(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${MONTHS_FR[(m || 1) - 1]} ${y}`;
}

function avgMinutes(pairs: Array<[string, string]>): number | null {
  const vals = pairs
    .map(([a, b]) => (Date.parse(b) - Date.parse(a)) / 60000)
    .filter((v) => Number.isFinite(v) && v >= 0);
  if (vals.length === 0) return null;
  return Math.round(vals.reduce((s, v) => s + v, 0) / vals.length);
}

export function computeMonthlyReport(
  alerts: ReportAlert[],
  members: ReportMember[],
  vehicles: ReportVehicle[],
  monthKey: string
): MonthlyReport {
  const inMonth = alerts.filter((a) => monthKeyOf(a.createdAt) === monthKey);
  const prev = previousMonthKey(monthKey);
  const byType: Record<string, number> = {};
  for (const a of inMonth) byType[a.type] = (byType[a.type] || 0) + 1;
  const activeMembers = members.filter((m) => m.status !== 'invited' && m.status !== 'suspended');
  return {
    monthKey,
    monthLabel: monthLabelOf(monthKey),
    alertsTotal: inMonth.length,
    alertsPrevMonth: alerts.filter((a) => monthKeyOf(a.createdAt) === prev).length,
    alertsClosed: inMonth.filter((a) => a.status === 'CLOSED').length,
    alertsOpen: inMonth.filter((a) => a.status !== 'CLOSED').length,
    byType,
    avgAckMinutes: avgMinutes(inMonth.filter((a) => a.acknowledgedAt).map((a) => [a.createdAt, a.acknowledgedAt as string])),
    avgCloseMinutes: avgMinutes(inMonth.filter((a) => a.closedAt).map((a) => [a.createdAt, a.closedAt as string])),
    membersCount: activeMembers.length,
    onDutyNow: members.filter((m) => m.onDuty).length,
    gpsConsentCount: activeMembers.filter((m) => m.gpsConsent?.given === true).length,
    vehiclesCount: vehicles.length,
    vehiclesActive: vehicles.filter((v) => v.status === 'ACTIF').length,
    vehiclesAssigned: vehicles.filter((v) => !!v.assignedDriverId).length
  };
}

export function reportToCsv(r: MonthlyReport, companyName: string): string {
  const clean = (v: string) => `"${String(v).replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`;
  const rows: Array<[string, string | number]> = [
    ['Entreprise', companyName],
    ['Mois', r.monthLabel],
    ['Alertes du mois', r.alertsTotal],
    ['Alertes du mois précédent', r.alertsPrevMonth],
    ['Alertes clôturées', r.alertsClosed],
    ['Alertes encore ouvertes', r.alertsOpen],
    ['Délai moyen de prise en charge (min)', r.avgAckMinutes ?? ''],
    ['Délai moyen de clôture (min)', r.avgCloseMinutes ?? ''],
    ['Membres', r.membersCount],
    ['Membres en service maintenant', r.onDutyNow],
    ['Accords GPS donnés', r.gpsConsentCount],
    ['Véhicules', r.vehiclesCount],
    ['Véhicules actifs', r.vehiclesActive],
    ['Véhicules attribués', r.vehiclesAssigned]
  ];
  return rows.map(([k, v]) => `${clean(k)},${clean(String(v))}`).join('\n') + '\n';
}
