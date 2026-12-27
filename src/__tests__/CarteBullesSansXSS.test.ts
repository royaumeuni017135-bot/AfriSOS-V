import { describe, it, expect, vi } from 'vitest';
import { escapeHtml } from '../utils/escapeHtml';
import type { FleetLivePosition, FleetAlert } from '../types';

/**
 * Un nom (membre, véhicule, lieu, prénom…) peut contenir du texte saisi par
 * un utilisateur ou stocké en base. Inséré tel quel dans une bulle Leaflet
 * (bindPopup / setPopupContent / L.divIcon({ html })), il serait interprété
 * comme des balises HTML au lieu de s'afficher comme texte brut — c'est une
 * faille XSS. Ces tests vérifient qu'un nom contenant des balises s'affiche
 * bien comme du texte, jamais exécuté.
 */

const BALISE_SIMPLE = '<b>x</b>';
const CHARGE_XSS = '<img src=x onerror=alert(1)>';

describe('escapeHtml', () => {
  it("transforme <b>x</b> en texte affichable, sans balise interprétable", () => {
    const sorti = escapeHtml(BALISE_SIMPLE);
    expect(sorti).toBe('&lt;b&gt;x&lt;/b&gt;');
    expect(sorti).not.toContain('<b>');
    expect(sorti).not.toContain('</b>');
  });

  it("neutralise une charge <img src=x onerror=...> (pas de balise <img, pas de onerror exécutable)", () => {
    const sorti = escapeHtml(CHARGE_XSS);
    expect(sorti).toBe('&lt;img src=x onerror=alert(1)&gt;');
    expect(sorti).not.toContain('<img');
    expect(sorti).not.toMatch(/<img[^&]/);
  });

  it('échappe aussi les guillemets (évite de casser hors d\'un attribut)', () => {
    expect(escapeHtml(`"><script>1</script>`)).not.toContain('<script>');
  });

  it('laisse un texte normal inchangé', () => {
    expect(escapeHtml('Jean-Baptiste Koffi')).toBe('Jean-Baptiste Koffi');
  });

  it('ne plante pas sur undefined/null (valeur absente)', () => {
    expect(escapeHtml(undefined)).toBe('');
    expect(escapeHtml(null)).toBe('');
  });
});

/**
 * Vérifie que le HTML réellement envoyé à Leaflet (bindPopup) pour les
 * bulles de l'Espace Pro ne contient jamais de balise injectée venant des
 * données d'un agent, d'un véhicule ou d'une alerte.
 */
describe('Bulles carte Espace Pro (ProMapTab) — noms et messages échappés', () => {
  it('un nom de membre ou de véhicule piégé ne produit pas de balise <img>/<b> exécutable dans la bulle', async () => {
    const bindPopupCalls: string[] = [];
    vi.doMock('leaflet', () => ({
      default: {
        map: vi.fn(() => ({ setView: vi.fn().mockReturnThis(), invalidateSize: vi.fn(), remove: vi.fn(), panTo: vi.fn() })),
        tileLayer: vi.fn(() => ({ addTo: vi.fn().mockReturnThis() })),
        layerGroup: vi.fn(() => ({ addTo: vi.fn().mockReturnThis(), clearLayers: vi.fn() })),
        divIcon: vi.fn(() => ({})),
        circle: vi.fn(() => ({ addTo: vi.fn().mockReturnThis(), bindPopup: vi.fn((html: string) => { bindPopupCalls.push(html); return { addTo: vi.fn() }; }) })),
        marker: vi.fn(() => ({
          addTo: vi.fn().mockReturnThis(),
          on: vi.fn().mockReturnThis(),
          bindPopup: vi.fn((html: string) => { bindPopupCalls.push(html); return { addTo: vi.fn().mockReturnThis() }; })
        }))
      }
    }));

    vi.resetModules();
    const React = await import('react');
    const { render } = await import('@testing-library/react');
    const { ProMapTab } = await import('../components/pro/ProMapTab');

    const positions: FleetLivePosition[] = [{
      userId: 'u1',
      businessId: 'b1',
      memberName: BALISE_SIMPLE,
      role: 'DRIVER' as any,
      vehicleName: CHARGE_XSS,
      lat: 5.3, lng: -4.0,
      updatedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 60000).toISOString()
    }];
    const alerts: FleetAlert[] = [{
      id: 'a1',
      businessId: 'b1',
      triggeredByUid: 'u2',
      triggeredByName: CHARGE_XSS,
      type: 'SOS',
      message: BALISE_SIMPLE,
      lat: 5.31, lng: -4.01,
      status: 'OPEN',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }];

    render(
      React.createElement(ProMapTab, {
        positions,
        alerts,
        myRole: 'OWNER',
        isOnDuty: true,
        onToggleDuty: () => {},
        onRefresh: () => {}
      })
    );

    expect(bindPopupCalls.length).toBeGreaterThan(0);
    for (const html of bindPopupCalls) {
      expect(html).not.toMatch(/<img[^&]/);
      expect(html).not.toContain('<b>x</b>');
      expect(html).toContain('&lt;');
    }

    vi.doUnmock('leaflet');
  });
});
