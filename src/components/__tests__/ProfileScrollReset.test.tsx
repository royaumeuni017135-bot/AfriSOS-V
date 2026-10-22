import React, { useState, useLayoutEffect, useRef } from 'react';
import { render, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ViewScrollContainer, resetViewScrollPosition, getSavedScrollPosition } from '../Navigation/ViewScrollContainer';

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

  it('preserves saved scroll position for other views (e.g., feed, notifications)', () => {
    const { rerender } = render(
      <ViewScrollContainer viewKey="feed" isActive={true}>
        <div>Fil Communautaire</div>
      </ViewScrollContainer>
    );

    const feedContainer = document.getElementById('view-scroll-container-feed') as HTMLDivElement;
    feedContainer.scrollTop = 350;
    fireEvent.scroll(feedContainer, { target: { scrollTop: 350 } });
    expect(getSavedScrollPosition('feed')).toBe(350);

    // Switch away and back
    rerender(
      <ViewScrollContainer viewKey="feed" isActive={false}>
        <div>Fil Communautaire</div>
      </ViewScrollContainer>
    );
    expect(getSavedScrollPosition('feed')).toBe(350);
  });
});
