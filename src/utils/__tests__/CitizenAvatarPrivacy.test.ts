import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import {
  getSafePublicAvatar,
  isFounderOrCofounder,
  DEFAULT_NEUTRAL_PUBLIC_AVATAR,
} from '../publicIdentity';
import { PublicationRepository } from '../../repositories/PublicationRepository';
import { IncidentRepository } from '../../repositories/IncidentRepository';
import { UserRepository } from '../../repositories/UserRepository';
import { useLiveAvatar, invalidateLiveAvatarCache } from '../../hooks/useLiveAvatar';
import { CitizenPublication, Incident } from '../../types';

describe('Citizen Avatar Privacy & Founder Avatar Harmonization', () => {
  const CITIZEN_ID = 'usr_citizen_regular_999';
  const GALLERY_PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/citizenGalleryPhoto';
  const CUSTOM_LATEST_AVATAR = 'https://pub-r2.cloudflarestorage.com/custom-citizen-photo.jpg';
  const GOOGLE_PHOTO = 'https://lh3.googleusercontent.com/a/ACg8ocCitizenGooglePhoto=s96-c';

  const FOUNDER_ID = 'kdeTDfUnE9PlbxzXAA4o5d4gcVw2';
  const FOUNDER_R2_PHOTO = 'https://afrisos.online/api/storage/media?key=publications%2Fimages%2Ffounder-profile.jpg';

  beforeEach(() => {
    localStorage.clear();
    invalidateLiveAvatarCache();
  });

  it('CITOYEN (ni fondateur ni cofondateur) avec photo galerie et avatar le plus récent personnalisé affiche l’avatar neutre sur tous ses anciens et nouveaux documents', () => {
    // 1. Le citoyen a une photo de galerie enregistrée localement
    UserRepository.save({
      id: CITIZEN_ID,
      role: 'USER',
      name: 'Kouamé Citoyen',
      pseudo: 'kouame_citoyen',
      publicPseudo: 'Veilleur-842-119',
      email: 'citoyen.ordinaire@gmail.com',
      avatar: GALLERY_PHOTO,
      publicAvatar: GALLERY_PHOTO,
      city: 'Abidjan',
      district: 'Cocody',
      level: 'Sentinelle',
      badgeTitle: 'Membre AfriSOS',
      points: 120,
      trustScore: 70,
      totalReports: 3,
      totalConfirmations: 5,
      usefulIncidentsCount: 2,
      badges: [],
      emergencyContacts: [],
    } as any);

    expect(isFounderOrCofounder(CITIZEN_ID)).toBe(false);
    expect(isFounderOrCofounder(UserRepository.get())).toBe(false);

    // 2. Anciennes publications (il y a 19j et 16j avec photo Google / galerie) + nouvelle publication avec avatar personnalisé
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const citizenPublications: CitizenPublication[] = [
      {
        id: 'pub_citizen_new',
        authorId: CITIZEN_ID,
        authorName: 'Veilleur-842-119',
        authorAvatar: CUSTOM_LATEST_AVATAR,
        caption: 'Nouvelle publication citoyenne',
        mediaUrl: 'https://afrisos.online/api/storage/media?key=publications/images/post1.jpg',
        mediaType: 'PHOTO',
        createdAt: new Date(now - 1 * dayMs).toISOString(),
        likesCount: 0,
        likedBy: [],
        commentsCount: 0,
        comments: [],
        location: { lat: 5.35, lng: -3.98, city: 'Abidjan', district: 'Cocody', addressName: 'Cocody' },
      } as any,
      {
        id: 'pub_citizen_16d',
        authorId: CITIZEN_ID,
        authorName: 'Veilleur-842-119',
        authorAvatar: GALLERY_PHOTO,
        caption: 'Publication citoyenne il y a 16 jours',
        mediaUrl: 'https://afrisos.online/api/storage/media?key=publications/images/post2.jpg',
        mediaType: 'PHOTO',
        createdAt: new Date(now - 16 * dayMs).toISOString(),
        likesCount: 0,
        likedBy: [],
        commentsCount: 0,
        comments: [],
        location: { lat: 5.35, lng: -3.98, city: 'Abidjan', district: 'Cocody', addressName: 'Cocody' },
      } as any,
      {
        id: 'pub_citizen_19d',
        authorId: CITIZEN_ID,
        authorName: 'Veilleur-842-119',
        authorAvatar: GOOGLE_PHOTO,
        caption: 'Publication citoyenne il y a 19 jours',
        mediaUrl: 'https://afrisos.online/api/storage/media?key=publications/images/post3.jpg',
        mediaType: 'PHOTO',
        createdAt: new Date(now - 19 * dayMs).toISOString(),
        likesCount: 0,
        likedBy: [],
        commentsCount: 0,
        comments: [],
        location: { lat: 5.35, lng: -3.98, city: 'Abidjan', district: 'Cocody', addressName: 'Cocody' },
      } as any,
    ];

    const normalizedPubs = PublicationRepository.normalizeAuthorAvatars(citizenPublications);
    expect(normalizedPubs).toHaveLength(3);
    for (const pub of normalizedPubs) {
      expect(pub.authorAvatar).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
      expect(pub.authorAvatar).not.toBe(GALLERY_PHOTO);
      expect(pub.authorAvatar).not.toBe(CUSTOM_LATEST_AVATAR);
      expect(pub.authorAvatar).not.toBe(GOOGLE_PHOTO);
    }

    // 3. Anciens et nouveaux signalements (incidents) du citoyen
    const citizenIncidents: Incident[] = [
      {
        id: 'inc_citizen_new',
        authorId: CITIZEN_ID,
        authorName: 'Veilleur-842-119',
        authorAvatar: CUSTOM_LATEST_AVATAR,
        title: 'Feu tricolore en panne',
        description: 'Carrefour La Vie',
        type: 'Autre',
        severity: 'Modérée',
        createdAt: new Date(now - 1 * dayMs).toISOString(),
        location: { lat: 5.35, lng: -3.98, city: 'Abidjan', district: 'Cocody', addressName: 'Cocody' },
        confirmationsCount: 0,
        contestationsCount: 0,
      } as any,
      {
        id: 'inc_citizen_old',
        authorId: CITIZEN_ID,
        authorName: 'Veilleur-842-119',
        authorAvatar: GALLERY_PHOTO,
        title: 'Route bloquée',
        description: 'Riviera 2',
        type: 'Circulation',
        severity: 'Modérée',
        createdAt: new Date(now - 19 * dayMs).toISOString(),
        location: { lat: 5.35, lng: -3.98, city: 'Abidjan', district: 'Cocody', addressName: 'Cocody' },
        confirmationsCount: 0,
        contestationsCount: 0,
      } as any,
    ];

    const normalizedIncs = IncidentRepository.normalizeAuthorAvatars(citizenIncidents);
    expect(normalizedIncs).toHaveLength(2);
    for (const inc of normalizedIncs) {
      expect(inc.authorAvatar).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
    }

    // 4. getLatestAuthorAvatar, getSafePublicAvatar et useLiveAvatar pour le citoyen
    expect(PublicationRepository.getLatestAuthorAvatar(CITIZEN_ID)).toBeUndefined();
    expect(getSafePublicAvatar(GALLERY_PHOTO)).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
    expect(getSafePublicAvatar(GOOGLE_PHOTO)).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
    expect(getSafePublicAvatar(CUSTOM_LATEST_AVATAR)).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
    expect(getSafePublicAvatar({ id: CITIZEN_ID, avatar: GALLERY_PHOTO, photoURL: GOOGLE_PHOTO }, CUSTOM_LATEST_AVATAR)).toBe(
      DEFAULT_NEUTRAL_PUBLIC_AVATAR
    );

    const { result } = renderHook(() => useLiveAvatar(CITIZEN_ID, CUSTOM_LATEST_AVATAR));
    expect(result.current.avatar).toBe(DEFAULT_NEUTRAL_PUBLIC_AVATAR);
  });

  it('FONDATEUR / COFONDATEUR propage bien sa photo officielle R2 sur ses anciennes et nouvelles publications', () => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const founderPublications: CitizenPublication[] = [
      {
        id: 'pub_founder_recent',
        authorId: FOUNDER_ID,
        authorName: 'Afriland First Bank Officiel',
        authorRole: 'FOUNDER',
        authorAvatar: FOUNDER_R2_PHOTO,
        caption: 'Publication récente du fondateur',
        mediaUrl: 'https://afrisos.online/api/storage/media?key=publications/images/f1.jpg',
        mediaType: 'PHOTO',
        createdAt: new Date(now - 1 * dayMs).toISOString(),
        likesCount: 0,
        likedBy: [],
        commentsCount: 0,
        comments: [],
        location: { lat: 5.35, lng: -3.98, city: 'Abidjan', district: 'Plateau', addressName: 'Plateau' },
      } as any,
      {
        id: 'pub_founder_19d',
        authorId: FOUNDER_ID,
        authorName: 'Afriland First Bank Officiel',
        authorRole: 'FOUNDER',
        authorAvatar: GOOGLE_PHOTO,
        caption: 'Ancienne publication il y a 19 jours',
        mediaUrl: 'https://afrisos.online/api/storage/media?key=publications/images/f2.jpg',
        mediaType: 'PHOTO',
        createdAt: new Date(now - 19 * dayMs).toISOString(),
        likesCount: 0,
        likedBy: [],
        commentsCount: 0,
        comments: [],
        location: { lat: 5.35, lng: -3.98, city: 'Abidjan', district: 'Plateau', addressName: 'Plateau' },
      } as any,
    ];

    const normalizedFounderPubs = PublicationRepository.normalizeAuthorAvatars(founderPublications);
    expect(normalizedFounderPubs[0].authorAvatar).toBe(FOUNDER_R2_PHOTO);
    expect(normalizedFounderPubs[1].authorAvatar).toBe(FOUNDER_R2_PHOTO);
  });
});
