import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

// Mock module registry for GodsEyeCenter
vi.mock('../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    setModuleStatus: vi.fn().mockResolvedValue(true)
  })
}));

// Mock Firebase firestore methods for GodsEyeCenter
vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  setDoc: vi.fn().mockResolvedValue(true),
  onSnapshot: vi.fn((ref, callback) => {
    callback({
      exists: () => true,
      forEach: () => {},
      data: () => ({
        googleLoginEnabled: true,
        appleLoginEnabled: true,
        emailLoginEnabled: true,
        phoneLoginEnabled: false,
        signupEnabled: true,
        maintenanceMode: false,
        maintenanceMessage: "Maintenance test",
        topupEnabled: true,
        sovereignSignalEnabled: true,
        globalBanner: { text: "Banner test", active: false }
      })
    });
    return () => {};
  }),
  collection: vi.fn(),
  query: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  getDocs: vi.fn().mockResolvedValue({ docs: [] }),
  limit: vi.fn()
}));

import { OnboardingScreen } from '../components/OnboardingScreen';
import { AuthRequiredModal } from '../components/AuthRequiredModal';
import { UnverifiedEmailBanner } from '../components/UnverifiedEmailBanner';
import { GodsEyeCenter } from '../components/founder/GodsEyeCenter';
import { DEFAULT_SYSTEM_CONFIG } from '../context/AuthContext';
import { 
  handleWalletTopupRequest, 
  handleWalletSpend, 
  handleContactInvite, 
  handleSosNotifyContacts
} from '../../server';
import { PublicationService } from '../services/PublicationService';

// Mock AuthContext
const mockSignInWithGoogle = vi.fn();
const mockSignInWithApple = vi.fn();
const mockSignInOrSignUpWithEmail = vi.fn();
const mockSignUpWithEmail = vi.fn();
const mockSendPasswordReset = vi.fn();
const mockResendVerificationEmail = vi.fn();
const mockRefreshEmailVerification = vi.fn();
const mockSendPhoneOtp = vi.fn();
const mockConfirmPhoneOtp = vi.fn();
const mockContinueAsGuest = vi.fn();
const mockSetAuthError = vi.fn();
const mockCloseAuthRequiredModal = vi.fn();

let mockAuthState: any = {
  showOnboarding: true,
  showAuthModal: false,
  authModalReason: 'Test modal',
  closeAuthRequiredModal: mockCloseAuthRequiredModal,
  user: { id: 'guest_user_id', name: 'Invité' },
  firebaseUser: null,
  isAuthenticated: false,
  isGuest: true,
  systemConfig: { ...DEFAULT_SYSTEM_CONFIG, phoneLoginEnabled: false, emailLoginEnabled: true },
  authError: null,
  signInWithGoogle: mockSignInWithGoogle,
  signInWithApple: mockSignInWithApple,
  signInOrSignUpWithEmail: mockSignInOrSignUpWithEmail,
  signUpWithEmail: mockSignUpWithEmail,
  sendPasswordReset: mockSendPasswordReset,
  resendVerificationEmail: mockResendVerificationEmail,
  refreshEmailVerification: mockRefreshEmailVerification,
  sendPhoneOtp: mockSendPhoneOtp,
  confirmPhoneOtp: mockConfirmPhoneOtp,
  continueAsGuest: mockContinueAsGuest,
  setAuthError: mockSetAuthError
};

vi.mock('../context/AuthContext', async () => {
  const actual = await vi.importActual<any>('../context/AuthContext');
  return {
    ...actual,
    useAuth: () => mockAuthState
  };
});

// Mock publication repository
vi.mock('../repositories/PublicationRepository', () => ({
  PublicationRepository: {
    add: vi.fn().mockResolvedValue({ success: true }),
    initFirestoreSync: vi.fn()
  }
}));

