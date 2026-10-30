import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import { PageHeader } from '../components/Navigation/PageHeader';
import { AndroidBackButton } from '../components/Navigation/AndroidBackButton';
import { ViewScrollContainer } from '../components/Navigation/ViewScrollContainer';

const rootDir = path.resolve(__dirname, '../..');

describe('iOS Safe Areas, 44px Touch Targets, 100dvh & Community Feed Horizontal Stability', () => {
  it('defines --safe-top, --safe-bottom, --safe-left, --safe-right with 0px fallback and @supports (-webkit-touch-callout: none) in src/index.css', () => {
    const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf-8');
    expect(css).toContain('--safe-top: env(safe-area-inset-top, 0px);');
    expect(css).toContain('--safe-bottom: env(safe-area-inset-bottom, 0px);');
    expect(css).toContain('--safe-left: env(safe-area-inset-left, 0px);');
    expect(css).toContain('--safe-right: env(safe-area-inset-right, 0px);');
    expect(css).toContain('@supports (-webkit-touch-callout: none)');
    expect(css).toContain('overflow-x: clip;');
    expect(css).toContain('overscroll-behavior-x: none;');
    expect(css).toContain('touch-action: pan-y;');
  });

  it('applies --safe-top, --safe-left, --safe-right and -mx-3 -mt-3 (matching ViewScrollContainer px-3 py-3) on PageHeader and 44x44px on AndroidBackButton', () => {
    const onBack = vi.fn();
    const { container } = render(
      <PageHeader
        title="Flux Communautaire"
        subtitle="Test"
        onBack={onBack}
      />
    );

    const header = container.querySelector('header');
    expect(header).not.toBeNull();
    expect(header!.className).toContain('pt-[calc(1rem+var(--safe-top,0px))]');
    expect(header!.className).toContain('pl-[calc(1rem+var(--safe-left,0px))]');
    expect(header!.className).toContain('pr-[calc(1rem+var(--safe-right,0px))]');
    expect(header!.className).toContain('-mx-3');
    expect(header!.className).toContain('-mt-3');
    expect(header!.className).not.toContain('-mx-4');

    const backBtn = screen.getByRole('button', { name: 'Retour' });
    expect(backBtn.className).toContain('min-w-[44px]');
    expect(backBtn.className).toContain('min-h-[44px]');
  });

  it('applies overflow-x-hidden on scrollable ViewScrollContainer', () => {
    render(
      <ViewScrollContainer viewKey="sec_publications" isActive={true} scrollable={true} padding={true}>
        <div>Contenu</div>
      </ViewScrollContainer>
    );

    const el = document.getElementById('view-scroll-container-sec_publications');
    expect(el).not.toBeNull();
    expect(el!.className).toContain('overflow-y-auto');
    expect(el!.className).toContain('overflow-x-hidden');
    expect(el!.className).toContain('px-3');
  });

  it('applies safe-area variables and >= 44px touch targets on LeftDrawer, SOSModal, BottomNav, and secondary views', () => {
    const leftDrawerSrc = fs.readFileSync(path.join(rootDir, 'src/components/Navigation/LeftDrawer.tsx'), 'utf-8');
    expect(leftDrawerSrc).toContain('pt-[calc(1rem+var(--safe-top,0px))]');
    expect(leftDrawerSrc).toContain('pl-[calc(1rem+var(--safe-left,0px))]');
    expect(leftDrawerSrc).toContain('pb-[calc(0.75rem+var(--safe-bottom,0px))]');
    expect(leftDrawerSrc).toContain('min-w-[44px] min-h-[44px]');

    const sosModalSrc = fs.readFileSync(path.join(rootDir, 'src/components/SOSModal.tsx'), 'utf-8');
    expect(sosModalSrc).toContain('pt-[calc(1rem+var(--safe-top,0px))]');
    expect(sosModalSrc).toContain('pb-[calc(1rem+var(--safe-bottom,0px))]');
    expect(sosModalSrc).toContain('min-w-[44px] min-h-[44px]');

    const bottomNavSrc = fs.readFileSync(path.join(rootDir, 'src/components/Navigation/BottomNav.tsx'), 'utf-8');
    expect(bottomNavSrc).toContain('var(--safe-bottom,0px)');
    expect(bottomNavSrc).toContain('var(--safe-left,0px)');
    expect(bottomNavSrc).toContain('var(--safe-right,0px)');
  });

  it('replaces "Batterie : Indisponible" with "—" in SOSModal when the Battery API is unavailable (iOS)', () => {
    const sosModalSrc = fs.readFileSync(path.join(rootDir, 'src/components/SOSModal.tsx'), 'utf-8');
    expect(sosModalSrc).not.toContain("deviceStatus.batteryLevel !== null ? `${deviceStatus.batteryLevel}%` : 'Indisponible'");
    expect(sosModalSrc).toContain("deviceStatus?.batteryAvailable && deviceStatus.batteryLevel !== null ? `${deviceStatus.batteryLevel}%` : '—'");
  });

  it('enforces horizontal overflow lock and max-w-full on PublicationsView and FeedCard', () => {
    const pubViewSrc = fs.readFileSync(path.join(rootDir, 'src/components/Views/PublicationsView.tsx'), 'utf-8');
    expect(pubViewSrc).toContain('max-w-full min-w-0 overflow-x-clip overscroll-x-none touch-pan-y');

    const feedCardSrc = fs.readFileSync(path.join(rootDir, 'src/components/shared/FeedCard.tsx'), 'utf-8');
    expect(feedCardSrc).toContain('relative w-full max-w-full min-w-0 p-4 rounded-3xl');
    expect(feedCardSrc).toContain('w-full max-w-full h-full object-cover');
  });

  it('uses 100dvh with 100vh fallback on full-screen containers', () => {
    const layoutSrc = fs.readFileSync(path.join(rootDir, 'src/components/Navigation/AndroidPageLayout.tsx'), 'utf-8');
    expect(layoutSrc).toContain('h-screen h-[100dvh]');

    const mapViewSrc = fs.readFileSync(path.join(rootDir, 'src/components/Views/MapView.tsx'), 'utf-8');
    expect(mapViewSrc).toContain('h-[calc(100vh-130px)] h-[calc(100dvh-130px)]');
  });
});
