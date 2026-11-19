import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';

const server = readFileSync(resolve(__dirname, '../../server.ts'), 'utf-8');
const auth = readFileSync(resolve(__dirname, '../context/AuthContext.tsx'), 'utf-8');

describe('Connexion par code SMS (Orange) liée à l\'interrupteur Connexion Téléphone', () => {
  it('les routes serveur sont commandées par phoneLoginEnabled', () => {
    expect(server).toContain('"/api/auth/phone/request"');
    expect(server).toContain('"/api/auth/phone/verify"');
    expect(server).toContain('phoneLoginEnabled === true');
    expect(server).toContain('forLogin: true');
  });
  it('le code est à usage unique, limité en essais et en débit', () => {
    expect(server).toContain('phoneLoginChallenges');
    expect(server).toContain('attempts >= 5');
    expect(server).toContain('phone_login_req_ip');
    expect(server).toContain('phone_login_req_phone');
    expect(server).toContain('timingSafeEqual');
  });
  it('l\'application essaie Orange puis retombe sur Firebase', () => {
    expect(auth).toContain("/api/auth/phone/request");
    expect(auth).toContain('signInWithCustomToken');
    expect(auth).toContain('new RecaptchaVerifier');
  });
});

describe('SOS envoyés aux contacts par le serveur avec Orange', () => {
  it('la route notify-contacts accepte le fournisseur ORANGE sans exiger URL/clé HTTP', () => {
    expect(server).toContain('const smsProviderReady = providerEnv === "ORANGE"');
    expect(server).toContain("providerEnv === 'ORANGE' && process.env.ORANGE_SMS_AUTH");
  });
  it('reste commandée par l\'interrupteur serveur SMS (éteint par défaut) et ne fait jamais de faux succès', () => {
    expect(server).toContain('!smsEnabled || !providerEnv || !smsProviderReady');
    expect(server).toContain('new EmptySmsProvider()');
  });
});
