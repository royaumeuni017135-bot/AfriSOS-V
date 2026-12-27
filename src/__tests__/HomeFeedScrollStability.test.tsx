import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Home feed scroll stability (anti-flicker)', () => {
  const feedCardPath = path.resolve(__dirname, '../components/shared/FeedCard.tsx');
  const homeViewPath = path.resolve(__dirname, '../components/Views/HomeView.tsx');
  const userAvatarPath = path.resolve(__dirname, '../components/shared/UserAvatar.tsx');
  const indexCssPath = path.resolve(__dirname, '../index.css');

  it('n’applique pas de zoom/transition au survol ni de démontage brutal des miniatures vidéo lors du scroll sur Accueil', () => {
    const feedCard = fs.readFileSync(feedCardPath, 'utf8');
    // Pas de hover-scale qui crée un va-et-vient de couche GPU pendant le défilement
    expect(feedCard).not.toContain('group-hover:scale-[1.01]');
    expect(feedCard).not.toContain('group-hover:scale-105');
    // Images d'accueil chargées sans eager/lazy thrashing et décodées en async
    expect(feedCard).toContain("loading={density === 'home' ? 'eager' : 'lazy'}");
    expect(feedCard).toContain('decoding="async"');
    // Isolation GPU sur le conteneur média uniquement (jamais sur l'article qui porte le menu ⋯)
    expect(feedCard).toContain("contain: 'layout paint'");
    // VisibleOnlyVideoThumb utilise une marge large et un cache d'affiche capturée
    expect(feedCard).toContain('VisibleOnlyVideoThumb');
    expect(feedCard).toContain('CAPTURED_VIDEO_POSTERS');
    expect(feedCard).toContain("rootMargin: '600px 0px'");
    expect(feedCard).toContain('visible && PREVIEW_POSTERLESS_VIDEOS && !dataSaver');
  });

  it('ne réinjecte pas de balise <style> par avatar ni d’animation fade-in sur la racine HomeView', () => {
    const homeView = fs.readFileSync(homeViewPath, 'utf8');
    const userAvatar = fs.readFileSync(userAvatarPath, 'utf8');
    const indexCss = fs.readFileSync(indexCssPath, 'utf8');

    expect(homeView).not.toContain('space-y-4 animate-in fade-in duration-200');
    expect(userAvatar).not.toContain('<style dangerouslySetInnerHTML');
    expect(indexCss).toContain('.aura-animate-breath');
    expect(indexCss).toContain('.aura-animate-rotate');
  });
});
