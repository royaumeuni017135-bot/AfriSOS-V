import { describe, it, expect, beforeEach } from 'vitest';
import { PublicationService } from '../services/PublicationService';
import { Incident, SentinelleUser } from '../types';

describe('Publication Feed Media Display Verification', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  const mockUser: SentinelleUser = {
    id: 'user_bench_123',
    name: 'Citoyen Test',
    email: 'citoyen@afrisos.test',
    avatar: 'https://example.com/avatar.jpg',
    city: 'Abidjan',
    district: 'Cocody',
    role: 'USER',
    trustScore: 85,
    level: 'Sentinelle',
    badgeTitle: 'Sentinelle Active',
    totalReports: 5,
    totalConfirmations: 2,
    usefulIncidentsCount: 3,
    isOfficialNeighborhoodSentinelle: false,
    points: 120,
    badges: []
  };

  it('should include report with 1 photo in unified publications and preserve photo url', () => {
    const inc1Photo: Incident = {
      id: 'inc_citoyen_1photo_1',
      title: 'Inondation Palmeraie',
      description: 'Voie inondée devant la pharmacie',
      type: 'inondation',
      severity: 'eleve',
      location: { city: 'Abidjan', district: 'Cocody', addressName: 'Palmeraie', lat: 5.35, lng: -3.98 },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
      confidenceStatus: 'en_verification',
      confirmationsCount: 1,
      contestationsCount: 0,
      authorId: 'user_bench_123',
      authorName: 'Citoyen Test',
      authorLevel: 'Sentinelle',
      photos: [{ type: 'PHOTO', url: 'https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/images/photo1.jpg' }],
      media: [{ type: 'PHOTO', url: 'https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/images/photo1.jpg' }],
      mediaUrl: 'https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/images/photo1.jpg',
      mediaType: 'PHOTO'
    };

    const feed = PublicationService.getUnifiedPublications(mockUser, null, [inc1Photo]);
    expect(feed.length).toBeGreaterThanOrEqual(1);

    const pub = feed.find(p => p.id === 'inc_citoyen_1photo_1');
    expect(pub).toBeDefined();
    expect(pub?.mediaUrl).toBe('https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/images/photo1.jpg');
    expect(pub?.mediaType).toBe('PHOTO');
    expect(pub?.media?.length).toBe(1);
  });

  it('should include report with 3 photos in unified publications and preserve all 3 photo urls', () => {
    const photos = [
      { type: 'PHOTO' as const, url: 'https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/images/p1.jpg' },
      { type: 'PHOTO' as const, url: 'https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/images/p2.jpg' },
      { type: 'PHOTO' as const, url: 'https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/images/p3.jpg' }
    ];

    const inc3Photos: Incident = {
      id: 'inc_citoyen_3photos_1',
      title: 'Accident Riviera 3',
      description: 'Collision 3 véhicules',
      type: 'accident',
      severity: 'critique',
      location: { city: 'Abidjan', district: 'Cocody', addressName: 'Riviera 3', lat: 5.36, lng: -3.97 },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
      confidenceStatus: 'en_verification',
      confirmationsCount: 1,
      contestationsCount: 0,
      authorId: 'user_bench_123',
      authorName: 'Citoyen Test',
      authorLevel: 'Sentinelle',
      photos,
      media: photos,
      mediaUrl: photos[0].url,
      mediaType: 'PHOTO'
    };

    const feed = PublicationService.getUnifiedPublications(mockUser, null, [inc3Photos]);
    const pub = feed.find(p => p.id === 'inc_citoyen_3photos_1');

    expect(pub).toBeDefined();
    expect(pub?.mediaUrl).toBe('https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/images/p1.jpg');
    expect(pub?.media?.length).toBe(3);
    expect(pub?.media?.[1].url).toBe('https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/images/p2.jpg');
    expect(pub?.media?.[2].url).toBe('https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/images/p3.jpg');
  });

  it('should include text-only reports in unified publications without dropping them', () => {
    const incTextOnly: Incident = {
      id: 'inc_citoyen_text_1',
      title: 'Ralentissement Autoroute du Nord',
      description: 'Forte affluence au poste de péage',
      type: 'route_bloquee',
      severity: 'faible',
      location: { city: 'Abidjan', district: 'Yopougon', addressName: 'Péage', lat: 5.33, lng: -4.05 },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
      confidenceStatus: 'en_verification',
      confirmationsCount: 1,
      contestationsCount: 0,
      authorId: 'user_bench_123',
      authorName: 'Citoyen Test',
      authorLevel: 'Sentinelle',
      mediaType: 'TEXT'
    };

    const feed = PublicationService.getUnifiedPublications(mockUser, null, [incTextOnly]);
    const pub = feed.find(p => p.id === 'inc_citoyen_text_1');

    expect(pub).toBeDefined();
    expect(pub?.mediaType).toBe('TEXT');
  });

  it('should include photo + video report in unified publications with both media items preserved', () => {
    const media = [
      { type: 'PHOTO' as const, url: 'https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/images/photo.jpg' },
      { type: 'VIDEO' as const, url: 'https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/videos/video.mp4', posterUrl: 'https://pub-42f45a0e807a400c9509f46580d492f1.r2.dev/reports/videos/poster.jpg' }
    ];

    const incPhotoVideo: Incident = {
      id: 'inc_citoyen_photovideo_1',
      title: 'Incendie Marché Adjamé',
      description: 'Départ de feu magasin de tissus',
      type: 'incendie',
      severity: 'critique',
      location: { city: 'Abidjan', district: 'Adjame', addressName: 'Marché', lat: 5.36, lng: -4.02 },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
      confidenceStatus: 'en_verification',
      confirmationsCount: 1,
      contestationsCount: 0,
      authorId: 'user_bench_123',
      authorName: 'Citoyen Test',
      authorLevel: 'Sentinelle',
      photos: [{ type: 'PHOTO', url: media[0].url }],
      media,
      mediaUrl: media[0].url,
      mediaType: 'PHOTO',
      posterUrl: media[1].posterUrl
    };

    const feed = PublicationService.getUnifiedPublications(mockUser, null, [incPhotoVideo]);
    const pub = feed.find(p => p.id === 'inc_citoyen_photovideo_1');

    expect(pub).toBeDefined();
    expect(pub?.media?.length).toBe(2);
    expect(pub?.media?.[0].type).toBe('PHOTO');
    expect(pub?.media?.[1].type).toBe('VIDEO');
  });

  it('should strictly exclude empty documents (no text and no media) from the unified feed', () => {
    // Cas 1 : Incident sans titre, sans description et sans média (stub)
    const emptyIncident: Incident = {
      id: 'inc_empty_stub_1',
      title: '',
      description: '',
      type: 'autre',
      severity: 'faible',
      location: { city: 'Abidjan', district: 'Cocody', addressName: 'Cocody', lat: 5.35, lng: -3.98 },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
      confidenceStatus: 'en_verification',
      confirmationsCount: 0,
      contestationsCount: 0,
      authorId: 'user_bench_123',
      authorName: 'Citoyen Test',
      authorLevel: 'Sentinelle'
    };

    // Cas 2 : Imitation des 6 documents Firestore sans média (inc_1790437637884, inc_1791188408137...)
    const stubLikeOnlyIncident: Incident = {
      id: 'inc_1791188408137',
      title: '',
      description: '',
      type: 'autre',
      severity: 'faible',
      location: { city: 'Abidjan', district: 'Cocody', addressName: 'Cocody', lat: 5.35, lng: -3.98 },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
      confidenceStatus: 'en_verification',
      confirmationsCount: 1,
      contestationsCount: 0,
      authorId: 'user_bench_123',
      authorName: 'Citoyen Test',
      authorLevel: 'Sentinelle'
    };

    const feed = PublicationService.getUnifiedPublications(mockUser, null, [emptyIncident, stubLikeOnlyIncident]);
    const foundEmpty = feed.find(p => p.id === 'inc_empty_stub_1' || p.id === 'inc_1791188408137');

    expect(foundEmpty).toBeUndefined();
    expect(feed.filter(p => !p.caption?.trim() && !p.mediaUrl && (!p.media || p.media.length === 0)).length).toBe(0);
  });
});

