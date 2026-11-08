import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

vi.mock('firebase/auth', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    applyActionCode: vi.fn().mockResolvedValue(undefined)
  };
});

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
import { AuthActionView } from '../components/AuthActionView';
import { GodsEyeCenter } from '../components/founder/GodsEyeCenter';
import { DEFAULT_SYSTEM_CONFIG } from '../context/AuthContext';
import { 
  handleWalletTopupRequest, 
  handleWalletSpend, 
  handleContactInvite, 
  handleContactsSync,
  handleContactDelete,
  handleSosNotifyContacts,
  handleSupportMessage,
  isServerCallerEmailUnverified
} from '../../server';
import { PublicationService } from '../services/PublicationService';
import {
  isUserEmailUnverified,
  assertEmailVerifiedForAction,
  cloneFirebaseUserReference,
  UNVERIFIED_EMAIL_ACTION_MESSAGE,
  UNVERIFIED_EMAIL_BANNER_MESSAGE
} from '../utils/emailVerificationGuard';
import { SUPER_FOUNDER_EMAIL } from '../config/founder';
import { addIncident, voteIncident } from '../utils/storage';
import { MediaUploadService } from '../services/MediaUploadService';
import { EmergencyContactRepository } from '../repositories/EmergencyContactRepository';
import { FamilyRepository } from '../repositories/FamilyRepository';
import { UserFeedbackRepository } from '../repositories/UserFeedbackRepository';
import { SubscriptionService } from '../services/SubscriptionService';
import { ServiceRequestService } from '../services/ServiceRequestService';
import { purchaseAvatarOnServer, createTopupRequestInFirestore } from '../services/walletService';
import { purchasePack } from '../services/securityPackService';
import { createBusinessAccountFirestore } from '../services/proBusinessService';
import { VerificationService } from '../services/verificationService';
import { UserRepository } from '../repositories/UserRepository';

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
    toggleLike: vi.fn().mockResolvedValue({ success: true, likesCount: 1, likedBy: ['u_unverified_actions'], isLiked: true, dislikesCount: 0, dislikedBy: [] }),
    toggleDislike: vi.fn().mockResolvedValue({ success: true, likesCount: 0, likedBy: [], isLiked: false, dislikesCount: 1, dislikedBy: ['u_unverified_actions'] }),
    addComment: vi.fn().mockResolvedValue({ id: 'c1' }),
    delete: vi.fn().mockResolvedValue([]),
    getById: vi.fn().mockReturnValue({ id: 'pub_1', authorId: 'author_verified' }),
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

    it('s’affiche si l’utilisateur a un e-mail non vérifié avec le texte exact et les boutons « Renvoyer l\'e-mail » et « J\'ai vérifié »', () => {
      mockAuthState.isGuest = false;
      mockAuthState.firebaseUser = {
        uid: 'user_unverified_1',
        email: 'nouveau@afrisos.ci',
        emailVerified: false
      };
      render(<UnverifiedEmailBanner />);
      expect(screen.getByTestId('unverified-email-banner')).toBeTruthy();
      expect(screen.getByText(UNVERIFIED_EMAIL_BANNER_MESSAGE)).toBeTruthy();
      expect(screen.getByText(/Renvoyer l'e-mail/i)).toBeTruthy();
      expect(screen.getByText(/J'ai vérifié/i)).toBeTruthy();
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
        expect(screen.getByText(/Renvoyer l'e-mail \(60s\)|Renvoyer l'e-mail \(59s\)/i)).toBeTruthy();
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

      expect(result.success).toBe(false);
      expect(result.error).toBe(UNVERIFIED_EMAIL_ACTION_MESSAGE);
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

  describe('7. Contrôle Central E-mail Non Vérifié, Exemptions & Déblocage Immédiat', () => {
    it('isUserEmailUnverified et isServerCallerEmailUnverified distinguent non-vérifié, vérifié, Google/Apple, invité/téléphone et Fondateur', async () => {
      const { auth } = await import('../config/firebase');

      // 1. E-mail non vérifié -> bloqué
      (auth as any).currentUser = {
        uid: 'u_unverified',
        email: 'citoyen@afrisos.ci',
        emailVerified: false
      };
      expect(isUserEmailUnverified()).toBe(true);
      expect(assertEmailVerifiedForAction()).toBe(false);
      expect(isServerCallerEmailUnverified({ uid: 'u_unverified', email: 'citoyen@afrisos.ci', email_verified: false })).toBe(true);

      // 2. E-mail vérifié -> autorisé
      (auth as any).currentUser = {
        uid: 'u_verified',
        email: 'citoyen@afrisos.ci',
        emailVerified: true
      };
      expect(isUserEmailUnverified()).toBe(false);
      expect(assertEmailVerifiedForAction()).toBe(true);
      expect(isServerCallerEmailUnverified({ uid: 'u_verified', email: 'citoyen@afrisos.ci', email_verified: true })).toBe(false);

      // 3. Compte Google / Apple (emailVerified: true) -> autorisé
      (auth as any).currentUser = {
        uid: 'u_google',
        email: 'user@gmail.com',
        emailVerified: true,
        providerData: [{ providerId: 'google.com', email: 'user@gmail.com' }]
      };
      expect(isUserEmailUnverified()).toBe(false);
      expect(assertEmailVerifiedForAction()).toBe(true);

      // 4. Invité / anonyme / téléphone sans e-mail -> jamais bloqué par le contrôle e-mail
      (auth as any).currentUser = {
        uid: 'u_phone',
        phoneNumber: '+2250700000000',
        email: null,
        emailVerified: false
      };
      expect(isUserEmailUnverified()).toBe(false);
      expect(assertEmailVerifiedForAction()).toBe(true);
      expect(isServerCallerEmailUnverified({ uid: 'u_phone', email: '', email_verified: false })).toBe(false);

      // Invité non connecté
      (auth as any).currentUser = null;
      expect(isUserEmailUnverified({ id: 'guest_user_id', isAnonymous: true })).toBe(false);

      // 5. Fondateur (supremeFounder) -> jamais bloqué même si emailVerified est false
      (auth as any).currentUser = {
        uid: 'u_founder',
        email: SUPER_FOUNDER_EMAIL,
        emailVerified: false
      };
      expect(isUserEmailUnverified()).toBe(false);
      expect(assertEmailVerifiedForAction()).toBe(true);
      expect(
        isServerCallerEmailUnverified({
          uid: 'u_founder',
          email: SUPER_FOUNDER_EMAIL,
          email_verified: false,
          supremeFounder: true
        })
      ).toBe(false);
    });

    it('bloque toutes les écritures communautaires et commerciales côté client pour un e-mail non vérifié, puis les autorise dès que emailVerified passe à true', async () => {
      const { auth } = await import('../config/firebase');
      (auth as any).currentUser = {
        uid: 'u_unverified_actions',
        email: 'nonverifie@afrisos.ci',
        emailVerified: false
      };

      expect((await PublicationService.toggleLike('pub_1', 'u_unverified_actions')).success).toBe(false);
      expect((await PublicationService.toggleDislike('pub_1', 'u_unverified_actions')).success).toBe(false);
      const commentRes = await PublicationService.addComment('pub_1', { id: 'u_unverified_actions', name: 'Test' }, 'Bonjour');
      expect(commentRes.success).toBe(false);
      expect(commentRes.error).toBe(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      const repRes = await PublicationService.reportPublication('pub_1', 'u_unverified_actions', 'Spam');
      expect(repRes.success).toBe(false);
      expect(repRes.error).toBe(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      const delRes = await PublicationService.deletePublication('pub_1', 'u_unverified_actions');
      expect(delRes.success).toBe(false);
      expect(delRes.error).toBe(UNVERIFIED_EMAIL_ACTION_MESSAGE);

      expect(() =>
        addIncident({
          authorId: 'u_unverified_actions',
          type: 'accident',
          title: 'Accident test',
          description: 'Collision test',
          severity: 'modere',
          status: 'en_cours',
          photos: [],
          location: { lat: 5.35, lng: -4.01, addressName: 'Cocody', city: 'Abidjan', district: 'Cocody' }
        })
      ).toThrow(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      expect(await voteIncident('inc_1', 'confirm', 'u_unverified_actions')).toEqual({ incidents: [], pointsEarned: 0 });

      const fakeFile = new File(['test'], 'photo.jpg', { type: 'image/jpeg' });
      const uploadRes = await MediaUploadService.uploadFile(fakeFile);
      expect(uploadRes.success).toBe(false);
      expect(uploadRes.error).toBe(UNVERIFIED_EMAIL_ACTION_MESSAGE);

      expect(EmergencyContactRepository.add({ name: 'Frère', phone: '+2250701020304', relation: 'Famille' })).toEqual([]);
      expect(EmergencyContactRepository.remove('c_1')).toEqual([]);
      const invContact = await EmergencyContactRepository.inviteContact({ id: 'c_1', name: 'Frère', phone: '+2250701020304', relation: 'Famille' });
      expect(invContact).toEqual({ ok: false, error: UNVERIFIED_EMAIL_ACTION_MESSAGE });

      await expect(FamilyRepository.createCircle('u_unverified_actions', 'Famille Test')).rejects.toThrow(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      await expect(UserFeedbackRepository.createSuggestion({ category: 'Idée', content: 'Ma suggestion' })).rejects.toThrow(UNVERIFIED_EMAIL_ACTION_MESSAGE);
      const subRes = await SubscriptionService.createSubscriptionRequest({
        userId: 'u_unverified_actions',
        planId: 'PRO',
        billingPeriod: 'monthly',
        paymentMethod: 'wave',
        payerPhone: '+22507000000',
        transactionRef: 'REF123',
        transferTimestamp: new Date().toISOString(),
        proofMediaUrl: 'https://afrisos.online/proof.jpg'
      });
      expect(subRes.success).toBe(false);
      expect(subRes.error).toBe(UNVERIFIED_EMAIL_ACTION_MESSAGE);

      const srvRes = await ServiceRequestService.createRequest({
        serviceId: 'srv_1',
        category: 'Remorquage',
        urgency: 'HIGH',
        location: { lat: 5.35, lng: -4.01, locationAvailable: true }
      });
      expect(srvRes.success).toBe(false);
      expect(srvRes.error).toBe(UNVERIFIED_EMAIL_ACTION_MESSAGE);

      const avRes = await purchaseAvatarOnServer('av_1');
      expect(avRes.success).toBe(false);
      expect(avRes.error).toBe(UNVERIFIED_EMAIL_ACTION_MESSAGE);

      const topupRes = await createTopupRequestInFirestore('u_unverified_actions', 1000, 'WAVE', '+2250700', 'REF1', 'Nom', 'Compte', '2026-01-01', 'https://afrisos.online/p.jpg');
      expect(topupRes.success).toBe(false);
      expect(topupRes.error).toBe(UNVERIFIED_EMAIL_ACTION_MESSAGE);

      const packRes = await purchasePack('pack_1', 1000);
      expect(packRes.success).toBe(false);
      expect(packRes.error).toBe(UNVERIFIED_EMAIL_ACTION_MESSAGE);

      await expect(createBusinessAccountFirestore('Mon Entreprise', 'transport' as any, 'pro@afrisos.ci')).rejects.toThrow(UNVERIFIED_EMAIL_ACTION_MESSAGE);

      const verifRes = await VerificationService.submitRequest({
        businessId: 'biz_1',
        level: 'IDENTITY' as any,
        payment: { method: 'WAVE', payerPhone: '0700', payerName: 'Test', transactionRef: 'TX', transferTimestamp: 'now', proofKey: 'k1' },
        identity: { legalName: 'Test', idFrontKey: 'f', idBackKey: 'b', selfieKey: 's' }
      });
      expect(verifRes.success).toBe(false);
      expect(verifRes.error).toBe(UNVERIFIED_EMAIL_ACTION_MESSAGE);

      // Dès que l'e-mail est vérifié, la publication et le like passent
      (auth as any).currentUser = {
        uid: 'u_unverified_actions',
        email: 'nonverifie@afrisos.ci',
        emailVerified: true
      };
      const verifiedPub = await PublicationService.createPublication({
        authorId: 'u_unverified_actions',
        authorName: 'Citoyen Vérifié',
        caption: 'Signalement vérifié',
        mediaType: 'TEXT',
        location: { lat: 5.35, lng: -4.01, addressName: 'Cocody' }
      });
      expect(verifiedPub.success).toBe(true);
      expect((await PublicationService.toggleLike('pub_1', 'u_unverified_actions')).success).toBe(true);
    });

    it('Support (handleSupportMessage), SOS et Profil (UserRepository.update) restent autorisés même pour un e-mail non vérifié', async () => {
      const { auth } = await import('../config/firebase');
      (auth as any).currentUser = {
        uid: 'u_profile_unverified',
        email: 'profil@afrisos.ci',
        emailVerified: false
      };

      // Profil
      UserRepository.save({
        id: 'u_profile_unverified',
        name: 'Kouamé Citoyen',
        city: 'Abidjan',
        district: 'Cocody',
        role: 'USER',
        trustScore: 10,
        totalReports: 0,
        totalConfirmations: 0,
        usefulIncidentsCount: 0,
        emergencyContacts: []
      } as any);
      const updatedProfile = UserRepository.get();
      expect(updatedProfile?.name).toBe('Kouamé Citoyen');
      expect(updatedProfile?.city).toBe('Abidjan');

      // Support serveur
      let supportStatus = 0;
      let supportBody: any = null;
      await handleSupportMessage(
        {
          _testAuthUser: {
            uid: 'u_profile_unverified',
            email: 'profil@afrisos.ci',
            email_verified: false,
            supremeFounder: false
          },
          headers: { authorization: 'Bearer mock_token' },
          body: { message: '' }
        } as any,
        {
          status: (code: number) => {
            supportStatus = code;
            return { json: (data: any) => { supportBody = data; } };
          }
        } as any
      );
      expect(supportStatus).toBe(400);
      expect(supportBody?.error).not.toBe('EMAIL_NOT_VERIFIED');
      expect(supportBody?.error).toContain('message ne peut pas être vide');

      // Sync & delete contacts serveur bloqués (403 EMAIL_NOT_VERIFIED)
      let syncStatus = 0;
      await handleContactsSync(
        {
          _testAuthUser: { uid: 'u_profile_unverified', email: 'profil@afrisos.ci', email_verified: false },
          body: { contacts: [] }
        } as any,
        { status: (c: number) => { syncStatus = c; return { json: () => {} }; } } as any
      );
      expect(syncStatus).toBe(403);

      let delStatus = 0;
      await handleContactDelete(
        {
          _testAuthUser: { uid: 'u_profile_unverified', email: 'profil@afrisos.ci', email_verified: false },
          params: { id: 'c_1' }
        } as any,
        { status: (c: number) => { delStatus = c; return { json: () => {} }; } } as any
      );
      expect(delStatus).toBe(403);
    });

    it('cloneFirebaseUserReference crée une nouvelle référence d’objet React et AuthActionView appelle getIdToken(true) puis reload()', async () => {
      const { auth } = await import('../config/firebase');
      const getIdTokenSpy = vi.fn().mockResolvedValue('fresh_jwt_token');
      const reloadSpy = vi.fn().mockImplementation(async () => {
        (auth as any).currentUser.emailVerified = true;
      });

      const rawUser: any = {
        uid: 'u_fresh_verify',
        email: 'fresh@afrisos.ci',
        emailVerified: false,
        getIdToken: getIdTokenSpy,
        reload: reloadSpy
      };
      (auth as any).currentUser = rawUser;

      const cloned = cloneFirebaseUserReference(rawUser);
      expect(cloned).not.toBe(rawUser);
      expect(cloned?.uid).toBe('u_fresh_verify');
      expect(typeof cloned?.getIdToken).toBe('function');

      window.history.pushState({}, '', '/auth/action?mode=verifyEmail&oobCode=test_oob_123');
      const verifiedEventSpy = vi.fn();
      window.addEventListener('afrisos:email-verified', verifiedEventSpy);

      render(<AuthActionView onGoHome={vi.fn()} />);

      await waitFor(() => {
        expect(getIdTokenSpy).toHaveBeenCalledWith(true);
        expect(reloadSpy).toHaveBeenCalled();
        expect(verifiedEventSpy).toHaveBeenCalled();
      });

      window.removeEventListener('afrisos:email-verified', verifiedEventSpy);
      window.history.pushState({}, '', '/');
    });
  });
});


