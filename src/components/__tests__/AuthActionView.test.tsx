import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { AuthActionView, sanitizeContinueUrl, translateAuthActionError } from '../AuthActionView';
import * as firebaseAuth from 'firebase/auth';

// Mock firebase/auth methods
vi.mock('firebase/auth', async () => {
  const actual = await vi.importActual<typeof import('firebase/auth')>('firebase/auth');
  return {
    ...actual,
    applyActionCode: vi.fn(),
    verifyPasswordResetCode: vi.fn(),
    confirmPasswordReset: vi.fn(),
    checkActionCode: vi.fn()
  };
});

describe('AuthActionView & URL Sanitization', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    window.history.replaceState({}, '', '/');
  });

  // Test 1: Validation & Assainissement de continueUrl (Anti-Redirection Ouverte)
  describe('sanitizeContinueUrl', () => {
    it('1a. Accepte les URLs sous afrisos.online', () => {
      expect(sanitizeContinueUrl('https://afrisos.online/profile')).toBe('https://afrisos.online/profile');
      expect(sanitizeContinueUrl('https://www.afrisos.online/?tab=home')).toBe('https://www.afrisos.online/?tab=home');
      expect(sanitizeContinueUrl('/settings')).toBe('/settings');
    });

    it('1b. Refuse et remplace les URLs externes non autorisées par /', () => {
      expect(sanitizeContinueUrl('https://malicious-site.com/phishing')).toBe('/');
      expect(sanitizeContinueUrl('https://google.com')).toBe('/');
      expect(sanitizeContinueUrl('//evil.com')).toBe('/');
      expect(sanitizeContinueUrl('javascript:alert(1)')).toBe('/');
      expect(sanitizeContinueUrl(null)).toBe('/');
      expect(sanitizeContinueUrl('')).toBe('/');
    });
  });

  // Test 2: verifyEmail Mode (Succès)
  it('2. Traite mode=verifyEmail avec succès', async () => {
    vi.mocked(firebaseAuth.applyActionCode).mockResolvedValue(undefined);

    window.history.replaceState({}, '', '/auth/action?mode=verifyEmail&oobCode=code_email_123&continueUrl=https://afrisos.online/profile');

    render(<AuthActionView />);

    await waitFor(() => {
      expect(screen.getByText(/Adresse e-mail confirmée !/i)).toBeDefined();
    });

    expect(firebaseAuth.applyActionCode).toHaveBeenCalledWith(expect.anything(), 'code_email_123');
  });

  // Test 3: Lien expiré (auth/expired-action-code)
  it('3. Affiche un message explicite en français pour un lien expiré', async () => {
    vi.mocked(firebaseAuth.applyActionCode).mockRejectedValue({ code: 'auth/expired-action-code' });

    window.history.replaceState({}, '', '/auth/action?mode=verifyEmail&oobCode=expired_code');

    render(<AuthActionView />);

    await waitFor(() => {
      expect(screen.getByText(/Lien non valide ou expiré/i)).toBeDefined();
      expect(screen.getByText(/Ce lien de confirmation a expiré/i)).toBeDefined();
    });
  });

  // Test 4: Lien invalide / déjà utilisé (auth/invalid-action-code)
  it('4. Affiche un message explicite pour un lien déjà utilisé ou invalide', async () => {
    vi.mocked(firebaseAuth.applyActionCode).mockRejectedValue({ code: 'auth/invalid-action-code' });

    window.history.replaceState({}, '', '/auth/action?mode=verifyEmail&oobCode=used_code');

    render(<AuthActionView />);

    await waitFor(() => {
      expect(screen.getByText(/Ce lien a déjà été utilisé ou n'est plus valide/i)).toBeDefined();
    });
  });

  // Test 5: resetPassword Mode (Formulaire puis confirmation)
  it('5. Affiche le formulaire de réinitialisation puis confirme le nouveau mot de passe', async () => {
    vi.mocked(firebaseAuth.verifyPasswordResetCode).mockResolvedValue('user@afrisos.online');
    vi.mocked(firebaseAuth.confirmPasswordReset).mockResolvedValue(undefined);

    window.history.replaceState({}, '', '/auth/action?mode=resetPassword&oobCode=code_reset_456');

    render(<AuthActionView />);

    // Attendre le formulaire
    await waitFor(() => {
      expect(screen.getAllByText(/Nouveau mot de passe/i)[0]).toBeDefined();
    });

    const passwordInput = screen.getByPlaceholderText(/Minimum 8 caractères/i);
    fireEvent.change(passwordInput, { target: { value: 'NouveauMotDePasse123' } });

    const submitBtn = screen.getByRole('button', { name: /Enregistrer le mot de passe/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/Mot de passe réinitialisé !/i)).toBeDefined();
    });

    expect(firebaseAuth.confirmPasswordReset).toHaveBeenCalledWith(
      expect.anything(),
      'code_reset_456',
      'NouveauMotDePasse123'
    );
  });

  // Test 6: oobCode est immédiatement purgé de l'adresse URL bar (replaceState)
  it('6. Purge immédiatement le oobCode de l\'adresse URL pour des raisons de sécurité', async () => {
    vi.mocked(firebaseAuth.applyActionCode).mockResolvedValue(undefined);

    window.history.replaceState({}, '', '/auth/action?mode=verifyEmail&oobCode=secret_code_789');

    render(<AuthActionView />);

    await waitFor(() => {
      expect(window.location.search).toBe('');
    });
  });
});
