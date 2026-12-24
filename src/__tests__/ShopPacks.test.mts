import { sanitizePacks, effectivePacks, packBenefits, isStudentEmail, DEFAULT_PACKS, packBuyable, packVisibleToCitizen } from "../config/shopPacks.ts";
import assert from "node:assert";
assert.equal(DEFAULT_PACKS.every((p) => p.status === "HIDDEN"), true, "tous masqués au départ");
assert.deepEqual(effectivePacks(undefined), DEFAULT_PACKS, "sans catalogue : packs de départ");
assert.deepEqual(effectivePacks({ packs: [] }), [], "catalogue vide du Fondateur : respecté");
const r = sanitizePacks({ packs: [
  { id: "a b", title: "Test", priceNetXof: 1000, status: "ACTIVE", components: [{ kind: "trip_pass", days: 30 }, { kind: "trip_pass", days: 5 }, { kind: "hack", days: 3 }] },
  { id: "x", title: "Sans composant", priceNetXof: 1000, components: [] },
  { id: "y", title: "Prix bas", priceNetXof: 10, components: [{ kind: "aines", days: 5 }] },
  { id: "z", title: "Statut bizarre", priceNetXof: 1500.5, components: [{ kind: "aines", days: 5 }] },
  { id: "w", title: "Statut inconnu", priceNetXof: 1500, status: "WEIRD", components: [{ kind: "aines", days: 400 }, { kind: "aines", days: 10 }] }
] });
assert.equal(r.length, 2);
assert.equal(r[0].id, "a_b");
assert.equal(r[0].components.length, 1, "composant inconnu et doublon retirés");
assert.equal(r[1].status, "HIDDEN", "statut inconnu : masqué");
assert.equal(r[1].components[0].days, 10, "durée hors limites ignorée");
assert.ok(packBenefits(r[0])[0].includes("Pass Trajet pendant 30 jours"));
assert.equal(packBuyable({ ...r[0], status: "MAINTENANCE" }), false);
assert.equal(packVisibleToCitizen({ ...r[0], status: "HIDDEN" }), false);
assert.equal(isStudentEmail("awa@univ-fhb.edu.ci"), true);
assert.equal(isStudentEmail("kofi@monecole.org"), false, "domaine non reconnu : refusé");
assert.equal(isStudentEmail("a@etudiant.univ-abidjan.ci"), true);
assert.equal(isStudentEmail("a@gmail.com"), false);
assert.equal(isStudentEmail("a@evil-education.com"), false);
assert.equal(isStudentEmail("pas un mail"), false);
console.log("ok");
