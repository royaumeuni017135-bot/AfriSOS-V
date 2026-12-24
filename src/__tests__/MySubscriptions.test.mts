import { buildReceipt, buildActive, planTitle } from "../../server/mySubscriptions.ts";
import assert from "node:assert";
const now = Date.parse("2026-12-04T10:00:00Z");
const fut = "2026-12-20T00:00:00Z", past = "2026-11-01T00:00:00Z";
let a = buildActive({ subscription: { planId: "PRO", status: "active", expiresAt: fut, billingPeriod: "monthly" }, sentinelPass: { active: true, expiresAt: fut }, securityPack: { expiresAt: fut, label: "Pack Sécurité" }, circles: [{ id: "c1", plan: "FAMILY_PLUS", active: true, expiryDate: fut }], nowMs: now });
assert.deepEqual(a.map(x => x.kind), ["PLAN", "SENTINEL_PASS", "SECURITY_PACK", "FAMILY"]);
assert.equal(a.find(x => x.kind === "FAMILY")!.canCancel, false);
a = buildActive({ subscription: { planId: "PRO", status: "active", expiresAt: past }, sentinelPass: { active: false, expiresAt: fut }, securityPack: { expiresAt: past }, circles: [{ id: "c", plan: "FREE", expiryDate: fut }], nowMs: now });
assert.equal(a.length, 0, "expirés / gratuits / désactivés : rien d'actif");
assert.equal(buildActive({ subscription: { planId: "FREE", status: "active", expiresAt: fut }, sentinelPass: null, securityPack: null, circles: [], nowMs: now }).length, 0);
assert.match(planTitle("PRO", "yearly"), /annuel/);
console.log("ok");

// Pass Trajet dans « Gérer mes abonnements »
{
  const nowMs = Date.parse("2026-12-05T10:00:00Z");
  const list = buildActive({ subscription: null, sentinelPass: null, securityPack: null, tripPass: { label: "Pass Trajet 7 jours", startsAt: "2026-12-05T09:00:00Z", expiresAt: "2026-12-12T09:00:00Z" }, circles: [], nowMs });
  assert.equal(list.length, 1);
  assert.equal(list[0].kind, "TRIP_PASS");
  assert.equal(list[0].canCancel, true);
  const expired = buildActive({ subscription: null, sentinelPass: null, securityPack: null, tripPass: { label: "x", expiresAt: "2026-12-01T09:00:00Z" }, circles: [], nowMs });
  assert.equal(expired.length, 0, "un Pass expiré n'apparaît pas");
  console.log("ok trip pass");
}

// Reçus de paiement
{
  const r = buildReceipt("abcd1234-ef", { status: "CREDITED", priceXof: 2100, netPriceXof: 2000, label: "Pass Trajet 7 jours", creditedAt: "2026-12-05T10:00:00Z", sandbox: true });
  assert.ok(r);
  assert.match(r!.number, /^AFS-2026-ABCD1234$/);
  assert.equal(r!.feesXof, 100);
  assert.equal(r!.totalXof, 2100);
  assert.equal(r!.test, true);
  assert.equal(buildReceipt("x", { status: "PENDING", priceXof: 2100 }), null, "pas de reçu sans paiement");
  assert.equal(buildReceipt("x", { status: "CREDITED", priceXof: 0 }), null);
  console.log("ok receipts");
}
