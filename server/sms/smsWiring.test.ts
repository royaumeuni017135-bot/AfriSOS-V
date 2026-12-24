import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const server =
  readFileSync(new URL("../../server.ts", import.meta.url), "utf8") +
  readFileSync(new URL("../phone/phoneRoutes.ts", import.meta.url), "utf8");

describe("SMS : aucun envoi ne contourne le garde", () => {
  it("les fournisseurs ne sont appelés que par sendSmsGuarded", () => {
    const direct = server.split("\n").filter((l) => /\b(smsProvider|provider|testProvider|inviteProvider)\.send\(/.test(l));
    expect(direct.length).toBe(1);
    expect(direct[0].includes("const r = await provider.send(to, text, meta)")).toBe(true);
  });
  it("les 8 envois utilisent le garde avec le bon type", () => {
    for (const kind of ['"OTP"', '"SOS"', '"INVITE"', '"FOUNDER_ALERT"', '"TEST"']) {
      expect(server.includes(`sendSmsGuarded(${kind}`)).toBe(true);
    }
    expect((server.match(/sendSmsGuarded\(/g) || []).length >= 7).toBe(true);
  });
  it("le faux fournisseur ne prétend jamais avoir envoyé", () => {
    const i = server.indexOf("class EmptySmsProvider");
    const block = server.slice(i, i + 600);
    expect(block.includes("status: 'simulé'")).toBe(true);
    expect(block.includes("status: 'envoyé'")).toBe(false);
  });
  it("connexion par téléphone : garde vérifié avant l'envoi, limites par numéro, IP et appareil", () => {
    const i = server.indexOf('app.post("/api/auth/phone/request"');
    const block = server.slice(i, i + 4200);
    expect(block.includes("smsBlockedReason")).toBe(true);
    for (const scope of ["phone_login_req_phone_day", "phone_login_req_ip_day", "phone_login_req_device", "phone_login_req_device_day"]) {
      expect(block.includes(scope)).toBe(true);
    }
    expect(block.includes("+225")).toBe(true);
    expect(block.indexOf("smsBlockedReason") < block.indexOf("sendOtpBySms")).toBe(true);
    expect(block.indexOf("phone_login_req_device_day") < block.indexOf("sendOtpBySms")).toBe(true);
    // ni le hachage ni la durée du code ne changent
    expect(block.includes("hashOtp(otp)")).toBe(true);
    expect(block.includes("now + 5 * 60 * 1000")).toBe(true);
  });
  it("SOS : message honnête et notification dans l'application même sans SMS", () => {
    expect(server.includes("smsBlockedReason({ db: adminDb }, \"SOS\")")).toBe(true);
    expect(server.includes("notifiés dans l'application")).toBe(true);
  });
});
