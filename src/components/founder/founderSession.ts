/**
 * Founder Verification Session Manager
 * Manages the temporary verified state for THE THRONE.
 * Features:
 * - Session token in sessionStorage (cleared on tab close / window exit)
 * - Auto-expiration (default 15 minutes of inactivity)
 * - Explicit invalidation on logout or account switch
 */

const SESSION_KEY = 'afrisos_founder_verified_session';
const SESSION_DURATION_MS = 15 * 60 * 1000; // 15 minutes

interface SessionData {
  verifiedAt: number;
  lastActive: number;
  userEmail: string;
}

export const createFounderSession = (email: string): void => {
  const now = Date.now();
  const session: SessionData = {
    verifiedAt: now,
    lastActive: now,
    userEmail: email.toLowerCase().trim()
  };
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch (e) {
    console.error('Failed to save founder session:', e);
  }
};

export const isFounderSessionValid = (currentEmail: string): boolean => {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return false;

    const session: SessionData = JSON.parse(raw);
    const now = Date.now();

    // Check if session belongs to the current email
    if (session.userEmail !== currentEmail.toLowerCase().trim()) {
      clearFounderSession();
      return false;
    }

    // Check inactivity timeout (15 mins)
    if (now - session.lastActive > SESSION_DURATION_MS) {
      clearFounderSession();
      return false;
    }

    // Refresh last active timestamp
    session.lastActive = now;
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return true;
  } catch (e) {
    clearFounderSession();
    return false;
  }
};

export const clearFounderSession = (): void => {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch (e) {
    // Ignore storage clear errors
  }
};
