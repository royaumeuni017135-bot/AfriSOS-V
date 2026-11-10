import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const src = readFileSync(resolve(process.cwd(), 'src/components/OnboardingScreen.tsx'), 'utf8');

describe('Case des politiques : uniquement à l’inscription', () => {
  it('n’est plus mémorisée en localStorage', () => {
    expect(src).not.toContain('afrisos_legal_accepted_v1');
  });
  it('s’affiche seulement pour l’inscription par e-mail', () => {
    expect(src).toContain("authView === 'email' && emailMode === 'signup'");
    expect(src).toContain('{showConsentCheckbox ? (');
  });
  it('la connexion, Google, Apple, SMS et invité ne l’exigent pas', () => {
    for (const fn of ['handleGoogleSignIn', 'handleAppleSignIn', 'handleGuest', 'handleSendPhoneOtp']) {
      const i = src.indexOf('const ' + fn);
      expect(src.slice(i, i + 200)).not.toContain('checkConsent');
    }
  });
});
