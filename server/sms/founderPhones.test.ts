import { describe, it, expect } from "vitest";
import { parseFounderAlertPhones } from "./founderPhones";
import { buildOrangeAuth } from "./orangeAuth";

describe("FOUNDER_ALERT_PHONE : plusieurs numéros", () => {
  it("sépare par virgules et enlève les espaces", () => {
    const r = parseFounderAlertPhones(" +2250710472070 , +225 01 71 35 88 94 ");
    expect(r.valid).toEqual(["+2250710472070", "+2250171358894"]);
    expect(r.invalidCount).toBe(0);
  });
  it("accepte 00225 et ignore un numéro invalide sans bloquer les autres", () => {
    const r = parseFounderAlertPhones("002250710472070,+22507,abc,+2250171358894");
    expect(r.valid).toEqual(["+2250710472070", "+2250171358894"]);
    expect(r.invalidCount).toBe(2);
  });
  it("garde 3 numéros au maximum et supprime les doublons", () => {
    const r = parseFounderAlertPhones("+2250000000001,+2250000000001,+2250000000002,+2250000000003,+2250000000004");
    expect(r.valid).toEqual(["+2250000000001", "+2250000000002", "+2250000000003"]);
    expect(r.ignoredExtra).toBe(1);
  });
  it("vide ou absent : aucun numéro (le serveur retombe sur le numéro du profil)", () => {
    expect(parseFounderAlertPhones("").valid).toEqual([]);
    expect(parseFounderAlertPhones(undefined).valid).toEqual([]);
  });
});

describe("Orange : en-tête construit à partir du Client ID et du Secret", () => {
  it("fabrique Basic base64(id:secret)", () => {
    const h = buildOrangeAuth({ ORANGE_CLIENT_ID: "abc", ORANGE_CLIENT_SECRET: "def" });
    expect(h).toBe("Basic " + Buffer.from("abc:def").toString("base64"));
  });
  it("garde ORANGE_SMS_AUTH en secours, vide si rien", () => {
    expect(buildOrangeAuth({ ORANGE_SMS_AUTH: "Basic xyz" })).toBe("Basic xyz");
    expect(buildOrangeAuth({})).toBe("");
    expect(buildOrangeAuth({ ORANGE_CLIENT_ID: "abc" })).toBe("");
  });
  it("le Client ID/Secret ont priorité sur ORANGE_SMS_AUTH", () => {
    const h = buildOrangeAuth({ ORANGE_CLIENT_ID: "a", ORANGE_CLIENT_SECRET: "b", ORANGE_SMS_AUTH: "Basic old" });
    expect(h).not.toBe("Basic old");
  });
});
