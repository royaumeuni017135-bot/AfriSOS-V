// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import MediaZoomViewer from '../shared/MediaZoomViewer';

describe('MediaZoomViewer — Agrandissement adaptatif photo et vidéo', () => {
  it('affiche une vidéo et adapte le style aspectRatio de media-zoom-box après loadedmetadata (1080×1920, 1920×1080, 1000×1000)', () => {
    const onClose = vi.fn();
    const { container } = render(
      <MediaZoomViewer url="https://example.com/video.mp4" type="VIDEO" onClose={onClose} />
    );

    const box = screen.getByTestId('media-zoom-box');
    const video = container.querySelector('video') as HTMLVideoElement;
    expect(video).not.toBeNull();

    // Ratio par défaut pour VIDEO : 9 / 16 (0.5625)
    expect(box.style.aspectRatio).toContain(String(9 / 16));

    // 1. 1080x1920 (portrait 9:16)
    Object.defineProperty(video, 'videoWidth', { value: 1080, configurable: true });
    Object.defineProperty(video, 'videoHeight', { value: 1920, configurable: true });
    fireEvent.loadedMetadata(video);
    expect(box.style.aspectRatio).toContain(String(1080 / 1920));

    // 2. 1920x1080 (paysage 16:9)
    Object.defineProperty(video, 'videoWidth', { value: 1920, configurable: true });
    Object.defineProperty(video, 'videoHeight', { value: 1080, configurable: true });
    fireEvent.loadedMetadata(video);
    expect(box.style.aspectRatio).toContain(String(1920 / 1080));

    // 3. 1000x1000 (carré 1:1)
    Object.defineProperty(video, 'videoWidth', { value: 1000, configurable: true });
    Object.defineProperty(video, 'videoHeight', { value: 1000, configurable: true });
    fireEvent.loadedMetadata(video);
    expect(box.style.aspectRatio).toContain(String(1000 / 1000));
  });

  it('affiche une photo et adapte le style aspectRatio de media-zoom-box après load (1080×1920, 1920×1080, 1000×1000)', () => {
    const onClose = vi.fn();
    const { container } = render(
      <MediaZoomViewer url="https://example.com/photo.jpg" type="PHOTO" onClose={onClose} />
    );

    const box = screen.getByTestId('media-zoom-box');
    const img = container.querySelector('img') as HTMLImageElement;
    expect(img).not.toBeNull();

    // Ratio par défaut pour PHOTO : 4 / 3
    expect(box.style.aspectRatio).toContain(String(4 / 3));

    // 1. 1080x1920
    Object.defineProperty(img, 'naturalWidth', { value: 1080, configurable: true });
    Object.defineProperty(img, 'naturalHeight', { value: 1920, configurable: true });
    fireEvent.load(img);
    expect(box.style.aspectRatio).toContain(String(1080 / 1920));

    // 2. 1920x1080
    Object.defineProperty(img, 'naturalWidth', { value: 1920, configurable: true });
    Object.defineProperty(img, 'naturalHeight', { value: 1080, configurable: true });
    fireEvent.load(img);
    expect(box.style.aspectRatio).toContain(String(1920 / 1080));

    // 3. 1000x1000
    Object.defineProperty(img, 'naturalWidth', { value: 1000, configurable: true });
    Object.defineProperty(img, 'naturalHeight', { value: 1000, configurable: true });
    fireEvent.load(img);
    expect(box.style.aspectRatio).toContain(String(1000 / 1000));
  });
});
