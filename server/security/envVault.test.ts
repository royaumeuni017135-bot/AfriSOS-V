import { describe, it, expect } from "vitest";
import { displayValue, KNOWN_VARS } from "./envVault";

describe("coffre des variables — jamais de clé secrète en entier", () => {
  it("masque une clé secrète longue (début 3 caractères + longueur)", () => {
    const secret = "AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0";
    const r = displayValue(secret, false);
    expect(r.value).toBeUndefined();
    expect(r.masked).not.toContain(secret);
    expect(r.masked).toContain("AIz");
    expect(r.masked).toContain(String(secret.length));
  });
  it("n'affiche aucun caractère d'une valeur courte secrète", () => {
    const r = displayValue("abc123", false);
    expect(r.value).toBeUndefined();
    expect(r.masked).toBe("(6 caractères)");
  });
  it("Client ID / Secret Orange : aucun caractère affiché, seulement « définie » et la longueur", () => {
    const r = displayValue("abcdefghijklmnopqrstuvwxyz123456", false, true);
    expect(r.value).toBeUndefined();
    expect(r.masked).toBe("définie (32 caractères)");
    const names = KNOWN_VARS.filter((k) => /^ORANGE_(CLIENT_ID|CLIENT_SECRET|SMS_AUTH)$/.test(k.name));
    expect(names.length).toBe(3);
    expect(names.every((k) => k.hidden === true)).toBe(true);
  });
  it("affiche en clair seulement ce qui est déclaré peu sensible", () => {
    expect(displayValue("ORANGE", true).value).toBe("ORANGE");
  });
  it("aucune variable secrète connue n'est déclarée « en clair »", () => {
    const secretLike = /(KEY|SECRET|TOKEN|AUTH|PEPPER|SERVICE_ACCOUNT|PRIVATE|PHONE)/;
    const bad = KNOWN_VARS.filter((k) => k.clear && secretLike.test(k.name) && k.name !== "VAPID_PUBLIC_KEY");
    expect(bad.map((b) => b.name)).toEqual([]);
  });
});
