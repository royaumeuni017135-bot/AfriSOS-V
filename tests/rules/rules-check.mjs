// Contrôle automatique des règles Firestore (lancé par GitHub, jamais par l'application).
// Les tests « refusé » sont accompagnés de tests « autorisé » pour être sûrs que le refus
// vient bien de la règle visée et non d'une erreur de configuration.
import { test, before, after } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc, collection, query, where, getDocs } from "firebase/firestore";

let env;
before(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-afrisos",
    firestore: { rules: readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8") },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "users/alice"), { displayName: "Alice", role: "USER", email: "a@x.com" });
    await setDoc(doc(db, "users/bob"), { displayName: "Bob", role: "USER", email: "b@x.com" });
    await setDoc(doc(db, "users/boss"), { displayName: "Boss", role: "FOUNDER", email: "boss@x.com" });
    await setDoc(doc(db, "alerts/pub1"), { alertId: "pub1", status: "ACTIVE", createdBy: "alice", title: "Publiée" });
    await setDoc(doc(db, "alerts/brouillon1"), { alertId: "brouillon1", status: "DRAFT", createdBy: "alice", title: "Brouillon d'Alice" });
    await setDoc(doc(db, "users/alice/tokenWallet/main"), { balance: 10 });
    await setDoc(doc(db, "users/alice/raphaelChat/m1"), { text: "privé" });
  });
});
after(async () => { await env?.cleanup(); });

