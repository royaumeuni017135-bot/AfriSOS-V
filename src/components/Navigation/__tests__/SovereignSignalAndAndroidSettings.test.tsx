import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FOUNDER_UID, FOUNDER_EMAIL, isSupremeFounder } from '../../../config/founder';
import { FounderReportChoiceMenu } from '../FounderReportChoiceMenu';
import { SettingsView } from '../../Views/SettingsView';
import { IVORIAN_COMMUNES_AND_CITIES } from '../../../data/locations';

vi.mock('../../../config/firebase', () => ({
  db: {},
  auth: null,
  isFirebaseConfigured: false,
  isFirestore: () => false
}));

vi.mock('../../../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'citizen-1', name: 'Citoyen Test', email: 'citoyen@example.com', role: 'CITIZEN', trustScore: 80 },
    firebaseUser: null,
    isAuthenticated: true,
    isGuest: false,
    signInWithGoogle: vi.fn(),
    signOutUser: vi.fn(),
    updateUserProfile: vi.fn(),
    triggerAuthRequiredModal: vi.fn(),
    systemConfig: { sovereignSignalEnabled: false }
  })
}));

vi.mock('../../../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    isModuleVisible: () => true,
    getModuleStatus: () => 'ACTIVE',
    isSuperFounder: false
  }),
  useSubFeature: () => true
}));

describe('Partie 1 — Signal souverain pour le fondateur uniquement', () => {
  it('reconnaît le fondateur strictement par FOUNDER_UID ou custom claim vérifié (claims?.supremeFounder), jamais par subject.supremeFounder, nom ni e-mail seul', () => {
    // 1. E-mail seul ou nom seul -> REFUSÉ
    expect(isSupremeFounder(FOUNDER_EMAIL)).toBe(false);
    expect(isSupremeFounder('Jhs.kmj7@gmail.com')).toBe(false);
    expect(isSupremeFounder('Sylvester Founder')).toBe(false);
    expect(isSupremeFounder({ email: FOUNDER_EMAIL, name: 'Fondateur Suprême', role: 'FOUNDER' })).toBe(false);

    // 2. Citoyen ordinaire ou objet utilisateur avec supremeFounder: true hors claims -> REFUSÉ
    expect(isSupremeFounder({ uid: 'citizen_uid_123', email: FOUNDER_EMAIL })).toBe(false);
    expect(isSupremeFounder({ uid: 'citizen_uid_123', supremeFounder: true })).toBe(false);

    // 3. UID exact du fondateur -> ACCEPTÉ
    expect(isSupremeFounder(FOUNDER_UID)).toBe(true);
    expect(isSupremeFounder({ uid: FOUNDER_UID })).toBe(true);
    expect(isSupremeFounder({ id: FOUNDER_UID })).toBe(true);

    // 4. Custom claim supremeFounder vérifié (claims?.supremeFounder) -> ACCEPTÉ
    expect(isSupremeFounder({ uid: 'custom_uid', claims: { supremeFounder: true } })).toBe(true);
  });

  it('bloque totalement FounderReportChoiceMenu pour un citoyen même en forçant isOpen=true', () => {
    const onNormal = vi.fn();
    const onSovereign = vi.fn();

    const { container } = render(
      <FounderReportChoiceMenu
        isOpen={true}
        isSuperFounder={false}
        onClose={vi.fn()}
        onSelectIncidentReport={onNormal}
        onSelectSovereignSignal={onSovereign}
      />
    );

    expect(container.firstChild).toBeNull();
    expect(screen.queryByTestId('report-founder-menu')).toBeNull();
    expect(screen.queryByText('Signal souverain')).toBeNull();
  });

  it('affiche le menu de choix pour le fondateur seulement si sovereignSignalEnabled est activé et permet de le désactiver', () => {
    const onClose = vi.fn();
    const onNormal = vi.fn();
    const onSovereign = vi.fn();
    const onDisable = vi.fn();

    const { rerender } = render(
      <FounderReportChoiceMenu
        isOpen={true}
        isSuperFounder={true}
        sovereignSignalEnabled={true}
        onClose={onClose}
        onSelectIncidentReport={onNormal}
        onSelectSovereignSignal={onSovereign}
        onDisableSovereignSignal={onDisable}
      />
    );

    expect(screen.getByTestId('report-founder-menu')).toBeTruthy();
    const normalBtn = screen.getByTestId('founder-choice-incident');
    const sovereignBtn = screen.getByTestId('founder-choice-sovereign');
    const disableBtn = screen.getByTestId('founder-choice-disable-sovereign');

    expect(normalBtn.textContent).toContain('Signaler un incident');
    expect(sovereignBtn.textContent).toContain('Signal souverain');

    fireEvent.click(normalBtn);
    expect(onNormal).toHaveBeenCalledTimes(1);

    fireEvent.click(sovereignBtn);
    expect(onSovereign).toHaveBeenCalledTimes(1);

    fireEvent.click(disableBtn);
    expect(onDisable).toHaveBeenCalledTimes(1);

    // Quand sovereignSignalEnabled est désactivé (false), le menu de choix ne s'affiche plus
    rerender(
      <FounderReportChoiceMenu
        isOpen={true}
        isSuperFounder={true}
        sovereignSignalEnabled={false}
        onClose={onClose}
        onSelectIncidentReport={onNormal}
        onSelectSovereignSignal={onSovereign}
        onDisableSovereignSignal={onDisable}
      />
    );
    expect(screen.queryByTestId('report-founder-menu')).toBeNull();
  });
});

