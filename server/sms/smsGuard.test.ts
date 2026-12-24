import { describe, it, expect } from "vitest";
import { guardedSmsSend, smsBlockedReason, readSmsMode } from "./smsGuard";

function fakeDb() {
  const store: Record<string, any> = {};
  const mk = (path: string): any => ({
    doc: (k: string) => mk(path + "/" + k),
    get: async () => ({ exists: path in store, data: () => store[path] }),
    set: async (v: any, o?: any) => { store[path] = o?.merge ? { ...(store[path] || {}), ...v } : v; },
  });
  const db: any = { collection: (k: string) => mk(k), store };
  db.runTransaction = async (fn: any) => {
    const writes: Array<() => Promise<void>> = [];
    const r = await fn({ get: (x: any) => x.get(), set: (x: any, v: any, o?: any) => writes.push(() => x.set(v, o)) });
    for (const w of writes) await w();
    return r;
  };
  return db;
}
const NOW = new Date("2026-11-26T12:00:00Z");
const ok = async () => ({ id: "m1", status: "envoyé" });
const noCredit = async () => ({ id: "", status: "échec", reason: "NO_CREDIT" as const });
const fail = async () => ({ id: "", status: "échec", reason: "OTHER" as const });
const base = (db: any, env: Record<string, string>) => ({ db, env, now: () => NOW });

