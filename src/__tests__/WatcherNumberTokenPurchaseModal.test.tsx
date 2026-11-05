import React, { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

let mockWalletBalance = 1500;
let mockAvailableCredits = 12500;
const walletListeners: Array<(snap: any) => void> = [];
const mockUpdateUserProfile = vi.fn();
const mockUpdateDoc = vi.fn();
const mockSetDoc = vi.fn();

function emitWalletBalance(newBalance: number) {
  mockWalletBalance = newBalance;
  walletListeners.forEach((cb) =>
    cb({
      exists: () => true,
      data: () => ({ balance: mockWalletBalance })
    })
  );
}

vi.mock('firebase/auth', () => ({
  getAuth: () => ({
    currentUser: {
      uid: 'citizen_watcher_1',
      getIdToken: vi.fn().mockResolvedValue('mock-jwt-token')
    }
  }),
  onIdTokenChanged: vi.fn(() => () => {})
}));

vi.mock('firebase/firestore', () => ({
  getFirestore: () => ({}),
  collection: (_db: any, name: string) => ({ __col: name }),
  doc: (_db: any, ...segments: string[]) => ({ __doc: segments.join('/') }),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
  setDoc: (...args: any[]) => mockSetDoc(...args),
  updateDoc: (...args: any[]) => mockUpdateDoc(...args),
  query: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  onSnapshot: (target: any, onNext: (snap: any) => void) => {
    const docPath = String(target?.__doc || '');
    if (docPath.endsWith('/tokenWallet/main')) {
      walletListeners.push(onNext);
      onNext({
        exists: () => true,
        data: () => ({ balance: mockWalletBalance })
      });
      return () => {
        const idx = walletListeners.indexOf(onNext);
        if (idx >= 0) walletListeners.splice(idx, 1);
      };
    }
    if (docPath.startsWith('creditAccounts/')) {
      onNext({
        exists: () => true,
        data: () => ({
          userId: 'citizen_watcher_1',
          availableCredits: mockAvailableCredits,
          heldCredits: 0,
          currency: 'XOF',
          updatedAt: '2026-11-04T00:00:00.000Z'
        })
      });
      return () => {};
    }
    if (target?.__col === 'tokenPacks') {
      onNext({
        empty: true,
        forEach: () => {}
      });
      return () => {};
    }
    onNext({
      exists: () => true,
      data: () => ({ balance: mockWalletBalance })
    });
    return () => {};
  }
}));

vi.mock('../config/firebase', () => ({
  auth: {
    currentUser: {
      uid: 'citizen_watcher_1',
      getIdToken: vi.fn().mockResolvedValue('mock-jwt-token')
    }
  },
  db: {}
}));

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    firebaseUser: { uid: 'citizen_watcher_1' },
    user: { id: 'citizen_watcher_1', publicPseudo: 'Veilleur-842-109' },
    updateUserProfile: mockUpdateUserProfile
  })
}));

vi.mock('../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    getModuleStatus: () => 'ACTIVE',
    setModuleStatus: vi.fn(),
    isModuleCitizenVisible: () => true,
    setModuleCitizenVisibility: vi.fn(),
    isSuperFounder: false
  })
}));

import { CustomWatcherNumberModal } from '../components/CustomWatcherNumberModal';
import {
  CosmeticTokenSatchelModal,
  selectSmallestPackCoveringMissing
} from '../components/Wallet/CosmeticTokenSatchelModal';
import { DEFAULT_TOKEN_PACKS } from '../config/avatarShop';

