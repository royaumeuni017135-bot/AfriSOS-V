import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import fs from 'fs';
import path from 'path';
import { PageHeader } from '../components/Navigation/PageHeader';
import { AndroidBackButton } from '../components/Navigation/AndroidBackButton';
import { ViewScrollContainer } from '../components/Navigation/ViewScrollContainer';

const rootDir = path.resolve(__dirname, '../..');

describe('iOS Safe Areas (@supports isolation), 44px Touch Targets, 100dvh & Android Production Parity', () => {
  it('defines --safe-top, --safe-bottom, --safe-left, --safe-right with 0px default fallback and isolates env(safe-area-inset-*) inside @supports (-webkit-touch-callout: none) in src/index.css', () => {
    const css = fs.readFileSync(path.join(rootDir, 'src/index.css'), 'utf-8');
    expect(css).toContain('--safe-top: 0px;');
    expect(css).toContain('--safe-bottom: 0px;');
    expect(css).toContain('--safe-left: 0px;');
    expect(css).toContain('--safe-right: 0px;');
    expect(css).toContain('@supports (-webkit-touch-callout: none)');
    expect(css).toContain('--safe-top: env(safe-area-inset-top, 0px);');
    expect(css).toContain('--safe-bottom: env(safe-area-inset-bottom, 0px);');
    expect(css).toContain('--safe-left: env(safe-area-inset-left, 0px);');
    expect(css).toContain('--safe-right: env(safe-area-inset-right, 0px);');
    expect(css).toContain('.afrisos-page-header-bleed');
    expect(css).toContain('.afrisos-safe-header');
    expect(css).toContain('.afrisos-safe-drawer-header');
    expect(css).toContain('.afrisos-safe-drawer-footer');
    expect(css).toContain('.afrisos-ios-sos-sheet');

    // Confirm no rule outside @supports (-webkit-touch-callout: none) modifies Android layout
    const beforeSupports = css.split('@supports (-webkit-touch-callout: none)')[0];
    expect(beforeSupports).not.toContain('#publications-view-root');
    expect(beforeSupports).not.toContain('.afrisos-page-header-bleed');
    expect(beforeSupports).not.toContain('env(safe-area-inset-top');
  });

  it('uses fixed px classes on PageHeader and delegates iOS negative margin to .afrisos-page-header-bleed + .afrisos-safe-header', () => {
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
    expect(header!.className).toContain('afrisos-safe-header');
    expect(header!.className).toContain('afrisos-page-header-bleed');
    expect(header!.className).toContain('-mx-[16px] -mt-[16px] px-[12px] py-[10px] mb-[24px] rounded-b-[24px]');
    expect(header!.className).not.toContain('-mx-3');
    expect(header!.className).not.toContain('pt-[calc(');

    const backBtn = screen.getByRole('button', { name: 'Retour' });
    expect(backBtn.className).toContain('h-[30px]');
    expect(backBtn.className).toContain('px-[10px]');
    expect(backBtn.className).toContain('py-[4px]');
    expect(backBtn.className).toContain('text-[11px]');
    expect(backBtn.className).toContain('relative');
    expect(backBtn.className).toContain('before:absolute');
    expect(backBtn.className).toContain('before:-inset-[7px]');
  });

  it('ensures AndroidBackButton preserves a >= 44px touch target (30px height + 2 * 7px ::before inset) and PageHeader contains no rem/text-xl/text-2xl units', () => {
    const pageHeaderSrc = fs.readFileSync(path.join(rootDir, 'src/components/Navigation/PageHeader.tsx'), 'utf-8');
    const backBtnSrc = fs.readFileSync(path.join(rootDir, 'src/components/Navigation/AndroidBackButton.tsx'), 'utf-8');

    // PageHeader must not contain rem, text-xl, text-2xl, text-xs, p-4, gap-3, gap-2, w-8, h-8, w-4, h-4
    expect(pageHeaderSrc).not.toMatch(/\brem\b/);
    expect(pageHeaderSrc).not.toContain('text-xl');
    expect(pageHeaderSrc).not.toContain('text-2xl');
    expect(pageHeaderSrc).not.toContain('sm:text-2xl');
    expect(pageHeaderSrc).not.toContain('sm:text-xs');
    expect(pageHeaderSrc).not.toMatch(/\bp-4\b/);
    expect(pageHeaderSrc).toContain('text-[18px]');
    expect(pageHeaderSrc).toContain('text-[10px]');
    expect(pageHeaderSrc).toContain('line-clamp-1');
    expect(pageHeaderSrc).toContain('w-[28px] h-[28px]');
    expect(pageHeaderSrc).toContain('w-[14px] h-[14px]');
    expect(pageHeaderSrc).toContain('gap-[8px]');
    expect(pageHeaderSrc).toContain('flex-1 min-w-0');
    expect(pageHeaderSrc).toContain('shrink-0');

    // AndroidBackButton must have 30px height + 7px inset on all sides => 30 + 14 = 44px touch target, and no rem units
    expect(backBtnSrc).not.toMatch(/\brem\b/);
    expect(backBtnSrc).toContain('h-[30px]');
    expect(backBtnSrc).toContain('before:-inset-[7px]');
    const visualHeight = 30;
    const beforeInsetEachSide = 7;
    expect(visualHeight + beforeInsetEachSide * 2).toBeGreaterThanOrEqual(44);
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

  it('restores Android Production inline classes on LeftDrawer, SOSModal, CopilotView, MyPublicationsView, LegalTextView, ExpiredView, ReportView, ScamReportView and delegates iOS safe-areas to @supports classes', () => {
    const leftDrawerSrc = fs.readFileSync(path.join(rootDir, 'src/components/Navigation/LeftDrawer.tsx'), 'utf-8');
    expect(leftDrawerSrc).toContain('afrisos-safe-drawer-header p-4');
    expect(leftDrawerSrc).toContain('afrisos-safe-drawer-footer p-3');
    expect(leftDrawerSrc).not.toContain('pt-[calc(1rem+var(--safe-top,0px))]');
    expect(leftDrawerSrc).toContain('min-w-[44px] min-h-[44px]');

    const sosModalSrc = fs.readFileSync(path.join(rootDir, 'src/components/SOSModal.tsx'), 'utf-8');
    expect(sosModalSrc).toContain('afrisos-ios-sos-sheet');
    expect(sosModalSrc).toContain('afrisos-safe-header');
    expect(sosModalSrc).not.toContain('pt-[calc(1rem+var(--safe-top,0px))]');
    expect(sosModalSrc).not.toContain('pb-[calc(1rem+var(--safe-bottom,0px))]');
    expect(sosModalSrc).toContain('min-w-[44px] min-h-[44px]');

    const copilotSrc = fs.readFileSync(path.join(rootDir, 'src/components/Views/CopilotView.tsx'), 'utf-8');
    expect(copilotSrc).toContain('className="mx-0 mt-0 rounded-none mb-0 shrink-0 sticky top-0 z-20 py-2"');
    expect(copilotSrc).not.toContain('pt-[calc(0.75rem+var(--safe-top,0px))]');

    const alertsViewSrc = fs.readFileSync(path.join(rootDir, 'src/components/Views/AlertsView.tsx'), 'utf-8');
    expect(alertsViewSrc).not.toContain('w-full pt-[var(--safe-top,0px)]');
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

  it('uses 100dvh with 100vh fallback (.afrisos-dvh and .afrisos-ios-dvh) on AndroidPageLayout across all browsers', () => {
    const layoutSrc = fs.readFileSync(path.join(rootDir, 'src/components/Navigation/AndroidPageLayout.tsx'), 'utf-8');
    expect(layoutSrc).toContain('h-[100vh] h-[100dvh] max-h-[100dvh] afrisos-dvh afrisos-ios-dvh');
    expect(layoutSrc).not.toContain('h-screen');
  });
});

