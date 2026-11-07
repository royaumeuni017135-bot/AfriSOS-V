/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { FeedCard, CLIENT_VIDEO_POSTER_CACHE, FAILED_CLIENT_VIDEO_POSTER_URLS, generateClientVideoPoster } from '../shared/FeedCard';
import { CitizenPublication, SentinelleUser } from '../../types';
import { MediaUploadService } from '../../services/MediaUploadService';

vi.mock('../../hooks/useLiveAvatar', () => ({
  useLiveAvatar: (_userId?: string, fallback?: string) => fallback || ''
}));

vi.mock('../../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    isModuleVisible: () => false,
    getModuleStatus: () => 'INACTIVE'
  })
}));

const mockUser: SentinelleUser = {
  id: 'citoyen_test_user',
  name: 'Citoyen Test',
  email: 'citoyen@example.com',
  role: 'citizen',
  points: 100,
  reliabilityScore: 90,
  reportsCount: 2,
  confirmedReportsCount: 2,
  joinedAt: '2026-01-01T00:00:00.000Z'
} as any;

const createVideoPublication = (overrides?: Partial<CitizenPublication>): CitizenPublication => ({
  id: 'pub_video_test_1',
  authorId: 'author_vid_1',
  authorName: 'Sentinelle Reporter',
  authorPseudo: 'SentinelleVidéo',
  caption: 'Grand embouteillage constaté sur l\'autoroute du nord.',
  mediaType: 'VIDEO',
  mediaUrl: 'https://r2.afrisos.org/reports/videos/embouteillage.mp4',
  media: [{
    type: 'VIDEO',
    url: 'https://r2.afrisos.org/reports/videos/embouteillage.mp4'
  }],
  createdAt: new Date().toISOString(),
  status: 'PUBLISHED',
  deliveryStatus: 'sent',
  visibility: 'PUBLIC',
  likesCount: 10,
  likedBy: [],
  dislikesCount: 0,
  dislikedBy: [],
  commentsCount: 2,
  comments: [],
  reportCount: 0,
  reportedBy: [],
  location: {
    city: 'Abidjan',
    district: 'Yopougon',
    addressName: 'Gare Nord',
    lat: 5.33,
    lng: -4.05
  },
  ...overrides
}) as CitizenPublication;