describe('Partie 2 — Page Paramètres en « Android first »', () => {
  const setViewport = (width: number, height: number) => {
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
    Object.defineProperty(window, 'innerHeight', { writable: true, configurable: true, value: height });
    window.dispatchEvent(new Event('resize'));
  };

  it('utilise toute la largeur avec marges réduites (p-3.5 sm:p-4) sur téléphone/tablette et rend les paramètres de barre fonctionnels sur Android, iPhone et tablette', () => {
    // Test sur Android (360x800)
    setViewport(360, 800);
    const { unmount } = render(
      <SettingsView
        user={{
          id: 'citizen-1',
          name: 'Citoyen Test',
          email: 'citoyen@example.com',
          role: 'SENTINEL',
          trustScore: 80,
          points: 100,
          level: 'Sentinelle Novice'
        } as any}
        selectedCity={IVORIAN_COMMUNES_AND_CITIES[0]}
        theme="dark"
        onSelectTheme={vi.fn()}
        textSize={'default' as any}
        onSelectTextSize={vi.fn()}
        fontFamily="inter"
        onSelectFontFamily={vi.fn()}
        onBack={vi.fn()}
      />
    );

    const root = screen.getByTestId('settings-view-root');
    expect(root.className).toContain('h-full');
    expect(root.className).toContain('w-full');
    expect(root.className).toContain('flex-col');
    expect(root.className).not.toContain('px-3');

    const scrollBody = screen.getByTestId('settings-scroll-body');
    expect(scrollBody.className).toContain('p-3.5');
    expect(scrollBody.className).toContain('desktop:max-w-2xl');
    expect(scrollBody.className).toContain('desktop:mx-auto');

    // Vérifie la présence et l'ordre des sections principales de Paramètres
    const fullText = scrollBody.textContent || '';
    const idxCompte = fullText.indexOf('Compte & Identité');
    const idxUrgence = fullText.indexOf('Urgence, SOS & Localisation');
    const idxApparence = fullText.indexOf('Apparence & Accessibilité');
    const idxAlertes = fullText.indexOf('Alertes & Notifications');
    const idxConfidentialite = fullText.indexOf('Confidentialité & Sécurité');
    const idxNavPosition = fullText.indexOf('Position de la barre de navigation');
    const idxApp = fullText.indexOf('Application & Données');

    expect(idxCompte).toBeGreaterThanOrEqual(0);
    expect(idxUrgence).toBeGreaterThan(idxCompte);
    expect(idxApparence).toBeGreaterThan(idxUrgence);
    expect(idxAlertes).toBeGreaterThan(idxApparence);
    expect(idxConfidentialite).toBeGreaterThan(idxAlertes);
    expect(idxNavPosition).toBeGreaterThan(idxConfidentialite);
    expect(idxApp).toBeGreaterThan(idxNavPosition);

    // Sur Android / iPhone / Tablette, la section n'est pas grisée
    const navSection = screen.getByTestId('settings-nav-position-section');
    expect(navSection.getAttribute('data-pc-disabled')).toBe('false');

    const btnBottom = screen.getByTestId('settings-nav-pos-bottom') as HTMLButtonElement;
    const btnTop = screen.getByTestId('settings-nav-pos-top') as HTMLButtonElement;
    const btnFixed = screen.getByTestId('settings-nav-style-fixed') as HTMLButtonElement;
    const btnFloating = screen.getByTestId('settings-nav-style-floating') as HTMLButtonElement;
    expect(btnBottom.disabled).toBe(false);
    expect(btnTop.disabled).toBe(false);
    expect(btnFixed.disabled).toBe(false);
    expect(btnFloating.disabled).toBe(false);

    fireEvent.click(btnTop);
    expect(window.localStorage.getItem('afrisos_appconfig_navigation_v2')).toBe('top');

    fireEvent.click(btnBottom);
    expect(window.localStorage.getItem('afrisos_appconfig_navigation_v2')).toBe('bottom');

    fireEvent.click(btnFloating);
    expect(window.localStorage.getItem('afrisos_appconfig_navigation_style_v1')).toBe('floating');

    fireEvent.click(btnFixed);
    expect(window.localStorage.getItem('afrisos_appconfig_navigation_style_v1')).toBe('fixed');

    // Test sur Tablette (768x1024) -> reste fonctionnel
    setViewport(768, 1024);
    expect(navSection.getAttribute('data-pc-disabled')).toBe('false');
    expect(btnFloating.disabled).toBe(false);
    unmount();
  });

  it('grise et désactive les paramètres de la barre de navigation lorsqu’on est en mode PC (1280x800)', () => {
    window.localStorage.setItem('afrisos_appconfig_navigation_v2', 'bottom');
    window.localStorage.setItem('afrisos_appconfig_navigation_style_v1', 'fixed');
    setViewport(1280, 800);

    const { unmount } = render(
      <SettingsView
        user={{
          id: 'citizen-1',
          name: 'Citoyen Test',
          email: 'citoyen@example.com',
          role: 'SENTINEL',
          trustScore: 80
        } as any}
        selectedCity={IVORIAN_COMMUNES_AND_CITIES[0]}
        theme="dark"
        onSelectTheme={vi.fn()}
        textSize={'default' as any}
        onSelectTextSize={vi.fn()}
        fontFamily="inter"
        onSelectFontFamily={vi.fn()}
        onBack={vi.fn()}
      />
    );

    const navSection = screen.getByTestId('settings-nav-position-section');
    expect(navSection.getAttribute('data-pc-disabled')).toBe('true');
    expect(navSection.className).toContain('opacity-50');
    expect(screen.getByTestId('settings-nav-pc-disabled-notice')).toBeTruthy();

    const btnBottom = screen.getByTestId('settings-nav-pos-bottom') as HTMLButtonElement;
    const btnTop = screen.getByTestId('settings-nav-pos-top') as HTMLButtonElement;
    const btnFixed = screen.getByTestId('settings-nav-style-fixed') as HTMLButtonElement;
    const btnFloating = screen.getByTestId('settings-nav-style-floating') as HTMLButtonElement;

    expect(btnBottom.disabled).toBe(true);
    expect(btnTop.disabled).toBe(true);
    expect(btnFixed.disabled).toBe(true);
    expect(btnFloating.disabled).toBe(true);

    // Clic ignoré en mode PC
    fireEvent.click(btnTop);
    expect(window.localStorage.getItem('afrisos_appconfig_navigation_v2')).toBe('bottom');
    fireEvent.click(btnFloating);
    expect(window.localStorage.getItem('afrisos_appconfig_navigation_style_v1')).toBe('fixed');
    unmount();
  });
});