const alice = () => env.authenticatedContext("alice", { email: "a@x.com", email_verified: true }).firestore();
const boss = () => env.authenticatedContext("boss", { email: "boss@x.com", email_verified: true }).firestore();
const bob = () => env.authenticatedContext("bob", { email: "b@x.com", email_verified: true }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

test("contrôle : le citoyen peut lire son propre profil", async () => {
  await assertSucceeds(getDoc(doc(alice(), "users/alice")));
});
test("contrôle : le citoyen peut modifier un champ sans danger de son profil", async () => {
  await assertSucceeds(updateDoc(doc(alice(), "users/alice"), { displayName: "Alice B." }));
});
test("1. le citoyen ne peut pas se donner un rôle fondateur", async () => {
  await assertFails(updateDoc(doc(alice(), "users/alice"), { role: "FOUNDER" }));
});
test("2. le citoyen ne peut pas se donner des points, un badge ou de la confiance", async () => {
  await assertFails(updateDoc(doc(alice(), "users/alice"), { points: 99999 }));
  await assertFails(updateDoc(doc(alice(), "users/alice"), { badges: ["x"] }));
  await assertFails(updateDoc(doc(alice(), "users/alice"), { trustScore: 100 }));
});
test("3. le citoyen ne peut pas écrire dans son portefeuille de jetons", async () => {
  await assertFails(setDoc(doc(alice(), "users/alice/tokenWallet/main"), { balance: 1000000 }));
});
test("4. le citoyen ne peut pas lire le profil d'un autre", async () => {
  await assertFails(getDoc(doc(alice(), "users/bob")));
});
test("5. personne (même fondateur) ne lit les conversations privées de Raphaël d'un citoyen", async () => {
  await assertSucceeds(getDoc(doc(alice(), "users/alice/raphaelChat/m1")));
  await assertFails(getDoc(doc(boss(), "users/alice/raphaelChat/m1")));
});
test("6. un visiteur non connecté ne lit aucun profil", async () => {
  await assertFails(getDoc(doc(anon(), "users/alice")));
});

test("7. personne (même fondateur) n'accède au coffre des variables depuis l'application", async () => {
  await assertFails(getDoc(doc(boss(), "founderVault/config")));
  await assertFails(setDoc(doc(boss(), "founderVault/config"), { hash: "x" }));
  await assertFails(getDoc(doc(alice(), "founderVaultAudit/a1")));
  await assertFails(getDoc(doc(anon(), "founderVault/config")));
});

test("7b. personne (même fondateur) ne lit ni n'écrit les codes cadeau depuis l'application", async () => {
  await assertFails(getDoc(doc(boss(), "giftCodes/g1")));
  await assertFails(setDoc(doc(alice(), "giftCodes/g1"), { status: "ACTIVE", tokens: 99999 }));
  await assertFails(getDoc(doc(anon(), "giftCodes/g1")));
});

test("7c. les favoris du Profil sont privés (seul le propriétaire, pas même le Fondateur)", async () => {
  await assertSucceeds(setDoc(doc(alice(), "users/alice/profileFavorites/f1"), { id: "f1", label: "Maison" }));
  await assertSucceeds(getDoc(doc(alice(), "users/alice/profileFavorites/f1")));
  await assertFails(getDoc(doc(bob(), "users/alice/profileFavorites/f1")));
  await assertFails(getDoc(doc(boss(), "users/alice/profileFavorites/f1")));
  await assertFails(getDoc(doc(anon(), "users/alice/profileFavorites/f1")));
});

test("8. un brouillon d'alerte n'est lisible que par son auteur et le Fondateur", async () => {
  await assertSucceeds(getDoc(doc(alice(), "alerts/brouillon1")));
  await assertSucceeds(getDoc(doc(boss(), "alerts/brouillon1")));
  await assertFails(getDoc(doc(bob(), "alerts/brouillon1")));
  await assertFails(getDoc(doc(anon(), "alerts/brouillon1")));
});
test("9. les alertes publiées restent lisibles par tous, invités compris", async () => {
  await assertSucceeds(getDoc(doc(anon(), "alerts/pub1")));
  await assertSucceeds(getDocs(query(collection(anon(), "alerts"), where("status", "in", ["ACTIVE", "RESOLVED"]))));
  await assertSucceeds(getDocs(query(collection(alice(), "alerts"), where("createdBy", "==", "alice"))));
  await assertFails(getDocs(collection(anon(), "alerts")));
});

// ---- Anti fausses confirmations / faux « j'aime » (listes de votes vides à la création) ----
const carolDb = async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "users/carol"), { displayName: "Carol", role: "USER", email: "c@x.com", publicPseudo: "Carol_1" });
  });
  return env.authenticatedContext("carol", { email: "c@x.com", email_verified: true }).firestore();
};
const newIncident = (extra = {}) => ({
  authorId: "carol", authorName: "Carol_1", authorPseudo: "Carol_1",
  confirmationsCount: 0, contestationsCount: 0, confirmerIds: [], contesterIds: [], sentinelConfirmerIds: [],
  confidenceStatus: "en_verification", description: "Test", ...extra,
});
const newPublication = (extra = {}) => ({
  authorId: "carol", authorName: "Carol_1", authorPseudo: "Carol_1",
  likesCount: 0, dislikesCount: 0, commentsCount: 0, likedBy: [], dislikedBy: [], caption: "Test", ...extra,
});

test("10. contrôle : un citoyen peut créer un incident normal (listes de votes vides)", async () => {
  await assertSucceeds(setDoc(doc(await carolDb(), "incidents/ok1"), newIncident()));
});
test("11. un citoyen ne peut pas créer un incident avec de faux identifiants dans confirmerIds", async () => {
  const fake = Array.from({ length: 50 }, (_, i) => `faux${i}`);
  await assertFails(setDoc(doc(await carolDb(), "incidents/bad1"), newIncident({ confirmerIds: fake })));
});
test("12. un citoyen ne peut pas créer un incident avec des contestations déjà présentes", async () => {
  await assertFails(setDoc(doc(await carolDb(), "incidents/bad2"), newIncident({ contesterIds: ["faux1"] })));
});
test("13. contrôle : un citoyen peut créer une publication normale (aucun j'aime)", async () => {
  await assertSucceeds(setDoc(doc(await carolDb(), "publications/ok1"), newPublication()));
});
test("14. un citoyen ne peut pas créer une publication avec de faux « j'aime »", async () => {
  const fake = Array.from({ length: 50 }, (_, i) => `faux${i}`);
  await assertFails(setDoc(doc(await carolDb(), "publications/bad1"), newPublication({ likedBy: fake })));
  await assertFails(setDoc(doc(await carolDb(), "publications/bad2"), newPublication({ dislikedBy: fake })));
});
