import "@testing-library/jest-dom";
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SOSModal } from '../SOSModal';
import { ProfileView } from '../Views/ProfileView';
import { SentinelleUser } from '../../types';

vi.mock('firebase/auth', () => ({
  getAuth: () => ({}),
  onIdTokenChanged: () => () => {},
  onAuthStateChanged: () => () => {}
}));

vi.mock('../../config/firebase', () => ({
  isFirebaseConfigured: true,
  auth: { currentUser: { uid: 'user_1', displayName: 'Test User' } },
  db: {}
}));

vi.mock('../../context/AuthContext', async (importOriginal) => {
  const actual = await importOriginal<any>();
  return {
    ...actual,
    useAuth: () => ({
      isGuest: false,
      isAuthenticated: true,
      user: { id: 'user_1', name: 'Test User', email: 'test@example.com' },
      updateUserProfile: vi.fn().mockResolvedValue(true),
      signInWithGoogle: vi.fn(),
      signInWithApple: vi.fn(),
      signOutUser: vi.fn(),
      systemConfig: {}
    })
  };
});

vi.mock('../../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    getModule: () => null,
    getModuleStatus: () => 'ACTIVE',
    isModuleCitizenVisible: () => true, 
    isModuleActive: () => true,
    isModuleVisible: () => true,
    isModuleOperationalForCitizen: () => true
  }),
  useSubFeature: () => ({ active: true })
}));

vi.mock('../../hooks/useSentinelPass', () => ({
  useSentinelPass: () => ({ currentLevel: 1, currentXp: 100, nextLevelXp: 500 })
}));

vi.mock('firebase/firestore', () => ({
  getFirestore: vi.fn(),
  doc: vi.fn(),
  onSnapshot: vi.fn(() => () => {}), collection: vi.fn(() => ({})), query: vi.fn(() => ({})), where: vi.fn(() => ({})), getDocs: vi.fn().mockResolvedValue({ docs: [] })
}));

const mockUser: SentinelleUser = ( {
  id: 'user_1',
  name: 'Test User',
  pseudo: 'testuser',
  email: 'test@example.com',
  role: 'CITIZEN' as any,
  city: 'Abidjan',
  district: 'Cocody',
  bio: 'Citoyen engagé',
  avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=test'
} as any);

const mockCity = {
  id: 'abidjan',
  name: 'Abidjan',
  lat: 5.3489,
  lng: -4.0271,
  districts: ['Cocody', 'Yopougon'], country: 'Côte d\'Ivoire', flag: '🇨🇮', zoom: 12
};

describe('SOSModal Sticky Header & Close Button', () => {
  it('renders sticky header with close button pinned at top', () => {
    const { container } = render(
      <SOSModal
        isOpen={true}
        onClose={vi.fn()}
        selectedCity={mockCity}
      />
    );

    const closeButtons = screen.getAllByRole('button', { name: /fermer/i });
    expect(closeButtons.length).toBeGreaterThan(0);

    const headerContainer = container.querySelector('.sticky');
    expect(headerContainer).not.toBeNull();
    expect(headerContainer?.className).toContain('sticky');
    expect(headerContainer?.className).toContain('top-0');
    expect(headerContainer?.className).toContain('z-30');
  });
});

describe('ProfileView Scroll Reset on Transition', () => {
  it('resets scroll to top when toggling between Profile and Edit Profile', async () => {
    const containerDiv = document.createElement('div');
    containerDiv.id = 'view-scroll-container-profile';
    containerDiv.scrollTop = 400;
    document.body.appendChild(containerDiv);

    render(
      <ProfileView
        user={mockUser}
        openEditMode={false}
      />
    );
    await act(async () => { await new Promise((r) => setTimeout(r, 250)); });

    const editBtn = screen.getByRole('button', { name: /modifier mes informations de profil/i });
    expect(editBtn).not.toBeNull();

    containerDiv.scrollTop = 500;
    expect(containerDiv.scrollTop).toBe(500);

    await act(async () => {
      fireEvent.click(editBtn);
    });

    expect(screen.getByText('Modifier mon Profil')).not.toBeNull();
    expect(containerDiv.scrollTop).toBe(0);

    containerDiv.scrollTop = 750;
    expect(containerDiv.scrollTop).toBe(750);

    const backBtn = screen.getByRole('button', { name: /retour/i });
    await act(async () => {
      fireEvent.click(backBtn);
    });

    expect(containerDiv.scrollTop).toBe(0);

    document.body.removeChild(containerDiv);
  });
});