describe('Email + Password Authentication & Security Hardening', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockAuthState = {
      showOnboarding: true,
      showAuthModal: false,
      authModalReason: 'Test modal',
      closeAuthRequiredModal: mockCloseAuthRequiredModal,
      user: { id: 'guest_user_id', name: 'Invité' },
      firebaseUser: null,
      isAuthenticated: false,
      isGuest: true,
      systemConfig: { ...DEFAULT_SYSTEM_CONFIG, phoneLoginEnabled: false, emailLoginEnabled: true },
      authError: null,
      signInWithGoogle: mockSignInWithGoogle,
      signInWithApple: mockSignInWithApple,
      signInOrSignUpWithEmail: mockSignInOrSignUpWithEmail,
      signUpWithEmail: mockSignUpWithEmail,
      sendPasswordReset: mockSendPasswordReset,
      resendVerificationEmail: mockResendVerificationEmail,
      refreshEmailVerification: mockRefreshEmailVerification,
      sendPhoneOtp: mockSendPhoneOtp,
      confirmPhoneOtp: mockConfirmPhoneOtp,
      continueAsGuest: mockContinueAsGuest,
      setAuthError: mockSetAuthError
    };
  });

  describe('1. OnboardingScreen — Email/Password Single Screen Flow', () => {
    it('affiche le bouton « Se connecter avec e-mail et mot de passe » aux côtés de Google, Apple et Invité', () => {
      render(<OnboardingScreen />);
      expect(screen.getByText(/Continuer avec Google/i)).toBeTruthy();
      expect(screen.getByText(/Continuer avec Apple/i)).toBeTruthy();
      expect(screen.getByTestId('continue-with-email-btn')).toBeTruthy();
      expect(screen.getByText(/Continuer en tant qu'invité/i)).toBeTruthy();
    });

    it('affiche « E-mail (Indisponible) » et désactive le bouton lorsque emailLoginEnabled est false', () => {
      mockAuthState.systemConfig.emailLoginEnabled = false;
      render(<OnboardingScreen />);
      expect(screen.getByText(/E-mail \(Indisponible\)/i)).toBeTruthy();
      const emailBtn = screen.getByTestId('continue-with-email-btn') as HTMLButtonElement;
      expect(emailBtn.disabled).toBe(true);
    });

    it('bascule sur le formulaire e-mail/mot de passe au clic sur le bouton e-mail', () => {
      render(<OnboardingScreen />);
      fireEvent.click(screen.getByTestId('continue-with-email-btn'));

      expect(screen.getByLabelText(/Adresse e-mail/i)).toBeTruthy();
      expect(screen.getByPlaceholderText(/8 caractères minimum/i)).toBeTruthy();
      expect(screen.getByTestId('email-auth-submit-btn')).toBeTruthy();
      expect(screen.getByText(/Mot de passe oublié \?/i)).toBeTruthy();
    });

    it('bascule la visibilité du mot de passe avec l’icône œil', () => {
      render(<OnboardingScreen />);
      fireEvent.click(screen.getByTestId('continue-with-email-btn'));

      const passwordInput = screen.getByPlaceholderText(/8 caractères minimum/i) as HTMLInputElement;
      expect(passwordInput.type).toBe('password');

      const toggleBtn = screen.getByLabelText(/Afficher le mot de passe/i);
      fireEvent.click(toggleBtn);
      expect(passwordInput.type).toBe('text');

      const hideBtn = screen.getByLabelText(/Masquer le mot de passe/i);
      fireEvent.click(hideBtn);
      expect(passwordInput.type).toBe('password');
    });

    it('bloque la soumission côté client si le mot de passe fait moins de 8 caractères', async () => {
      render(<OnboardingScreen />);
      fireEvent.click(screen.getByTestId('continue-with-email-btn'));

      // Cocher le consentement légal
      const consentBox = screen.getByRole('checkbox');
      fireEvent.click(consentBox);

      const emailInput = screen.getByLabelText(/Adresse e-mail/i);
      const passwordInput = screen.getByPlaceholderText(/8 caractères minimum/i);

      fireEvent.change(emailInput, { target: { value: 'citoyen@afrisos.ci' } });
      fireEvent.change(passwordInput, { target: { value: 'short1' } });

      fireEvent.click(screen.getByTestId('email-auth-submit-btn'));

      expect(screen.getByText(/au moins 8 caractères/i)).toBeTruthy();
      expect(mockSignInOrSignUpWithEmail).not.toHaveBeenCalled();
    });

    it('gère « Mot de passe oublié ? » avec une réponse strictement neutre anti-énumération', async () => {
      mockSendPasswordReset.mockResolvedValueOnce({
        success: true,
        message: "Si ce compte existe, un e-mail vient d'être envoyé avec les instructions pour réinitialiser le mot de passe."
      });

      render(<OnboardingScreen />);
      fireEvent.click(screen.getByTestId('continue-with-email-btn'));

      const emailInput = screen.getByLabelText(/Adresse e-mail/i);
      fireEvent.change(emailInput, { target: { value: 'test@afrisos.ci' } });

      const forgotBtn = screen.getByText(/Mot de passe oublié \?/i);
      fireEvent.click(forgotBtn);

      await waitFor(() => {
        expect(mockSendPasswordReset).toHaveBeenCalledWith('test@afrisos.ci');
        expect(screen.getByText(/Si ce compte existe, un e-mail vient d'être envoyé/i)).toBeTruthy();
      });
    });
  });

  describe('2. Téléphone SMS OTP — Désactivé par défaut', () => {
    it('le bouton téléphone est masqué par défaut tant que systemConfig.phoneLoginEnabled est false', () => {
      render(<OnboardingScreen />);
      expect(screen.queryByTestId('continue-with-phone-btn')).toBeNull();
    });

    it('le bouton téléphone apparaît lorsque le fondateur active systemConfig.phoneLoginEnabled', () => {
      mockAuthState.systemConfig.phoneLoginEnabled = true;
      render(<OnboardingScreen />);
      expect(screen.getByTestId('continue-with-phone-btn')).toBeTruthy();
    });
  });

  describe('3. Bandeau discret d’e-mail non vérifié (UnverifiedEmailBanner)', () => {
    it('ne s’affiche pas si l’utilisateur est invité', () => {
      mockAuthState.isGuest = true;
      mockAuthState.firebaseUser = null;
      render(<UnverifiedEmailBanner />);
      expect(screen.queryByTestId('unverified-email-banner')).toBeNull();
    });

    it('ne s’affiche pas si l’e-mail est déjà vérifié (ex: Google/Apple)', () => {
      mockAuthState.isGuest = false;
      mockAuthState.firebaseUser = {
        uid: 'user_verified_1',
        email: 'citoyen@gmail.com',
        emailVerified: true
      };
      render(<UnverifiedEmailBanner />);
      expect(screen.queryByTestId('unverified-email-banner')).toBeNull();
    });

    it('s’affiche si l’utilisateur a un e-mail non vérifié', () => {
      mockAuthState.isGuest = false;
      mockAuthState.firebaseUser = {
        uid: 'user_unverified_1',
        email: 'nouveau@afrisos.ci',
        emailVerified: false
      };
      render(<UnverifiedEmailBanner />);
      expect(screen.getByTestId('unverified-email-banner')).toBeTruthy();
      expect(screen.getByText(/Vérifie ton e-mail pour activer toutes les fonctionnalités/i)).toBeTruthy();
    });

    it('le bouton Renvoyer enclenche un compte à rebours anti-spam de 60 secondes', async () => {
      mockAuthState.isGuest = false;
      mockAuthState.firebaseUser = {
        uid: 'user_unverified_1',
        email: 'nouveau@afrisos.ci',
        emailVerified: false
      };
      mockResendVerificationEmail.mockResolvedValueOnce({
        success: true,
        message: 'E-mail de confirmation envoyé !'
      });

      render(<UnverifiedEmailBanner />);
      const resendBtn = screen.getByTestId('resend-verification-email-btn');
      fireEvent.click(resendBtn);

      await waitFor(() => {
        expect(mockResendVerificationEmail).toHaveBeenCalled();
        expect(screen.getByText(/Renvoyer \(60s\)|Renvoyer \(59s\)/i)).toBeTruthy();
      });
    });

    it('le bouton J’ai vérifié rafraîchit le statut sans recharger la page', async () => {
      mockAuthState.isGuest = false;
      mockAuthState.firebaseUser = {
        uid: 'user_unverified_1',
        email: 'nouveau@afrisos.ci',
        emailVerified: false
      };
      mockRefreshEmailVerification.mockResolvedValueOnce(true);

      render(<UnverifiedEmailBanner />);
      const refreshBtn = screen.getByTestId('refresh-verification-email-btn');
      fireEvent.click(refreshBtn);

      await waitFor(() => {
        expect(mockRefreshEmailVerification).toHaveBeenCalled();
      });
    });
  });

  describe('4. Sécurité Serveur (server.ts) — Actions sensibles bloquées si e-mail non vérifié', () => {
    it('POST /api/wallet/topup-request rejette avec 403 EMAIL_NOT_VERIFIED si l’e-mail n’est pas vérifié', async () => {
      const mockReq: any = {
        _testAuthUser: {
          uid: 'citizen_unverified_uid',
          email: 'unverified@afrisos.ci',
          email_verified: false,
          supremeFounder: false
        },
        body: {
          amount: 5000,
          method: 'WAVE',
          senderPhone: '+2250701020304',
          operatorReference: 'TX_UNVERIFIED_1'
        }
      };

      let responseStatus = 0;
      let responseBody: any = null;
      const mockRes: any = {
        status: (code: number) => {
          responseStatus = code;
          return {
            json: (data: any) => {
              responseBody = data;
            }
          };
        }
      };

      await handleWalletTopupRequest(mockReq, mockRes);
      expect(responseStatus).toBe(403);
      expect(responseBody?.error).toBe('EMAIL_NOT_VERIFIED');
      expect(responseBody?.message).toContain('confirmer votre adresse e-mail');
    });

    it('POST /api/wallet/spend rejette avec 403 EMAIL_NOT_VERIFIED si l’e-mail n’est pas vérifié', async () => {
      const mockReq: any = {
        _testAuthUser: {
          uid: 'citizen_unverified_uid',
          email: 'unverified@afrisos.ci',
          email_verified: false,
          supremeFounder: false
        },
        _skipModuleCheck: true,
        body: {
          type: 'WATCHER_NUMBER_PURCHASE',
          idempotencyKey: 'idem_spend_1'
        }
      };

      let responseStatus = 0;
      let responseBody: any = null;
      const mockRes: any = {
        status: (code: number) => {
          responseStatus = code;
          return {
            json: (data: any) => {
              responseBody = data;
            }
          };
        }
      };

      await handleWalletSpend(mockReq, mockRes);
      expect(responseStatus).toBe(403);
      expect(responseBody?.error).toBe('EMAIL_NOT_VERIFIED');
    });

    it('POST /api/contacts/invite rejette avec 403 EMAIL_NOT_VERIFIED si l’e-mail n’est pas vérifié', async () => {
      const mockReq: any = {
        _testAuthUser: {
          uid: 'user_unverified',
          email: 'unverified@test.ci',
          email_verified: false,
          supremeFounder: false
        },
        headers: { authorization: 'Bearer mock_token' },
        body: {
          phone: '+2250700112233',
          name: 'Contact Test',
          relation: 'Frère'
        }
      };

      let responseStatus = 0;
      let responseBody: any = null;
      const mockRes: any = {
        status: (code: number) => {
          responseStatus = code;
          return {
            json: (data: any) => {
              responseBody = data;
            }
          };
        }
      };

      await handleContactInvite(mockReq, mockRes);
      expect(responseStatus).toBe(403);
      expect(responseBody?.error).toBe('EMAIL_NOT_VERIFIED');
    });

    it('SOS (handleSosNotifyContacts) n’est JAMAIS bloqué même si l’e-mail n’est pas vérifié', async () => {
      const mockReq: any = {
        _testAuthUser: {
          uid: 'sos_unverified_citizen',
          email: 'unverified@afrisos.ci',
          email_verified: false,
          supremeFounder: false
        },
        headers: { authorization: 'Bearer mock_token' },
        body: {} // sosId manquant
      };

      let responseStatus = 0;
      let responseBody: any = null;
      const mockRes: any = {
        status: (code: number) => {
          responseStatus = code;
          return {
            json: (data: any) => {
              responseBody = data;
            }
          };
        }
      };

      await handleSosNotifyContacts(mockReq, mockRes);
      // Doit retourner 400 sosId manquant et NON 403 EMAIL_NOT_VERIFIED
      expect(responseStatus).toBe(400);
      expect(responseBody?.error).toBe('sosId manquant.');
    });

    it('Publication citoyenne bloquée côté client/service si l’e-mail n’est pas vérifié', async () => {
      const { auth } = await import('../config/firebase');
      (auth as any).currentUser = {
        uid: 'author_unverified',
        email: 'unverified@citizen.ci',
        emailVerified: false
      };

      const result = await PublicationService.createPublication({
        authorId: 'author_unverified',
        authorName: 'Citoyen Non Vérifié',
        caption: 'Signalement test citoyen',
        mediaType: 'TEXT',
        location: { lat: 5.35, lng: -4.01, addressName: 'Cocody' }
      });

      expect(result.success).false;
      expect(result.error).toContain('confirmer votre adresse e-mail');
    });
  });

  describe('5. GodsEyeCenter — Interrupteurs de Connexion & Garde-fou', () => {
    it('rend les interrupteurs Connexion Google, Apple, E-mail et Téléphone dans GodsEyeCenter', () => {
      render(<GodsEyeCenter />);
      expect(screen.getByText(/Connexion Google/i)).toBeTruthy();
      expect(screen.getByText(/Connexion Apple/i)).toBeTruthy();
      expect(screen.getByText(/Connexion E-mail/i)).toBeTruthy();
      expect(screen.getByText(/Connexion Téléphone/i)).toBeTruthy();
    });
  });

  describe('6. AuthRequiredModal — Email/Password Modal Support', () => {
    it('affiche le bouton « Se connecter avec e-mail et mot de passe » et bascule sur le formulaire', () => {
      mockAuthState.showAuthModal = true;
      render(<AuthRequiredModal />);
      expect(screen.getByTestId('modal-email-login-btn')).toBeTruthy();

      fireEvent.click(screen.getByTestId('modal-email-login-btn'));
      expect(screen.getByLabelText(/Adresse e-mail/i)).toBeTruthy();
      expect(screen.getByPlaceholderText(/8 caractères minimum/i)).toBeTruthy();
    });
  });
});

