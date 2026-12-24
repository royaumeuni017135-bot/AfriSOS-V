/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import fs from 'fs';
import {
  resolveGithubAudioUrl,
  getTrackResolvedUrl,
  createEmptyTrackSlot,
} from '../services/FounderAudioService';
import { FounderFloatingAudioPlayer } from '../components/founder/FounderFloatingAudioPlayer';
import { FounderAudioStudioCenter } from '../components/founder/FounderAudioStudioCenter';

const mockStop = vi.fn();
const mockTogglePlay = vi.fn();
const mockPause = vi.fn();
const mockNextTrack = vi.fn();
const mockPrevTrack = vi.fn();

const mockAudioCtx = {
  enabled: true,
  playlist: {
    tracks: [createEmptyTrackSlot(1), createEmptyTrackSlot(2), createEmptyTrackSlot(3)],
    playerVisible: true,
    loopMode: 'all' as const,
    shuffle: false,
    volume: 0.8,
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  playableTracks: [
    {
      ...createEmptyTrackSlot(1),
      id: 'trk_1',
      title: 'Hymne Souverain',
      sourceType: 'github' as const,
      githubPath: 'public/audio/hymne.mp3',
      audioUrl: '/audio/hymne.mp3',
    },
  ],
  currentTrack: {
    ...createEmptyTrackSlot(1),
    id: 'trk_1',
    title: 'Hymne Souverain',
    sourceType: 'github' as const,
    githubPath: 'public/audio/hymne.mp3',
    audioUrl: '/audio/hymne.mp3',
  },
  currentTrackId: 'trk_1',
  isPlaying: true,
  currentTime: 12,
  duration: 120,
  volume: 0.8,
  isMuted: false,
  audioError: null,
  playTrack: vi.fn(),
  togglePlay: mockTogglePlay,
  pause: mockPause,
  stop: mockStop,
  nextTrack: mockNextTrack,
  prevTrack: mockPrevTrack,
  seek: vi.fn(),
  setVolume: vi.fn(),
  toggleMute: vi.fn(),
  setLoopMode: vi.fn(),
  toggleShuffle: vi.fn(),
  savePlaylist: vi.fn(async () => ({ success: true, syncedCloud: true })),
};

vi.mock('../context/FounderAudioContext', () => ({
  useFounderAudio: () => mockAudioCtx,
}));

const mockGetModuleStatus = vi.fn(() => 'ACTIVE');

vi.mock('../context/ModuleRegistryContext', () => ({
  useModuleRegistry: () => ({
    modules: {},
    getModuleStatus: mockGetModuleStatus,
    updateModule: vi.fn(async () => ({ success: true })),
  }),
}));

describe('Founder Audio: Chemin GitHub, Bouton En-tête Fondateur & Lecture Continue', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetModuleStatus.mockReturnValue('ACTIVE');
  });

  it('résout correctement les différents formats de Chemin GitHub', () => {
    expect(resolveGithubAudioUrl('public/audio/hymne.mp3')).toBe('/audio/hymne.mp3');
    expect(
      resolveGithubAudioUrl('https://github.com/sylvester/afrisos/blob/main/public/audio/son.mp3')
    ).toBe('https://raw.githubusercontent.com/sylvester/afrisos/main/public/audio/son.mp3');
    expect(resolveGithubAudioUrl('audio/son.mp3', 'sylvester/afrisos@develop')).toBe(
      'https://raw.githubusercontent.com/sylvester/afrisos/develop/audio/son.mp3'
    );
    expect(resolveGithubAudioUrl('github:sylvester/afrisos/main/media/track.mp3')).toBe(
      'https://raw.githubusercontent.com/sylvester/afrisos/main/media/track.mp3'
    );

    const ghTrack = {
      ...createEmptyTrackSlot(1),
      sourceType: 'github' as const,
      githubPath: 'public/audio/test.mp3',
      audioUrl: '',
    };
    expect(getTrackResolvedUrl(ghTrack)).toBe('/audio/test.mp3');
  });

  it('affiche les 3 choix (Lien URL, Téléverser, Chemin GitHub) sans enregistrement micro', () => {
    render(<FounderAudioStudioCenter />);
    expect(screen.getAllByText('Lien URL').length).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText('Téléverser').length).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText('Chemin GitHub').length).toBeGreaterThanOrEqual(3);
    expect(screen.queryByText('Enregistrer')).toBeNull();
  });

  it('cache strictement le mini-lecteur aux citoyens et ouvre le pop-up avec Couper pour le Fondateur', () => {
    const { container } = render(<FounderFloatingAudioPlayer isSuperFounder={false} />);
    expect(container.firstChild).toBeNull();

    render(<FounderFloatingAudioPlayer isSuperFounder={true} variant="header-under-profile" />);
    const trigger = screen.getByTestId('founder-audio-popup-trigger');
    fireEvent.click(trigger);

    const popup = screen.getByTestId('founder-audio-popup');
    expect(popup).toBeTruthy();

    const cutBtn = screen.getByTestId('founder-audio-cut-btn');
    fireEvent.click(cutBtn);
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('founder-audio-popup')).toBeNull();
  });

  it('reste visible pour le Fondateur même si le module est HIDDEN (masqué aux citoyens) et se cache seulement si INACTIVE', () => {
    mockGetModuleStatus.mockReturnValue('HIDDEN');
    const { unmount } = render(<FounderFloatingAudioPlayer isSuperFounder={true} variant="header-under-profile" />);
    expect(screen.getByTestId('founder-audio-popup-trigger')).toBeTruthy();
    unmount();

    mockGetModuleStatus.mockReturnValue('INACTIVE');
    const { container } = render(<FounderFloatingAudioPlayer isSuperFounder={true} variant="header-under-profile" />);
    expect(container.firstChild).toBeNull();
  });

  it('garde le fournisseur audio au niveau racine App et ancre le bouton dans Header sous le profil', () => {
    const appSrc = fs.readFileSync('src/App.tsx', 'utf8');
    expect(appSrc).toContain('AppFounderAudioWrapper');
    expect(appSrc).toContain('<FounderFloatingAudioPlayer');

    const headerSrc = fs.readFileSync('src/components/Navigation/Header.tsx', 'utf8');
    expect(headerSrc).toContain('useIsRealFounder');
    expect(headerSrc).toContain('variant="header-under-profile"');
  });

  it('applique exactement la même taille de texte (text-[10px]) à tous les onglets de BottomNav', () => {
    const navSrc = fs.readFileSync('src/components/Navigation/BottomNav.tsx', 'utf8');
    expect(navSrc).not.toContain('text-[8.5px]');
    expect(navSrc).not.toContain('text-[9px]');
    expect(navSrc).not.toContain('text-[11px]');
    const labelSizes = navSrc.match(/text-\[[0-9.]+px\]/g) || [];
    expect(labelSizes.length).toBeGreaterThanOrEqual(5);
    expect(labelSizes.every((s) => s === 'text-[10px]')).toBe(true);
  });
});

