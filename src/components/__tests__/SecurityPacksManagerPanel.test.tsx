import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SecurityPacksManagerPanel } from '../founder/SecurityPacksManagerPanel';
import { CANONICAL_DEFAULT_MODULES } from '../../config/defaultModules';

let mockIsSupremeFounder = false;

vi.mock('../../config/founder', () => ({
  useSupremeFounderClaim: () => mockIsSupremeFounder,
  isSupremeFounder: () => mockIsSupremeFounder,
  FOUNDER_EMAIL: 'Jhs.kmj7@gmail.com',
  FOUNDER_UID: 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2'
}));

vi.mock('../../config/firebase', () => ({
  isFirebaseConfigured: false,
  auth: { currentUser: { getIdToken: vi.fn().mockResolvedValue('mock_token') } },
  db: null
}));

vi.mock('../../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    getModuleStatus: () => 'COMING_SOON',
    setModuleStatus: vi.fn(),
    isModuleCitizenVisible: () => true,
    setModuleCitizenVisibility: vi.fn()
  })
}));

describe('SecurityPacksManagerPanel & Module security_pack', () => {
  beforeEach(() => {
    mockIsSupremeFounder = false;
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          packs: [],
          settings: { freeDailySosSmsLimit: 2, freeMaxAutoContacts: 3 }
        })
      })
    );
  });

  it('1. Module security_pack est enregistré dans defaultModules avec status COMING_SOON et parentId monetization', () => {
    const mod = CANONICAL_DEFAULT_MODULES.find((m) => m.id === 'security_pack');
    expect(mod).toBeDefined();
    expect(mod?.name).toBe('Pack Sécurité');
    expect(mod?.shortDescription).toBe('Limite SOS et contacts SMS plus élevés, payés avec le Wallet.');
    expect(mod?.parentId).toBe('monetization');
    expect(mod?.status).toBe('COMING_SOON');
    expect(mod?.isCitizenVisible).toBe(false);
    expect(mod?.allowGuest).toBe(false);
    expect(mod?.allowUser).toBe(true);
    expect(mod?.showInDrawer).toBe(false);
    expect(mod?.showInNav).toBe(false);
    expect(mod?.showInExplore).toBe(true);
    expect(mod?.dependencies).toEqual(['SecurityPackModal', 'WalletView']);
  });

  it('2. Affiche le panneau verrouillé pour un non-fondateur suprême', () => {
    mockIsSupremeFounder = false;
    render(<SecurityPacksManagerPanel />);

    expect(
      screen.getByText(/Zone Souveraine Verrouillée — Claim SupremeFounder Requis/i)
    ).toBeTruthy();
    expect(
      screen.queryByText(/Gestion des Packs Sécurité & Quotas SOS \/ SMS Automatiques/i)
    ).toBeNull();
  });

  it('3. Affiche le panneau complet (packs, offre gratuite, estimation SMS et statut module) pour le Fondateur Suprême', () => {
    mockIsSupremeFounder = true;
    render(<SecurityPacksManagerPanel />);

    expect(
      screen.getByText(/Gestion des Packs Sécurité & Quotas SOS \/ SMS Automatiques/i)
    ).toBeTruthy();
    expect(screen.getByText(/Offre Gratuite Citoyenne/i)).toBeTruthy();
    expect(screen.getByText(/Statut Module Pack Sécurité/i)).toBeTruthy();
    expect(screen.getByText('Pack Sécurité Mensuel')).toBeTruthy();
    expect(screen.getByText('Pack Sécurité Trimestriel')).toBeTruthy();
    expect(screen.getByText('Pack Sécurité Annuel')).toBeTruthy();
    expect(
      screen.getAllByText(/SMS maximum par jour et par utilisateur = 30/i).length
    ).toBeGreaterThan(0);

    // Pack d'exemple (Mensuel : 6 × 5 × 30 = 900 SMS, 1000 ÷ 900 = 1.11 FCFA)
    expect(screen.getByText('Maximum théorique sur la durée : 900 SMS')).toBeTruthy();
    expect(screen.getByText('Prix par SMS théorique : 1.11 FCFA')).toBeTruthy();
    expect(
      screen.getAllByText(
        "Si tous les SMS étaient envoyés. Compare avec le coût réel d'un SMS chez ton fournisseur."
      ).length
    ).toBeGreaterThan(0);
  });
});
