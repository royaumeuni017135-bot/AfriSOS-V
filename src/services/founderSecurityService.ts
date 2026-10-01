/**
 * Service Cryptographique de Sécurité Fondateur
 * - Double authentification (Code d'accès alphanumérique haché PBKDF2-SHA256)
 * - Biométrie WebAuthn (Face ID / Touch ID / Empreinte) en complément
 * - Zéro mot de passe en clair (ni dans le code, ni dans la base)
 */

const STORAGE_KEY_SALT = 'afrisos_founder_passcode_salt';
const STORAGE_KEY_HASH = 'afrisos_founder_passcode_hash';
const STORAGE_KEY_BIO_ENABLED = 'afrisos_founder_biometrics_enabled';
const STORAGE_KEY_BIO_CRED_ID = 'afrisos_founder_biometrics_cred_id';
const SESSION_KEY_2FA_OK = 'afrisos_founder_2fa_ok';

// Convert ArrayBuffer to Hex string
function bufToHex(buffer: ArrayBuffer): string {
  const byteArray = new Uint8Array(buffer);
  return Array.from(byteArray)
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');
}

// Convert Hex string to Uint8Array
function hexToBuf(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    bytes[i / 2] = parseInt(hex.substring(i, i + 2), 16);
  }
  return bytes;
}

// Convert Base64URL to ArrayBuffer
function base64UrlToBuffer(base64url: string): ArrayBuffer {
  const padding = '='.repeat((4 - (base64url.length % 4)) % 4);
  const base64 = (base64url + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer;
}

// Convert ArrayBuffer to Base64URL
function bufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=/g, '');
}

/**
 * Dérive une clé cryptographique PBKDF2 (SHA-256, 100 000 itérations)
 */
async function derivePasscodeHash(passcode: string, salt: Uint8Array): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(passcode),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: 100000,
      hash: 'SHA-256'
    },
    keyMaterial,
    256 // 32 octets
  );

  return bufToHex(derivedBits);
}

/**
 * Validation stricte : au moins 6 caractères alphanumériques
 */
export function validatePasscodeFormat(passcode: string): { valid: boolean; message?: string } {
  if (!passcode || typeof passcode !== 'string') {
    return { valid: false, message: "Le code d'accès est requis." };
  }
  const trimmed = passcode.trim();
  if (trimmed.length < 6) {
    return { valid: false, message: "Le code doit comporter au minimum 6 caractères." };
  }
  // Doit contenir au moins 6 caractères alphanumériques
  const alphanumericCount = (trimmed.match(/[a-zA-Z0-9]/g) || []).length;
  if (alphanumericCount < 6) {
    return { valid: false, message: "Le code doit comporter au moins 6 caractères alphanumériques." };
  }
  return { valid: true };
}

