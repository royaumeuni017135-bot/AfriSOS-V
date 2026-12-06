import assert from 'node:assert/strict';
import { computeMonthlyReport, previousMonthKey, monthLabelOf, reportToCsv } from './proMonthlyReport.ts';

assert.equal(previousMonthKey('2026-01'), '2025-12');
assert.equal(monthLabelOf('2026-12'), 'décembre 2026');
const alerts = [
  { type: 'SOS', status: 'CLOSED', createdAt: '2026-12-02T10:00:00Z', acknowledgedAt: '2026-12-02T10:10:00Z', closedAt: '2026-12-02T11:00:00Z' },
  { type: 'PANNE', status: 'OPEN', createdAt: '2026-12-03T10:00:00Z' },
  { type: 'SOS', status: 'CLOSED', createdAt: '2026-11-20T10:00:00Z' }
];
const r = computeMonthlyReport(alerts, [{ onDuty: true, gpsConsent: { given: true } }, { status: 'invited' }], [{ status: 'ACTIF', assignedDriverId: 'a' }, { status: 'INACTIF' }], '2026-12');
assert.equal(r.alertsTotal, 2);
assert.equal(r.alertsPrevMonth, 1);
assert.equal(r.alertsClosed, 1);
assert.equal(r.avgAckMinutes, 10);
assert.equal(r.avgCloseMinutes, 60);
assert.equal(r.byType.SOS, 1);
assert.equal(r.onDutyNow, 1);
assert.equal(r.gpsConsentCount, 1);
assert.equal(r.vehiclesActive, 1);
assert.ok(reportToCsv(r, '=Evil').includes("\"'=Evil\""));
console.log('ok');