describe("garde SMS", () => {
  it("sans SMS_LIVE : simulé, jamais « envoyé », le fournisseur n'est pas appelé", async () => {
    let called = 0;
    const r = await guardedSmsSend(base(fakeDb(), {}), { kind: "SOS", to: "+2250102030405", send: async () => { called++; return ok(); } });
    expect(r.sent).toBe(false); expect(r.status).toBe("simulé"); expect(r.reason).toBe("NOT_LIVE"); expect(called).toBe(0);
  });
  it("SMS_LIVE=true : envoi réel", async () => {
    const r = await guardedSmsSend(base(fakeDb(), { SMS_LIVE: "true" }), { kind: "OTP", to: "+2250102030405", send: ok });
    expect(r.sent).toBe(true); expect(r.status).toBe("envoyé");
  });
  it("mode test : seul le numéro de test reçoit, les autres sont ignorés", async () => {
    const env = { SMS_LIVE: "true", SMS_TEST_ONLY_PHONE: "+225 01 02 03 04 05" };
    const a = await guardedSmsSend(base(fakeDb(), env), { kind: "SOS", to: "+2250102030405", send: ok });
    const b = await guardedSmsSend(base(fakeDb(), env), { kind: "SOS", to: "+2250999999999", send: ok });
    expect(a.sent).toBe(true); expect(b.status).toBe("ignoré"); expect(b.reason).toBe("TEST_ONLY");
  });
  it("alerte d'intrusion fondateur : exemptée du mode test", async () => {
    const env = { SMS_LIVE: "true", SMS_TEST_ONLY_PHONE: "+2250102030405" };
    const r = await guardedSmsSend(base(fakeDb(), env), { kind: "FOUNDER_ALERT", to: "+2250777777777", send: ok });
    expect(r.sent).toBe(true);
  });
  it("alerte d'intrusion : simulée aussi tant que SMS_LIVE n'est pas activé", async () => {
    const r = await guardedSmsSend(base(fakeDb(), {}), { kind: "FOUNDER_ALERT", to: "+2250777777777", send: ok });
    expect(r.status).toBe("simulé");
  });
  it("plafond journalier : le SMS suivant est refusé sans appeler le fournisseur", async () => {
    const db = fakeDb(); const env = { SMS_LIVE: "true", SMS_DAILY_GLOBAL_MAX: "2" };
    let called = 0; const send = async () => { called++; return ok(); };
    await guardedSmsSend(base(db, env), { kind: "OTP", to: "+2250102030405", send });
    await guardedSmsSend(base(db, env), { kind: "OTP", to: "+2250102030406", send });
    const r = await guardedSmsSend(base(db, env), { kind: "OTP", to: "+2250102030407", send });
    expect(r.status).toBe("plafond"); expect(r.reason).toBe("DAILY_CAP"); expect(called).toBe(2);
    expect(await smsBlockedReason(base(db, env), "SOS")).toBe("DAILY_CAP");
  });
  it("l'alerte d'intrusion n'est pas bloquée par le plafond", async () => {
    const db = fakeDb(); const env = { SMS_LIVE: "true", SMS_DAILY_GLOBAL_MAX: "0" };
    const r = await guardedSmsSend(base(db, env), { kind: "FOUNDER_ALERT", to: "+2250777777777", send: ok });
    expect(r.sent).toBe(true);
  });
  it("un échec rend le créneau du plafond", async () => {
    const db = fakeDb(); const env = { SMS_LIVE: "true", SMS_DAILY_GLOBAL_MAX: "1" };
    await guardedSmsSend(base(db, env), { kind: "OTP", to: "+2250102030405", send: fail });
    const r = await guardedSmsSend(base(db, env), { kind: "OTP", to: "+2250102030405", send: ok });
    expect(r.sent).toBe(true);
  });
  it("solde insuffisant : message honnête puis pause, sans rappeler le fournisseur", async () => {
    const db = fakeDb(); const env = { SMS_LIVE: "true" };
    const a = await guardedSmsSend(base(db, env), { kind: "SOS", to: "+2250102030405", send: noCredit });
    expect(a.status).toBe("échec"); expect(a.reason).toBe("NO_CREDIT");
    let called = 0;
    const b = await guardedSmsSend(base(db, env), { kind: "SOS", to: "+2250102030406", send: async () => { called++; return ok(); } });
    expect(b.status).toBe("pause"); expect(called).toBe(0);
    expect(await smsBlockedReason(base(db, env), "SOS")).toBe("NO_CREDIT");
    // une heure plus tard, on réessaie
    const later = { db, env, now: () => new Date(NOW.getTime() + 61 * 60 * 1000) };
    const c = await guardedSmsSend(later, { kind: "SOS", to: "+2250102030406", send: ok });
    expect(c.sent).toBe(true);
  });
  it("jamais de numéro complet ni de texte dans les journaux", async () => {
    const logs: string[] = []; const orig = console.log; console.log = (...a: any[]) => { logs.push(a.join(" ")); };
    try { await guardedSmsSend(base(fakeDb(), {}), { kind: "SOS", to: "+2250102030405", send: ok }); } finally { console.log = orig; }
    expect(logs.join("\n").includes("2250102030405")).toBe(false);
  });
  it("lecture du mode", () => {
    expect(readSmsMode({}).live).toBe(false);
    expect(readSmsMode({ SMS_LIVE: "TRUE" }).live).toBe(true);
    expect(readSmsMode({}).dailyMax).toBe(200);
  });
  it("mode test : plusieurs numéros de test séparés par des virgules", async () => {
    const env = { SMS_LIVE: "true", SMS_TEST_ONLY_PHONE: "+225 01 02 03 04 05, 0708090102" };
    const a = await guardedSmsSend(base(fakeDb(), env), { kind: "SOS", to: "+2250102030405", send: ok });
    const b = await guardedSmsSend(base(fakeDb(), env), { kind: "SOS", to: "+225 0708090102", send: ok });
    const c = await guardedSmsSend(base(fakeDb(), env), { kind: "SOS", to: "+2250999999999", send: ok });
    expect(a.sent).toBe(true); expect(b.sent).toBe(true); expect(c.status).toBe("ignoré");
  });
  it("erreurs précises du fournisseur : numéro refusé, trop de demandes, code gardé", async () => {
    const bad = async () => ({ id: "", status: "échec", reason: "BAD_NUMBER" as const, code: "SVC0004" });
    const rate = async () => ({ id: "", status: "échec", reason: "RATE" as const });
    const a = await guardedSmsSend(base(fakeDb(), { SMS_LIVE: "true" }), { kind: "OTP", to: "+2250102030405", send: bad });
    const b = await guardedSmsSend(base(fakeDb(), { SMS_LIVE: "true" }), { kind: "OTP", to: "+2250102030405", send: rate });
    expect(a.reason).toBe("BAD_NUMBER"); expect(a.providerCode).toBe("SVC0004");
    expect(b.reason).toBe("RATE");
  });
});
