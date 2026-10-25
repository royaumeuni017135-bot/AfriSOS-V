import React from 'react';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { UserAvatar } from '../shared/UserAvatar';
import { SentinelleUser } from '../../types';

describe('Unified UserAvatar Rendering Across Header, DesktopSidebar & Profile', () => {
  // Profil 1 : Fondateur avec photo personnalisée
  const founderUser: SentinelleUser = {
    id: 'founder_1',
    name: 'Raphaël Kouamé',
    pseudo: 'raphael_k',
    email: 'raphael@afrisos.com',
    role: 'FOUNDER',
    displayRole: 'FOUNDER',
    level: 'Héros AfriSOS',
    badgeTitle: 'Fondateur AfriSOS',
    avatar: 'https://afrisos.com/photos/raphael_hq.jpg',
    publicAvatar: 'https://afrisos.com/photos/raphael_hq.jpg',
    city: 'Abidjan',
    district: 'Cocody',
    points: 1000,
    trustScore: 100,
    totalReports: 50,
    totalConfirmations: 200,
    usefulIncidentsCount: 50,
    isOfficialNeighborhoodSentinelle: true,
    badges: []
  };

  // Profil 2 : Citoyen avec photo Google
  const citizenWithGooglePhoto: SentinelleUser = {
    id: 'citizen_google_2',
    name: 'Sarah Touré',
    pseudo: 'sarah_t',
    email: 'sarah.toure@gmail.com',
    role: 'USER',
    level: 'Observateur',
    badgeTitle: 'Citoyen',
    avatar: '',
    photoURL: 'https://lh3.googleusercontent.com/a/ACg8ocTestPhotoSarah',
    publicAvatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=Veilleur-999',
    city: 'Abidjan',
    points: 80,
    trustScore: 90,
    totalReports: 2,
    totalConfirmations: 10,
    usefulIncidentsCount: 2,
    isOfficialNeighborhoodSentinelle: false,
    badges: []
  } as any;

  // Profil 3 : Citoyen avec avatar simple (sans photo, sans Google)
  const citizenSimpleUser: SentinelleUser = {
    id: 'citizen_simple_3',
    name: 'Raphaël N’Dri',
    pseudo: 'raphael_ndri',
    email: 'raphael.ndri@example.com',
    role: 'USER',
    level: 'Observateur',
    badgeTitle: 'Citoyen',
    avatar: '',
    photoURL: '',
    publicAvatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=Veilleur-600-474',
    city: 'Abidjan',
    points: 10,
    trustScore: 50,
    totalReports: 0,
    totalConfirmations: 0,
    usefulIncidentsCount: 0,
    isOfficialNeighborhoodSentinelle: false,
    badges: []
  } as any;

  it('1. Cas Fondateur : Header, DesktopSidebar et Profile rendent exactement la même image', () => {
    // Header render pattern
    const headerRender = render(
      <UserAvatar
        user={founderUser}
        src={founderUser.avatar}
        name={founderUser.name}
        size={28}
      />
    );
    const headerImg = headerRender.container.querySelector('img');
    expect(headerImg).not.toBeNull();
    expect(headerImg?.getAttribute('src')).toBe('https://afrisos.com/photos/raphael_hq.jpg');

    // DesktopSidebar render pattern
    const sidebarRender = render(
      <UserAvatar
        user={founderUser}
        src={founderUser.avatar}
        name={founderUser.name}
        size={36}
      />
    );
    const sidebarImg = sidebarRender.container.querySelector('img');
    expect(sidebarImg).not.toBeNull();
    expect(sidebarImg?.getAttribute('src')).toBe('https://afrisos.com/photos/raphael_hq.jpg');

    // ProfileView render pattern
    const profileRender = render(
      <UserAvatar
        user={founderUser}
        src={founderUser.avatar}
        name={founderUser.name}
        size={72}
      />
    );
    const profileImg = profileRender.container.querySelector('img');
    expect(profileImg).not.toBeNull();
    expect(profileImg?.getAttribute('src')).toBe('https://afrisos.com/photos/raphael_hq.jpg');

    // Identité stricte des sources
    expect(headerImg?.getAttribute('src')).toBe(sidebarImg?.getAttribute('src'));
    expect(sidebarImg?.getAttribute('src')).toBe(profileImg?.getAttribute('src'));
  });

  it('2. Cas Citoyen avec photo Google : Header, DesktopSidebar et Profile rendent la même photo Google', () => {
    // Header render pattern
    const headerRender = render(
      <UserAvatar
        user={citizenWithGooglePhoto}
        src={citizenWithGooglePhoto.avatar}
        name={citizenWithGooglePhoto.name}
        size={28}
      />
    );
    const headerImg = headerRender.container.querySelector('img');
    expect(headerImg).not.toBeNull();
    expect(headerImg?.getAttribute('src')).toBe('https://lh3.googleusercontent.com/a/ACg8ocTestPhotoSarah');

    // DesktopSidebar render pattern
    const sidebarRender = render(
      <UserAvatar
        user={citizenWithGooglePhoto}
        src={citizenWithGooglePhoto.avatar}
        name={citizenWithGooglePhoto.name}
        size={36}
      />
    );
    const sidebarImg = sidebarRender.container.querySelector('img');
    expect(sidebarImg).not.toBeNull();
    expect(sidebarImg?.getAttribute('src')).toBe('https://lh3.googleusercontent.com/a/ACg8ocTestPhotoSarah');

    // ProfileView render pattern
    const profileRender = render(
      <UserAvatar
        user={citizenWithGooglePhoto}
        src={citizenWithGooglePhoto.avatar}
        name={citizenWithGooglePhoto.name}
        size={72}
      />
    );
    const profileImg = profileRender.container.querySelector('img');
    expect(profileImg).not.toBeNull();
    expect(profileImg?.getAttribute('src')).toBe('https://lh3.googleusercontent.com/a/ACg8ocTestPhotoSarah');

    // Identité stricte
    expect(headerImg?.getAttribute('src')).toBe(sidebarImg?.getAttribute('src'));
    expect(sidebarImg?.getAttribute('src')).toBe(profileImg?.getAttribute('src'));
  });

  it('3. Cas Citoyen sans photo : Header, DesktopSidebar et Profile affichent tous la même initiale sur pastille', () => {
    // Header render pattern
    const headerRender = render(
      <UserAvatar
        user={citizenSimpleUser}
        src={citizenSimpleUser.avatar}
        name={citizenSimpleUser.name}
        size={28}
      />
    );
    expect(headerRender.container.querySelector('img')).toBeNull();
    expect(headerRender.container.querySelector('span')?.textContent?.trim()).toBe('R');

    // DesktopSidebar render pattern
    const sidebarRender = render(
      <UserAvatar
        user={citizenSimpleUser}
        src={citizenSimpleUser.avatar}
        name={citizenSimpleUser.name}
        size={36}
      />
    );
    expect(sidebarRender.container.querySelector('img')).toBeNull();
    expect(sidebarRender.container.querySelector('span')?.textContent?.trim()).toBe('R');

    // ProfileView render pattern
    const profileRender = render(
      <UserAvatar
        user={citizenSimpleUser}
        src={citizenSimpleUser.avatar}
        name={citizenSimpleUser.name}
        size={72}
      />
    );
    expect(profileRender.container.querySelector('img')).toBeNull();
    expect(profileRender.container.querySelector('span')?.textContent?.trim()).toBe('R');

    // Identité stricte du rendu textuel (initiale)
    expect(headerRender.container.querySelector('span')?.textContent?.trim()).toBe(sidebarRender.container.querySelector('span')?.textContent?.trim());
    expect(sidebarRender.container.querySelector('span')?.textContent?.trim()).toBe(profileRender.container.querySelector('span')?.textContent?.trim());
  });
});
