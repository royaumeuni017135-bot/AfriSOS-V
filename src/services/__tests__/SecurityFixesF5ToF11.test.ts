import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('vite', () => ({
  createServer: vi.fn()
}));

import {
  COPILOT_IP_GLOBAL_DAILY_LIMIT,
  encryptSecretText,
  decryptSecretText
} from '../../../server';

describe('Security Fixes F5 - F11 Validation Suite', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe('F10 : Plafond global par IP (COPILOT_IP_GLOBAL_DAILY_LIMIT)', () => {
    it('définit bien le plafond global par IP configurable avec valeur par défaut 300', () => {
      expect(COPILOT_IP_GLOBAL_DAILY_LIMIT).toBe(Number(process.env.COPILOT_IP_DAILY_LIMIT) || 300);
    });
  });

  describe('F11 : Protection contre les clés de chiffrement de secours en production', () => {
    it('autorise le chiffrement et déchiffrement en mode développement (avec clé de secours)', () => {
      process.env.NODE_ENV = 'development';
      delete process.env.ENGINE_ENCRYPTION_SECRET;

      const secretText = 'API_KEY_SUPER_CONFIDENTIAL_123';
      const encrypted = encryptSecretText(secretText);
      expect(encrypted).not.toBeNull();
      expect(encrypted?.data).toBeDefined();

      const decrypted = decryptSecretText(encrypted);
      expect(decrypted).toBe(secretText);
    });

    it('refuse catégoriquement de chiffrer en production si ENGINE_ENCRYPTION_SECRET est absente', () => {
      process.env.NODE_ENV = 'production';
      delete process.env.ENGINE_ENCRYPTION_SECRET;

      expect(() => {
        encryptSecretText('SECRET_PROD');
      }).toThrow(/ENGINE_ENCRYPTION_SECRET est obligatoire en production/i);
    });

    it('refuse catégoriquement de déchiffrer en production si ENGINE_ENCRYPTION_SECRET est absente', () => {
      process.env.NODE_ENV = 'production';
      delete process.env.ENGINE_ENCRYPTION_SECRET;

      const fakePayload = { iv: '0123456789abcdef01234567', authTag: '0123456789abcdef0123456789abcdef', data: 'abcd' };
      expect(() => {
        decryptSecretText(fakePayload);
      }).toThrow(/ENGINE_ENCRYPTION_SECRET est obligatoire en production/i);
    });
  });
});