export const FounderSecurityService = {
  /**
   * Vérifie si un code Fondateur a déjà été créé
   */
  hasFounderPasscode(): boolean {
    const hash = localStorage.getItem(STORAGE_KEY_HASH);
    const salt = localStorage.getItem(STORAGE_KEY_SALT);
    return Boolean(hash && salt);
  },

  /**
   * Initialise le premier code d'accès Fondateur (stockage haché uniquement)
   */
  async setupFounderPasscode(passcode: string): Promise<{ success: boolean; error?: string }> {
    const validation = validatePasscodeFormat(passcode);
    if (!validation.valid) {
      return { success: false, error: validation.message };
    }

    try {
      const salt = window.crypto.getRandomValues(new Uint8Array(16));
      const hash = await derivePasscodeHash(passcode.trim(), salt);

      localStorage.setItem(STORAGE_KEY_SALT, bufToHex(salt.buffer));
      localStorage.setItem(STORAGE_KEY_HASH, hash);
      return { success: true };
    } catch (err: any) {
      console.error('[FounderSecurity] Erreur configuration code:', err);
      return { success: false, error: "Échec du hachage sécurisé du code d'accès." };
    }
  },

  /**
   * Vérifie le code d'accès saisi contre le hachage sécurisé
   */
  async verifyFounderPasscode(passcode: string): Promise<boolean> {
    const storedHash = localStorage.getItem(STORAGE_KEY_HASH);
    const storedSaltHex = localStorage.getItem(STORAGE_KEY_SALT);

    if (!storedHash || !storedSaltHex) {
      return false;
    }

    try {
      const salt = hexToBuf(storedSaltHex);
      const computedHash = await derivePasscodeHash(passcode.trim(), salt);

      // Comparaison stricte
      return computedHash === storedHash;
    } catch (err) {
      console.error('[FounderSecurity] Erreur vérification code:', err);
      return false;
    }
  },

  /**
   * Permet au Fondateur de changer son code d'accès (demande l'ancien code)
   */
  async changeFounderPasscode(
    oldPasscode: string,
    newPasscode: string
  ): Promise<{ success: boolean; error?: string }> {
    const isOldValid = await this.verifyFounderPasscode(oldPasscode);
    if (!isOldValid) {
      return { success: false, error: "L'ancien code d'accès est incorrect." };
    }

    const validation = validatePasscodeFormat(newPasscode);
    if (!validation.valid) {
      return { success: false, error: validation.message };
    }

    if (oldPasscode.trim() === newPasscode.trim()) {
      return { success: false, error: "Le nouveau code doit être différent de l'ancien." };
    }

    try {
      const salt = window.crypto.getRandomValues(new Uint8Array(16));
      const hash = await derivePasscodeHash(newPasscode.trim(), salt);

      localStorage.setItem(STORAGE_KEY_SALT, bufToHex(salt.buffer));
      localStorage.setItem(STORAGE_KEY_HASH, hash);
      return { success: true };
    } catch (err: any) {
      console.error('[FounderSecurity] Erreur mise à jour code:', err);
      return { success: false, error: "Échec de l'enregistrement du nouveau code." };
    }
  },

  // ==================== WEBAUTHN / BIOMÉTRIE (FACE ID / TOUCH ID) ====================

  /**
   * Détecte si la biométrie (WebAuthn Platform Authenticator) est supportée sur cet appareil/navigateur
   */
  async isBiometricsSupported(): Promise<boolean> {
    try {
      if (!window.PublicKeyCredential) return false;
      if (typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') {
        return false;
      }
      return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch (err) {
      console.warn('[FounderSecurity] WebAuthn non disponible:', err);
      return false;
    }
  },

  /**
   * Indique si Face ID / Empreinte a été activé sur cet appareil
   */
  isBiometricsEnabled(): boolean {
    return localStorage.getItem(STORAGE_KEY_BIO_ENABLED) === 'true' &&
           Boolean(localStorage.getItem(STORAGE_KEY_BIO_CRED_ID));
  },

  /**
   * Enrôle Face ID / Empreinte via WebAuthn
   */
  async registerBiometrics(): Promise<{ success: boolean; error?: string }> {
    const supported = await this.isBiometricsSupported();
    if (!supported) {
      return { success: false, error: "La biométrie n'est pas supportée sur cet appareil." };
    }

    try {
      const challenge = window.crypto.getRandomValues(new Uint8Array(32));
      const userId = new TextEncoder().encode('founder-sylvester-secure-id');

      const credential = await navigator.credentials.create({
        publicKey: {
          challenge: challenge,
          rp: {
            name: 'AfriSOS Sentinel Admin',
            id: window.location.hostname === 'localhost' ? 'localhost' : window.location.hostname
          },
          user: {
            id: userId,
            name: 'jhs.kmj7@gmail.com',
            displayName: 'Sylvester Founder'
          },
          pubKeyCredParams: [
            { alg: -7, type: 'public-key' },  // ES256
            { alg: -257, type: 'public-key' } // RS256
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform', // Face ID, Touch ID, Windows Hello
            userVerification: 'required',
            residentKey: 'preferred'
          },
          timeout: 60000,
          attestation: 'none'
        }
      }) as PublicKeyCredential | null;

      if (!credential) {
        return { success: false, error: "Création d'identifiant biométrique annulée." };
      }

      const rawId = bufferToBase64Url(credential.rawId);
      localStorage.setItem(STORAGE_KEY_BIO_CRED_ID, rawId);
      localStorage.setItem(STORAGE_KEY_BIO_ENABLED, 'true');

      return { success: true };
    } catch (err: any) {
      console.warn('[FounderSecurity] Erreur inscription biométrique WebAuthn:', err);
      return { 
        success: false, 
        error: err.name === 'NotAllowedError' 
          ? "Autorisation biométrique refusée ou expirée." 
          : "Échec de l'activation biométrique."
      };
    }
  },

  /**
   * Authentifie le Fondateur avec Face ID / Touch ID via WebAuthn
   * Retourne true en cas de succès, false sinon (sans bloquer, fallback silencieux vers le code)
   */
  async verifyBiometrics(): Promise<boolean> {
    if (!this.isBiometricsEnabled()) return false;

    const storedCredId = localStorage.getItem(STORAGE_KEY_BIO_CRED_ID);
    if (!storedCredId) return false;

    try {
      const challenge = window.crypto.getRandomValues(new Uint8Array(32));
      const allowCredId = base64UrlToBuffer(storedCredId);

      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge: challenge,
          rpId: window.location.hostname === 'localhost' ? 'localhost' : window.location.hostname,
          allowCredentials: [
            {
              id: allowCredId,
              type: 'public-key'
            }
          ],
          userVerification: 'required',
          timeout: 60000
        }
      });

      return Boolean(assertion);
    } catch (err: any) {
      // Annulation utilisateur ou erreur biométrique : repli silencieux vers le code
      console.log('[FounderSecurity] Repli vers le code (WebAuthn non vérifié):', err?.message || err);
      return false;
    }
  },

  /**
   * Désactive la biométrie
   */
  disableBiometrics(): void {
    localStorage.removeItem(STORAGE_KEY_BIO_ENABLED);
    localStorage.removeItem(STORAGE_KEY_BIO_CRED_ID);
  },

  // ==================== ÉTAT DE SESSION 2FA ====================

  /**
   * Vérifie si la 2FA a été validée pour la session active du navigateur
   */
  isSession2FAAuthenticated(): boolean {
    return sessionStorage.getItem(SESSION_KEY_2FA_OK) === 'true';
  },

  /**
   * Marque la 2FA comme validée pour la session active
   */
  setSession2FAAuthenticated(valid = true): void {
    if (valid) {
      sessionStorage.setItem(SESSION_KEY_2FA_OK, 'true');
    } else {
      sessionStorage.removeItem(SESSION_KEY_2FA_OK);
    }
  }
};
