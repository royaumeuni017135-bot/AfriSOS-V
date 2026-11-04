import React, { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';

let mockWalletBalance = 1500;
const walletListeners: Array<(snap: any) => void> = [];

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
  })
}));

vi.mock('firebase/firestore', () => ({
  getFirestore: () => ({}),
  collection: (_db: any, name: string) => ({ __col: name }),
  doc: (_db: any, ...segments: string[]) => ({ __doc: segments.join('/') }),
  onSnapshot: (target: any, onNext: (snap: any) => void) => {
    if (target?.__doc && String(target.__doc).endsWith('/tokenWallet/main')) {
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
  db: null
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
import { selectSmallestPackCoveringMissing } from '../components/Wallet/CosmeticTokenSatchelModal';
import { DEFAULT_TOKEN_PACKS } from '../config/avatarShop';

describe('CustomWatcherNumberModal — Étape 3B : Interface d achat en jetons', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    walletListeners.length = 0;
    mockWalletBalance = 1500;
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

    // Solde de jetons lu depuis users/{uid}/tokenWallet/main
    const balanceEl = screen.getByTestId('watcher-modal-token-balance');
    expect(balanceEl.textContent).toMatch(/1[\s\u00a0\u202f]?500\s+jetons/i);

    // Numéro 777-777 (Prestige : 5000 XOF = 1000 jetons, avec « ≈ 5 000 F »)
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

    // Ouvrir la fiche du numéro 777-777 (1000 jetons)
    fireEvent.click(screen.getByText('777-777'));

    const payBtn = screen.getByTestId('pay-watcher-number-btn') as HTMLButtonElement;
    expect(payBtn.disabled).toBe(false);
    expect(payBtn.textContent).toContain('Payer 1000 jetons');

    // Premier clic -> lance l'appel
    fireEvent.click(payBtn);

    await waitFor(() => {
      expect((screen.getByTestId('pay-watcher-number-btn') as HTMLButtonElement).disabled).toBe(true);
    });

    // Double clic pendant l'appel -> ignoré
    fireEvent.click(screen.getByTestId('pay-watcher-number-btn'));

    const purchaseCalls = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes('/api/watcher-numbers/purchase')
    );
    expect(purchaseCalls.length).toBe(1);

    // Fin de l'appel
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

    // 1re tentative -> échoue (500)
    fireEvent.click(payBtn);

    await waitFor(() => {
      expect(screen.getByTestId('watcher-purchase-error')).toBeTruthy();
    });

    // 2e tentative (nouvel essai) -> réussit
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
    // La clé d'idempotence est strictement identique lors du nouvel essai
    expect(body2.idempotencyKey).toBe(body1.idempotencyKey);
  });

  it('4. Manque de jetons affiche le bon nombre, garde le bouton Payer visible et ouvre la Sacoche en présélectionnant le plus petit pack couvrant le manque', async () => {
    // Solde utilisateur = 250 jetons ; numéro 777-777 coûte 1000 jetons -> il manque 750 jetons
    mockWalletBalance = 250;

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

    // Le bouton « Payer 1000 jetons » reste visible
    const payBtn = screen.getByTestId('pay-watcher-number-btn');
    expect(payBtn).toBeTruthy();
    expect(payBtn.textContent).toContain('Payer 1000 jetons');

    // Affiche « Il vous manque 750 jetons »
    const missingBox = screen.getByTestId('watcher-missing-tokens-box');
    expect(missingBox.textContent).toContain('Il vous manque 750 jetons');

    // Vérifie la présélection du plus petit pack couvrant le manque (pour 200 jetons manquants -> pack de 300, pour 750 -> pack de 750, pour 800 -> pack de 2000)
    expect(selectSmallestPackCoveringMissing(DEFAULT_TOKEN_PACKS, 200).tokens).toBe(300);
    expect(selectSmallestPackCoveringMissing(DEFAULT_TOKEN_PACKS, 750).tokens).toBe(750);
    expect(selectSmallestPackCoveringMissing(DEFAULT_TOKEN_PACKS, 800).tokens).toBe(2000);

    // Clic sur « Acheter les jetons manquants » ouvre la Sacoche à Jetons
    fireEvent.click(screen.getByTestId('buy-missing-tokens-btn'));
    expect(screen.getByText(/Sacoche à Jetons Cosmétiques/i)).toBeTruthy();

    // Au retour / rechargement, le solde se met à jour seul via onSnapshot
    emitWalletBalance(1250);

    await waitFor(() => {
      expect(screen.queryByTestId('watcher-missing-tokens-box')).toBeNull();
      expect(screen.getByTestId('watcher-modal-token-balance').textContent).toMatch(
        /1[\s\u00a0\u202f]?250\s+jetons/i
      );
    });
  });

  it('5. Succès de l achat affiche la confirmation avec le nouveau pseudo et met à jour l affichage du profil (+ gestion 409 nouveau prix)', async () => {
    let callStep = 0;
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (String(url).includes('/api/watcher-numbers/purchase')) {
        callStep += 1;
        if (callStep === 1) {
          // 1er appel : 409 le prix a changé (ex: passé à 800 jetons / 4000 F)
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
        // 2e appel : Succès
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
      const [profilePseudo, setProfilePseudo] = useState('Veilleur-842-109');
      return (
        <div>
          <div data-testid="host-profile-pseudo">{profilePseudo}</div>
          <CustomWatcherNumberModal
            isOpen={true}
            onClose={() => {}}
            currentUser={{ id: 'citizen_watcher_1', publicPseudo: profilePseudo }}
            onPublicPseudoUpdated={(newPseudo) => setProfilePseudo(newPseudo)}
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
  });
});
