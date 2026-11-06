import React, { useState, useLayoutEffect, useRef } from 'react';
import { render, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ViewScrollContainer, resetViewScrollPosition, getSavedScrollPosition } from '../Navigation/ViewScrollContainer';
import { PageContainer, resetPageScrollPosition } from '../Navigation/PageContainer';

const MockProfileWithEditTransition: React.FC = () => {
  const [viewingEditProfile, setViewingEditProfile] = useState(false);
  const prevViewingEditProfileRef = useRef(viewingEditProfile);

  useLayoutEffect(() => {
    if (prevViewingEditProfileRef.current !== viewingEditProfile) {
      prevViewingEditProfileRef.current = viewingEditProfile;
      resetViewScrollPosition('profile');
    }
  }, [viewingEditProfile]);

  return (
    <ViewScrollContainer viewKey="profile" isActive={true}>
      {viewingEditProfile ? (
        <div data-testid="edit-profile-screen">
          <h1>Modifier mon profil</h1>
          <button
            data-testid="btn-return-to-profile"
            onClick={() => setViewingEditProfile(false)}
          >
            Retour au profil
          </button>
        </div>
      ) : (
        <div data-testid="profile-main-screen">
          <h1>Mon Profil Citoyen</h1>
          <button
            data-testid="btn-open-edit-profile"
            onClick={() => setViewingEditProfile(true)}
          >
            Modifier le profil
          </button>
        </div>
      )}
    </ViewScrollContainer>
  );
};

describe('ProfileView <-> Edit Profile Scroll Isolation', () => {
  it('resets scrollTop to 0 when entering Edit Profile after scrolling in Profile, and resets scrollTop to 0 when returning to Profile after scrolling in Edit Profile', () => {
    render(<MockProfileWithEditTransition />);

    const scrollContainer = document.getElementById('view-scroll-container-profile') as HTMLDivElement;
    expect(scrollContainer).toBeTruthy();

    // 1. Scroll down on Profile view (e.g. scrollTop = 420)
    scrollContainer.scrollTop = 420;
    fireEvent.scroll(scrollContainer, { target: { scrollTop: 420 } });
    expect(scrollContainer.scrollTop).toBe(420);
    expect(getSavedScrollPosition('profile')).toBe(420);

    // 2. Open Edit Profile ("Modifier le profil") -> must be at top (scrollTop = 0)
    fireEvent.click(screen.getByTestId('btn-open-edit-profile'));
    expect(screen.getByTestId('edit-profile-screen')).toBeTruthy();
    expect(scrollContainer.scrollTop).toBe(0);
    expect(getSavedScrollPosition('profile')).toBe(0);

    // 3. Scroll down inside Edit Profile (e.g. scrollTop = 680)
    scrollContainer.scrollTop = 680;
    fireEvent.scroll(scrollContainer, { target: { scrollTop: 680 } });
    expect(scrollContainer.scrollTop).toBe(680);
    expect(getSavedScrollPosition('profile')).toBe(680);

    // 4. Return to Profile -> must be at top (scrollTop = 0)
    fireEvent.click(screen.getByTestId('btn-return-to-profile'));
    expect(screen.getByTestId('profile-main-screen')).toBeTruthy();
    expect(scrollContainer.scrollTop).toBe(0);
    expect(getSavedScrollPosition('profile')).toBe(0);
  });

  it('resets scroll position to 0 by default when switching away and back to a view', () => {
    const { rerender } = render(
      <ViewScrollContainer viewKey="explore" isActive={true}>
        <div>Explorer</div>
      </ViewScrollContainer>
    );

    const exploreContainer = document.getElementById('view-scroll-container-explore') as HTMLDivElement;
    exploreContainer.scrollTop = 350;
    fireEvent.scroll(exploreContainer, { target: { scrollTop: 350 } });

    // Switch away
    rerender(
      <ViewScrollContainer viewKey="explore" isActive={false}>
        <div>Explorer</div>
      </ViewScrollContainer>
    );

    // Switch back without preserveScroll (default: returns to top 0)
    rerender(
      <ViewScrollContainer viewKey="explore" isActive={true}>
        <div>Explorer</div>
      </ViewScrollContainer>
    );
    expect(exploreContainer.scrollTop).toBe(0);
    expect(getSavedScrollPosition('explore')).toBe(0);
  });

  it('preserves saved scroll position when preserveScroll={true} (returning from detail)', () => {
    const { rerender } = render(
      <ViewScrollContainer viewKey="home" isActive={true} preserveScroll={true}>
        <div>Fil d accueil</div>
      </ViewScrollContainer>
    );

    const homeContainer = document.getElementById('view-scroll-container-home') as HTMLDivElement;
    homeContainer.scrollTop = 500;
    fireEvent.scroll(homeContainer, { target: { scrollTop: 500 } });
    expect(getSavedScrollPosition('home')).toBe(500);

    // Switch away (opened detail)
    rerender(
      <ViewScrollContainer viewKey="home" isActive={false} preserveScroll={true}>
        <div>Fil d accueil</div>
      </ViewScrollContainer>
    );

    // Switch back with preserveScroll={true} (returning from detail)
    rerender(
      <ViewScrollContainer viewKey="home" isActive={true} preserveScroll={true}>
        <div>Fil d accueil</div>
      </ViewScrollContainer>
    );
    expect(homeContainer.scrollTop).toBe(500);
    expect(getSavedScrollPosition('home')).toBe(500);
  });
});

describe('PageContainer Scroll Behavior', () => {
  it('resets scroll to 0 when returning after view change and resetPageScrollPosition clears stored offset', () => {
    const { rerender } = render(
      <PageContainer restoreScrollKey="wallet-test" preserveScroll={true}>
        <div>Contenu Portefeuille</div>
      </PageContainer>
    );

    const container = document.getElementById('page-container-wallet-test') as HTMLElement;
    expect(container).toBeTruthy();

    // Scroll down inside PageContainer with preserveScroll={true}
    container.scrollTop = 450;
    fireEvent.scroll(container);
    expect(sessionStorage.getItem('scroll_wallet-test')).toBe('450');

    // Navigating away / view change triggers resetPageScrollPosition
    resetPageScrollPosition('wallet-test');
    expect(sessionStorage.getItem('scroll_wallet-test')).toBeNull();

    // When remounting/returning to the page without preserveScroll (default false: returns to top 0)
    rerender(
      <PageContainer restoreScrollKey="wallet-test" preserveScroll={false}>
        <div>Contenu Portefeuille Rechargé</div>
      </PageContainer>
    );
    expect(container.scrollTop).toBe(0);
  });
});
