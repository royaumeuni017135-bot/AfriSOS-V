import { buildReceiptHtml } from "../utils/receiptHtml.ts";
import assert from "node:assert";
const html = buildReceiptHtml({ number: "AFS-2026-ABCD1234", label: '<script>alert(1)</script>', at: "2026-12-05T10:00:00Z", netXof: 2000, feesXof: 100, totalXof: 2100, test: true }, '"><img src=x>');
assert.ok(!html.includes("<script>alert"), "libellé échappé");
assert.ok(!html.includes('"><img'), "nom client échappé");
assert.ok(html.includes("Paiement de test"));
assert.ok(html.includes("Il ne remplace pas une facture fiscale"));
console.log("ok");