describe('CustomWatcherNumberModal — Étape 3B : Interface d achat en jetons & correctifs souverains', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    walletListeners.length = 0;
    mockWalletBalance = 1500;
    mockAvailableCredits = 12500;
  });

  it('1. Affiche le prix en jetons avec le prix en francs en petit (« ≈ 5 000 F ») et le solde de jetons', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, numbers: undefined, requests: [] })
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <CustomWatcherNumberModal
        isOpen={true}
        onClose={() => {}}
        currentUser={{ id: 'citizen_watcher_1', publicPseudo: 'Veilleur-842-109' }}
      />
    );

    const balanceEl = screen.getByTestId('watcher-modal-token-balance');
    expect(balanceEl.textContent).toMatch(/1[\s\u00a0\u202f]?500\s+jetons/i);

    expect(screen.getAllByText(/≈\s*5[\s\u00a0\u202f]?000\s*F/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/1[\s\u00a0\u202f]?000\s+jetons/i).length).toBeGreaterThan(0);
  });

  it('2. Bouton « Payer N jetons » désactivé pendant l appel (pas de double clic)', async () => {
    let resolvePurchase!: (val: any) => void;
    const purchasePromise = new Promise((res) => {
      resolvePurchase = res;
    });

    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/watcher-numbers/purchase')) {
        return purchasePromise;
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ success: true, requests: [] })
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <CustomWatcherNumberModal
        isOpen={true}
        onClose={() => {}}
        currentUser={{ id: 'citizen_watcher_1', publicPseudo: 'Veilleur-842-109' }}
      />
    );

    fireEvent.click(screen.getByText('777-777'));

    const payBtn = screen.getByTestId('pay-watcher-number-btn') as HTMLButtonElement;
    expect(payBtn.disabled).toBe(false);
    expect(payBtn.textContent).toContain('Payer 1000 jetons');

    fireEvent.click(payBtn);

    await waitFor(() => {
      expect((screen.getByTestId('pay-watcher-number-btn') as HTMLButtonElement).disabled).toBe(true);
    });

    fireEvent.click(screen.getByTestId('pay-watcher-number-btn'));

    const purchaseCalls = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes('/api/watcher-numbers/purchase')
    );
    expect(purchaseCalls.length).toBe(1);

    resolvePurchase({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        number: '777-777',
        publicPseudo: 'Veilleur-777-777',
        priceTokens: 1000,
        newBalance: 500
      })
    });

    await waitFor(() => {
      expect(screen.getByTestId('watcher-purchase-success')).toBeTruthy();
    });
  });

  it('3. Clé d idempotence identique en cas de nouvel essai (retry après erreur)', async () => {
    let purchaseAttemptCount = 0;
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/watcher-numbers/purchase')) {
        purchaseAttemptCount += 1;
        if (purchaseAttemptCount === 1) {
          return Promise.resolve({
            ok: false,
            status: 500,
            json: async () => ({
              success: false,
              error: "Erreur lors de l'achat du numéro."
            })
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            number: '777-777',
            publicPseudo: 'Veilleur-777-777',
            priceTokens: 1000,
            newBalance: 500
          })
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ success: true, requests: [] })
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <CustomWatcherNumberModal
        isOpen={true}
        onClose={() => {}}
        currentUser={{ id: 'citizen_watcher_1', publicPseudo: 'Veilleur-842-109' }}
      />
    );

    fireEvent.click(screen.getByText('777-777'));
    const payBtn = screen.getByTestId('pay-watcher-number-btn');

    fireEvent.click(payBtn);

    await waitFor(() => {
      expect(screen.getByTestId('watcher-purchase-error')).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId('pay-watcher-number-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('watcher-purchase-success')).toBeTruthy();
    });

    const purchaseCalls = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes('/api/watcher-numbers/purchase')
    );
    expect(purchaseCalls.length).toBe(2);

    const body1 = JSON.parse(purchaseCalls[0][1].body);
    const body2 = JSON.parse(purchaseCalls[1][1].body);

    expect(body1.number).toBe('777-777');
    expect(body1.expectedPriceTokens).toBe(1000);
    expect(typeof body1.idempotencyKey).toBe('string');
    expect(body1.idempotencyKey.length).toBeGreaterThan(10);
    expect(body2.idempotencyKey).toBe(body1.idempotencyKey);
  });

  it('4. (a) Le solde XOF affiché dans la sacoche = availableCredits mocké (via useWalletBalance)', async () => {
    mockWalletBalance = 250;
    mockAvailableCredits = 17500;

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, requests: [], packs: DEFAULT_TOKEN_PACKS })
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <CustomWatcherNumberModal
        isOpen={true}
        onClose={() => {}}
        currentUser={{ id: 'citizen_watcher_1', publicPseudo: 'Veilleur-842-109' }}
      />
    );

    fireEvent.click(screen.getByText('777-777'));

    const payBtn = screen.getByTestId('pay-watcher-number-btn');
    expect(payBtn).toBeTruthy();
    expect(payBtn.textContent).toContain('Payer 1000 jetons');

    const missingBox = screen.getByTestId('watcher-missing-tokens-box');
    expect(missingBox.textContent).toContain('Il vous manque 750 jetons');

    // Ouvre la Sacoche à Jetons -> le solde XOF affiché doit être availableCredits (17 500 XOF)
    fireEvent.click(screen.getByTestId('buy-missing-tokens-btn'));
    expect(screen.getByText(/Sacoche à Jetons Cosmétiques/i)).toBeTruthy();
    expect(screen.getByText(/17[\s\u00a0\u202f]?500/)).toBeTruthy();

    emitWalletBalance(1250);

    await waitFor(() => {
      expect(screen.queryByTestId('watcher-missing-tokens-box')).toBeNull();
      expect(screen.getByTestId('watcher-modal-token-balance').textContent).toMatch(
        /1[\s\u00a0\u202f]?250\s+jetons/i
      );
    });
  });

  it('5. (b) La sacoche présélectionne le plus petit pack couvrant le manque à CHAQUE ouverture sans écraser un choix manuel après ouverture', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true, packs: DEFAULT_TOKEN_PACKS })
    });
    vi.stubGlobal('fetch', fetchMock);

    const expectedPack200 = selectSmallestPackCoveringMissing(DEFAULT_TOKEN_PACKS, 200);
    const expectedPack750 = selectSmallestPackCoveringMissing(DEFAULT_TOKEN_PACKS, 750);
    const largestPack = DEFAULT_TOKEN_PACKS[DEFAULT_TOKEN_PACKS.length - 1];

    expect(expectedPack200.tokens).toBe(300);
    expect(expectedPack750.tokens).toBe(750);

    // 1re ouverture avec manque = 200 -> présélectionne le pack 300
    const { rerender } = render(
      <CosmeticTokenSatchelModal
        isOpen={true}
        onClose={() => {}}
        currentUserId="citizen_watcher_1"
        availableXofBalance={15000}
        requiredMissingTokens={200}
      />
    );

    expect(
      screen.getByTestId(`satchel-pack-${expectedPack200.id}`).getAttribute('data-selected')
    ).toBe('true');

    // L'utilisateur choisit manuellement le plus grand pack (2000 jetons) après ouverture
    fireEvent.click(screen.getByTestId(`satchel-pack-${largestPack.id}`));
    expect(
      screen.getByTestId(`satchel-pack-${largestPack.id}`).getAttribute('data-selected')
    ).toBe('true');

    // Fermeture de la sacoche
    rerender(
      <CosmeticTokenSatchelModal
        isOpen={false}
        onClose={() => {}}
        currentUserId="citizen_watcher_1"
        availableXofBalance={15000}
        requiredMissingTokens={200}
      />
    );

    // 2e ouverture avec le même manque (200) -> doit à nouveau présélectionner le pack 300
    rerender(
      <CosmeticTokenSatchelModal
        isOpen={true}
        onClose={() => {}}
        currentUserId="citizen_watcher_1"
        availableXofBalance={15000}
        requiredMissingTokens={200}
      />
    );

    expect(
      screen.getByTestId(`satchel-pack-${expectedPack200.id}`).getAttribute('data-selected')
    ).toBe('true');

    // Fermeture puis 3e ouverture avec un nouveau manque (750) -> présélectionne le pack 750
    rerender(
      <CosmeticTokenSatchelModal
        isOpen={false}
        onClose={() => {}}
        currentUserId="citizen_watcher_1"
        availableXofBalance={15000}
        requiredMissingTokens={200}
      />
    );
    rerender(
      <CosmeticTokenSatchelModal
        isOpen={true}
        onClose={() => {}}
        currentUserId="citizen_watcher_1"
        availableXofBalance={15000}
        requiredMissingTokens={750}
      />
    );

    expect(
      screen.getByTestId(`satchel-pack-${expectedPack750.id}`).getAttribute('data-selected')
    ).toBe('true');
  });

  it('6. (c) Succès met à jour le pseudo affiché sans AUCUN appel d écriture client de publicPseudo', async () => {
    let callStep = 0;
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/watcher-numbers/purchase')) {
        callStep += 1;
        if (callStep === 1) {
          return Promise.resolve({
            ok: false,
            status: 409,
            json: async () => ({
              success: false,
              error: 'Le prix a changé, vérifiez le nouveau prix en jetons.',
              priceTokens: 800,
              priceXof: 4000
            })
          });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            number: '777-777',
            publicPseudo: 'Veilleur-777-777',
            priceTokens: 800,
            priceXof: 4000,
            newBalance: 700,
            message: 'Achat réussi ! Votre nouveau pseudonyme citoyen est Veilleur-777-777.'
          })
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ success: true, requests: [] })
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const ProfileHost: React.FC = () => {
      const [purchasedPublicPseudo, setPurchasedPublicPseudo] = useState<string | null>(null);
      const displayedPseudo = purchasedPublicPseudo || 'Veilleur-842-109';
      return (
        <div>
          <div data-testid="host-profile-pseudo">{displayedPseudo}</div>
          <CustomWatcherNumberModal
            isOpen={true}
            onClose={() => {}}
            currentUser={{ id: 'citizen_watcher_1', publicPseudo: displayedPseudo }}
            onPublicPseudoUpdated={(newPseudo) => {
              setPurchasedPublicPseudo(newPseudo);
            }}
          />
        </div>
      );
    };

    render(<ProfileHost />);

    expect(screen.getByTestId('host-profile-pseudo').textContent).toBe('Veilleur-842-109');

    fireEvent.click(screen.getByText('777-777'));

    // 1er clic -> 409 prix changé -> réaffiche 800 jetons
    fireEvent.click(screen.getByTestId('pay-watcher-number-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('watcher-purchase-error').textContent).toMatch(/800\s+jetons/i);
      expect(screen.getByTestId('pay-watcher-number-btn').textContent).toContain('Payer 800 jetons');
    });

    // 2e clic au nouveau prix -> succès -> confirmation et mise à jour du profil
    fireEvent.click(screen.getByTestId('pay-watcher-number-btn'));

    await waitFor(() => {
      const successBanner = screen.getByTestId('watcher-purchase-success');
      expect(successBanner.textContent).toContain('Veilleur-777-777');
      expect(screen.getByTestId('host-profile-pseudo').textContent).toBe('Veilleur-777-777');
      expect(screen.getByTestId('watcher-current-pseudo-badge').textContent).toBe('Veilleur-777-777');
    });

    // Vérification stricte : AUCUNE écriture client de publicPseudo
    expect(mockUpdateUserProfile).not.toHaveBeenCalled();
    expect(mockUpdateDoc).not.toHaveBeenCalled();
    expect(mockSetDoc).not.toHaveBeenCalled();
  });
});
