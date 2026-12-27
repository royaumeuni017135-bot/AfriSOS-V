// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { ProfileView } from '../components/Views/ProfileView';
import { AuthRequiredModal } from '../components/AuthRequiredModal';

const mockTriggerAuth = vi.fn();
let mockSystemConfig = {
  googleLoginEnabled: true,
  appleLoginEnabled: true,
  emailLoginEnabled: true,
  phoneLoginEnabled: false,
  signupEnabled: true,
  maintenanceMode: false,
  maintenanceMessage: '',
  topupEnabled: true,
  sovereignSignalEnabled: true,
  globalBanner: { text: '', active: false },
};
let mockShowAuthModal = false;

vi.mock('../context/AuthContext', () => {
  const value = () => ({
    user: { id: 'guest_user_id', name: 'Invité AfriSOS', badges: [] },
    isGuest: true,
    isAuthenticated: false,
    firebaseUser: null,
    signInWithGoogle: vi.fn(),
    signInWithApple: vi.fn(),
    signInOrSignUpWithEmail: vi.fn(),
    signUpWithEmail: vi.fn(),
    sendPasswordReset: vi.fn(),
    sendPhoneOtp: vi.fn(),
    confirmPhoneOtp: vi.fn(),
    signOutUser: vi.fn(),
    executeSignOut: vi.fn(),
    authError: null,
    setAuthError: vi.fn(),
    triggerAuthRequiredModal: mockTriggerAuth,
    closeAuthRequiredModal: () => { mockShowAuthModal = false; },
    updateUserProfile: vi.fn(),
    systemConfig: mockSystemConfig,
    showAuthModal: mockShowAuthModal,
    authModalReason: null,
    loading: false,
    showOnboarding: false,
  });
  return {
    useAuth: value,
    useOptionalAuth: value,
    resolvePrivateAvatarPriority: () => '',
  };
});

vi.mock('../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    isModuleVisible: () => true,
    isModuleOperationalForCitizen: () => true,
    isModuleCitizenVisible: () => true,
    getModuleStatus: () => 'ACTIVE',
    isModuleEnabled: () => true,
  }),
  useSubFeature: () => ({ enabled: true, state: 'ACTIVE' }),
}));

vi.mock('../hooks/useAppVersion', () => ({
  useAppVersion: () => ({ currentVersion: '1.0.0' }),
}));

vi.mock('../hooks/useSentinelPass', () => ({
  useSentinelPass: () => ({ isActive: false }),
}));

vi.mock('../hooks/useHeaderSync', () => ({
  useHeaderSync: () => ({ locationStatus: 'UNAVAILABLE', detectedCommune: null, detectedMetropole: null }),
}));

vi.mock('../services/PublicationService', () => ({
  PublicationService: {
    subscribeToUserPublications: () => () => {},
    getMyPublications: () => [],
    getSavedPublicationIds: () => [],
    getPublicationsForUser: () => [],
  },
}));

vi.mock('../repositories/PublicationRepository', () => ({
  PublicationRepository: {
    getAll: () => [],
    subscribe: () => () => {},
  },
}));

vi.mock('../repositories/FavoriteRepository', () => ({
  FavoriteRepository: {
    getAll: () => [],
    getFavorites: () => [],
    syncFromRemote: async () => [],
    subscribe: () => () => {},
  },
  isValidCoord: () => false,
}));

vi.mock('../services/SentinelService', () => ({
  SentinelService: {
    getStatus: () => 'NONE',
    getActiveSentinels: async () => [],
  },
}));

vi.mock('../services/BadgeService', () => ({
  ALL_BADGES: [],
  BADGE_CATEGORY_LABELS: {},
  BadgeService: { getEarnedBadges: () => [] },
  computeBadgeProgress: () => [],
}));

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('firebase/firestore')>();
  return {
    ...actual,
    getFirestore: () => ({}),
    collection: () => ({}),
    doc: () => ({}),
    onSnapshot: () => () => {},
    updateDoc: async () => {},
  };
});

vi.mock('firebase/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('firebase/auth')>();
  return {
    ...actual,
    getAuth: () => ({ currentUser: null }),
  };
});

vi.mock('../services/LanguageConfigService', () => ({
  CANONICAL_LANGUAGES: [{ code: 'fr', label: 'Français', nativeName: 'Français', status: 'ACTIVE' }],
  LanguageConfigService: {
    getActiveLanguagesLocal: () => [{ code: 'fr', label: 'Français', nativeName: 'Français', status: 'ACTIVE' }],
    subscribeLanguages: () => () => {},
    resolveUserLanguage: () => ({ code: 'fr', label: 'Français', nativeName: 'Français', status: 'ACTIVE' }),
  },
}));

describe('ProfileView phone login option + AuthRequiredModal direct phone view', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockShowAuthModal = false;
    mockSystemConfig = {
      ...mockSystemConfig,
      phoneLoginEnabled: false,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, config: { smsUssdEnabled: false } }),
    }));
  });

  afterEach(() => {
    cleanup();
  });

  it('masque le bouton téléphone dans le profil quand phoneLoginEnabled est false', async () => {
    render(<ProfileView user={{ id: 'guest_user_id', name: 'Invité AfriSOS', badges: [] } as any} onUserDataChanged={vi.fn()} />);
    await screen.findByText(/Se connecter avec Google/i);
    expect(screen.queryByTestId('profile-phone-login-btn')).toBeNull();
  });

  it('affiche le bouton téléphone dans le profil quand phoneLoginEnabled est true et ouvre directement la saisie +225', async () => {
    mockSystemConfig.phoneLoginEnabled = true;
    mockShowAuthModal = true;

    render(
      <>
        <ProfileView user={{ id: 'guest_user_id', name: 'Invité AfriSOS', badges: [] } as any} onUserDataChanged={vi.fn()} />
        <AuthRequiredModal />
      </>
    );

    const phoneBtn = await screen.findByTestId('profile-phone-login-btn');
    expect(phoneBtn.textContent).toContain('Continuer avec mon numéro (+225)');

    fireEvent.click(phoneBtn);
    expect(mockTriggerAuth).toHaveBeenCalledWith('Connexion avec numéro de téléphone (+225)');
    expect(screen.getByLabelText(/Numéro de téléphone \(\+225\)/i)).toBeTruthy();
  });
});
