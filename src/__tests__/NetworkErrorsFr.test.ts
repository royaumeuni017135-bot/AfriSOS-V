import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { friendlyNetworkError, isBrowserNetworkMessage, NETWORK_ERROR_FR } from '../utils/networkErrors';

describe('Messages réseau en français', () => {
  it('traduit les messages du navigateur sans changer le type de l\'erreur', () => {
    const e = new TypeError('Failed to fetch');
    const out = friendlyNetworkError(e);
    expect(out).toBe(e);
    expect(out).toBeInstanceOf(TypeError);
    expect(out.message).toBe(NETWORK_ERROR_FR);
    expect(friendlyNetworkError(new TypeError('Load failed')).message).toBe(NETWORK_ERROR_FR);
  });
  it('ne touche pas aux autres erreurs', () => {
    expect(friendlyNetworkError(new Error('Failed to fetch')).message).toBe('Failed to fetch');
    expect(friendlyNetworkError(new TypeError('x is undefined')).message).toBe('x is undefined');
    expect(isBrowserNetworkMessage('Jetons insuffisants.')).toBe(false);
    expect(friendlyNetworkError(null)).toBeNull();
  });
  it('est branché au démarrage', () => {
    expect(fs.readFileSync('src/main.tsx', 'utf8')).toContain('installFriendlyFetchErrors();');
  });
});
