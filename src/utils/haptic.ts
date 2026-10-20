import { getStoredPreferences } from './storage';

/**
 * Exécute une vibration haptique sur le téléphone Android/Navigateur
 * en respectant strictement les préférences de l'utilisateur ("hapticFeedback").
 */
export function triggerHapticVibration(pattern: number | number[] = [150, 50, 150]): boolean {
  try {
    const prefs = getStoredPreferences();
    if (prefs.hapticFeedback === false) {
      // Désactivé explicitement dans les paramètres
      return false;
    }

    if (typeof window !== 'undefined' && 'navigator' in window && 'vibrate' in navigator) {
      return navigator.vibrate(pattern);
    }
  } catch (err) {
    console.warn('[Haptic] Vibration non supportée sur cet appareil:', err);
  }
  return false;
}