describe('FeedCard — Résilience Aperçu Vidéo & Visuel de secours AfriSOS', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    CLIENT_VIDEO_POSTER_CACHE.clear();
    FAILED_CLIENT_VIDEO_POSTER_URLS.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('1. vidéo sans posterUrl → le visuel de secours soigné est affiché avec le mot « Vidéo » et le bouton lecture', () => {
    const pubWithoutPoster = createVideoPublication({
      posterUrl: undefined,
      media: [{
        type: 'VIDEO',
        url: 'https://r2.afrisos.org/reports/videos/embouteillage.mp4'
      }]
    });

    render(
      <FeedCard
        publication={pubWithoutPoster}
        currentUser={mockUser}
        isSaved={false}
        onOpenComments={vi.fn()}
        onShare={vi.fn()}
        onToggleSave={vi.fn()}
      />
    );

    // Le visuel de secours est rendu (jamais un carré noir vide)
    const fallbackVisual = screen.getByTestId(`feed-video-fallback-${pubWithoutPoster.id}`);
    expect(fallbackVisual).toBeTruthy();

    // Le mot « Vidéo » est visible
    expect(fallbackVisual.textContent).toContain('Vidéo');

    // Une icône/bouton lecture Play est présent dans le visuel de secours
    const playBtn = screen.getByRole('button', { name: /Lire la vidéo/i });
    expect(playBtn).toBeTruthy();

    // Aucune image <img> d'aperçu officiel n'est affichée
    const imgPoster = screen.queryByAltText('Aperçu vidéo');
    expect(imgPoster).toBeNull();
  });

  it('2. image d\'aperçu en erreur (onError) → bascule sur le visuel de secours avec le mot « Vidéo »', () => {
    const pubWithBrokenPoster = createVideoPublication({
      posterUrl: 'https://r2.afrisos.org/broken-poster-404.jpg',
      media: [{
        type: 'VIDEO',
        url: 'https://r2.afrisos.org/reports/videos/embouteillage.mp4',
        posterUrl: 'https://r2.afrisos.org/broken-poster-404.jpg'
      }]
    });

    render(
      <FeedCard
        publication={pubWithBrokenPoster}
        currentUser={mockUser}
        isSaved={false}
        onOpenComments={vi.fn()}
        onShare={vi.fn()}
        onToggleSave={vi.fn()}
      />
    );

    // Initialement, l'image d'aperçu est montée
    const imgPoster = screen.getByAltText('Aperçu vidéo');
    expect(imgPoster).toBeTruthy();
    expect(imgPoster.getAttribute('src')).toBe('https://r2.afrisos.org/broken-poster-404.jpg');

    // Déclencher une erreur réseau / 404 sur l'image
    act(() => {
      fireEvent.error(imgPoster);
    });

    // Le visuel de secours apparaît immédiatement
    const fallbackVisual = screen.getByTestId(`feed-video-fallback-${pubWithBrokenPoster.id}`);
    expect(fallbackVisual).toBeTruthy();
    expect(fallbackVisual.textContent).toContain('Vidéo');

    // L'image d'aperçu brisée a disparu du DOM
    expect(screen.queryByAltText('Aperçu vidéo')).toBeNull();
  });

  it('3. vidéo avec aperçu valide → affichage inchangé de la miniature et bouton lecture central', () => {
    const validPosterUrl = 'https://r2.afrisos.org/posters/poster_valide.jpg';
    const pubWithValidPoster = createVideoPublication({
      posterUrl: validPosterUrl,
      media: [{
        type: 'VIDEO',
        url: 'https://r2.afrisos.org/reports/videos/embouteillage.mp4',
        posterUrl: validPosterUrl
      }]
    });

    render(
      <FeedCard
        publication={pubWithValidPoster}
        currentUser={mockUser}
        isSaved={false}
        onOpenComments={vi.fn()}
        onShare={vi.fn()}
        onToggleSave={vi.fn()}
      />
    );

    // L'image d'aperçu est affichée
    const imgPoster = screen.getByAltText('Aperçu vidéo');
    expect(imgPoster).toBeTruthy();
    expect(imgPoster.getAttribute('src')).toBe(validPosterUrl);

    // Le visuel de secours N'EST PAS affiché
    expect(screen.queryByTestId(`feed-video-fallback-${pubWithValidPoster.id}`)).toBeNull();

    // Le bouton de lecture est accessible
    const playBtn = screen.getByRole('button', { name: /Lire la vidéo/i });
    expect(playBtn).toBeTruthy();
  });

  it('4. génération côté lecteur : mise en cache mémoire de session et timeout de 5s', async () => {
    const videoUrl = 'https://r2.afrisos.org/videos/client_gen_test.mp4';
    
    // Si déjà dans le cache, renvoie immédiatement sans re-télécharger
    CLIENT_VIDEO_POSTER_CACHE.set(videoUrl, 'data:image/jpeg;base64,fakecachedposter');
    const cached = await generateClientVideoPoster(videoUrl);
    expect(cached).toBe('data:image/jpeg;base64,fakecachedposter');

    // Pour une URL inconnue qui ne répond pas, timeout strict de 5s
    vi.useFakeTimers();
    CLIENT_VIDEO_POSTER_CACHE.clear();
    const uncachedUrl = 'https://r2.afrisos.org/videos/uncached_timeout.mp4';
    const genPromise = generateClientVideoPoster(uncachedUrl);

    await vi.advanceTimersByTimeAsync(5100);
    const result = await genPromise;
    expect(result).toBeNull();
    expect(FAILED_CLIENT_VIDEO_POSTER_URLS.has(uncachedUrl)).toBe(true);
  });

  it('5. MediaUploadService : réessaie à 1.0s si la tentative à 0.5s échoue', async () => {
    const extractSpy = vi.spyOn(MediaUploadService as any, 'extractPosterAtTime')
      .mockResolvedValueOnce(undefined) // 1ère tentative échoue (0.5s)
      .mockResolvedValueOnce(new Blob(['poster-data'], { type: 'image/jpeg' })); // 2ème tentative réussit (1.0s)

    const fakeVideoFile = new File(['fake-video-bytes'], 'test_video.mp4', { type: 'video/mp4' });
    const posterBlob = await (MediaUploadService as any).generateVideoPosterBlob(fakeVideoFile);

    expect(extractSpy).toHaveBeenCalledTimes(2);
    expect(extractSpy).toHaveBeenNthCalledWith(1, fakeVideoFile, 0.5);
    expect(extractSpy).toHaveBeenNthCalledWith(2, fakeVideoFile, 1.0);
    expect(posterBlob).toBeTruthy();

    extractSpy.mockRestore();
  });
});
