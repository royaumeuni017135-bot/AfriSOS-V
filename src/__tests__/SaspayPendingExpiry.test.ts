// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import * as fs from 'node:fs';

const store = {
  get: (k: string) => localStorage.getItem(k),
  set: (k: string, v: string) => localStorage.setItem(k, v)
};

describe('SasPay : attente de paiement qui ne reste pas bloquée', () => {
  beforeEach(() => { localStorage.clear(); });

  it('une attente récente est gardée, une ancienne ou d\'ancien format est effacée', async () => {
    const { readPendingOrder, TOPUP_ORDER_KEY, PENDING_MAX_MS } = await import('../components/Wallet/SaspayRechargePopup');
    const now = 1_000_000_000_000;
    store.set(TOPUP_ORDER_KEY, JSON.stringify({ id: 'abc', at: now - 60_000 }));
    expect(readPendingOrder(now)).toBe('abc');
    store.set(TOPUP_ORDER_KEY, JSON.stringify({ id: 'abc', at: now - PENDING_MAX_MS - 1 }));
    expect(readPendingOrder(now)).toBe(null);
    expect(store.get(TOPUP_ORDER_KEY)).toBe(null);
    store.set(TOPUP_ORDER_KEY, 'ancien-format');
    expect(readPendingOrder(now)).toBe(null);
    expect(store.get(TOPUP_ORDER_KEY)).toBe(null);
  });

  it('le pop-up propose « annuler et recommencer »', () => {
    const s = fs.readFileSync('src/components/Wallet/SaspayRechargePopup', 'utf8');
    expect(s.includes('data-testid="saspay-topup-cancel-wait"')).toBe(true);
  });

  it('le bouton « État des variables » est dans l\'en-tête fondateur, à côté du compteur SMS', () => {
    const h = fs.readFileSync('src/components/founder/FounderHeader.tsx', 'utf8');
    expect(h.indexOf('data-testid="founder-env-btn"')).toBeGreaterThan(h.indexOf('<SmsCounterButton inline />'));
    expect(h.includes('<EnvCheckCard />')).toBe(true);
  });
});
