import { db, isFirebaseConfigured } from '../config/firebase';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';

export interface LanguageItem {
  code: string;
  name: string;
  status: 'ACTIVE' | 'INACTIVE';
  updatedAt: string;
  updatedBy: string;
}

export interface LanguageConfigDoc {
  languages: LanguageItem[];
  updatedAt: string;
  updatedBy: string;
}

export const CANONICAL_LANGUAGES: LanguageItem[] = [
  { code: 'fr', name: 'Français', status: 'ACTIVE', updatedAt: new Date().toISOString(), updatedBy: 'system' },
  { code: 'en', name: 'English', status: 'INACTIVE', updatedAt: new Date().toISOString(), updatedBy: 'system' },
  { code: 'dioula', name: 'Dioula / Malinké', status: 'INACTIVE', updatedAt: new Date().toISOString(), updatedBy: 'system' },
  { code: 'baoule', name: 'Baoulé', status: 'INACTIVE', updatedAt: new Date().toISOString(), updatedBy: 'system' },
  { code: 'wolof', name: 'Wolof', status: 'INACTIVE', updatedAt: new Date().toISOString(), updatedBy: 'system' }
];

const LOCAL_STORAGE_KEY = 'afrisos_language_config_v1';

export class LanguageConfigService {
  private static cachedLanguages: LanguageItem[] | null = null;
  private static listeners: Set<(languages: LanguageItem[]) => void> = new Set();
  private static unsubscribeSnapshot: (() => void) | null = null;

  /**
   * Lit les langues depuis le cache ou localStorage
   */
  public static getLanguagesLocal(): LanguageItem[] {
    if (this.cachedLanguages) {
      return this.cachedLanguages;
    }
    try {
      if (typeof localStorage !== 'undefined') {
        const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            // Sécurité : le français doit TOUJOURS être ACTIVE
            this.cachedLanguages = this.sanitizeLanguages(parsed);
            return this.cachedLanguages;
          }
        }
      }
    } catch (e) {
      console.warn('[LanguageConfigService] Storage read error:', e);
    }
    this.cachedLanguages = CANONICAL_LANGUAGES;
    return CANONICAL_LANGUAGES;
  }

  /**
   * Retourne uniquement la liste des langues ACTIVE
   */
  public static getActiveLanguagesLocal(): LanguageItem[] {
    const all = this.getLanguagesLocal();
    const active = all.filter(l => l.status === 'ACTIVE');
    // Garantir qu'au moins le français est actif
    if (active.length === 0) {
      return [CANONICAL_LANGUAGES[0]];
    }
    return active;
  }

  /**
   * Résout la langue d'un utilisateur : si la langue n'est pas active, renvoie 'fr'
   */
  public static resolveUserLanguage(userLangCodeOrName?: string, activeLangs?: LanguageItem[]): string {
    const active = activeLangs || this.getActiveLanguagesLocal();
    if (!userLangCodeOrName) return 'fr';

    const normalized = userLangCodeOrName.trim().toLowerCase();
    const match = active.find(l => 
      l.code.toLowerCase() === normalized || 
      l.name.toLowerCase() === normalized ||
      (normalized.includes('fr') && l.code === 'fr') ||
      (normalized.includes('en') && l.code === 'en') ||
      (normalized.includes('dioula') && l.code === 'dioula') ||
      (normalized.includes('baoule') && l.code === 'baoule') ||
      (normalized.includes('wolof') && l.code === 'wolof')
    );

    return match ? match.code : 'fr';
  }

  /**
   * S'abonne aux mises à jour en direct depuis Firestore
   */
  public static subscribeLanguages(callback: (languages: LanguageItem[]) => void): () => void {
    this.listeners.add(callback);
    callback(this.getLanguagesLocal());

    if (!this.unsubscribeSnapshot && isFirebaseConfigured && db) {
      try {
        const docRef = doc(db, 'appConfig', 'languages');
        this.unsubscribeSnapshot = onSnapshot(docRef, (snapshot) => {
          if (snapshot.exists()) {
            const data = snapshot.data() as LanguageConfigDoc;
            if (data && Array.isArray(data.languages)) {
              const sanitized = this.sanitizeLanguages(data.languages);
              this.cachedLanguages = sanitized;
              this.saveLocal(sanitized);
              this.notifyListeners(sanitized);
              return;
            }
          }
          // Si le document n'existe pas encore : seul le français est ACTIVE
          this.cachedLanguages = CANONICAL_LANGUAGES;
          this.saveLocal(CANONICAL_LANGUAGES);
          this.notifyListeners(CANONICAL_LANGUAGES);
        }, (err) => {
          console.warn('[LanguageConfigService] Snapshot listener error:', err);
        });
      } catch (e) {
        console.warn('[LanguageConfigService] Failed to attach snapshot listener:', e);
      }
    }

    return () => {
      this.listeners.delete(callback);
    };
  }

  /**
   * Met à jour le statut d'une langue (fondateur uniquement)
   */
  public static async updateLanguageStatus(
    code: string,
    status: 'ACTIVE' | 'INACTIVE',
    updatedBy: string = 'founder'
  ): Promise<{ success: boolean; error?: string }> {
    if (code === 'fr' && status === 'INACTIVE') {
      return { success: false, error: 'Le Français est la langue de secours souveraine et ne peut pas être désactivé.' };
    }

    const current = this.getLanguagesLocal();
    const updated = current.map(l => {
      if (l.code === code) {
        return { ...l, status, updatedAt: new Date().toISOString(), updatedBy };
      }
      return l;
    });

    const sanitized = this.sanitizeLanguages(updated);
    this.cachedLanguages = sanitized;
    this.saveLocal(sanitized);
    this.notifyListeners(sanitized);

    if (isFirebaseConfigured && db) {
      try {
        const docRef = doc(db, 'appConfig', 'languages');
        await setDoc(docRef, {
          languages: sanitized,
          updatedAt: new Date().toISOString(),
          updatedBy
        }, { merge: true });
      } catch (e: any) {
        console.error('[LanguageConfigService] Firestore update error:', e);
        return { success: false, error: e?.message || 'Échec d\'enregistrement sur le réseau.' };
      }
    }

    return { success: true };
  }

  private static sanitizeLanguages(list: LanguageItem[]): LanguageItem[] {
    const map = new Map<string, LanguageItem>();
    CANONICAL_LANGUAGES.forEach(c => map.set(c.code, { ...c }));

    list.forEach(item => {
      if (map.has(item.code)) {
        map.set(item.code, {
          ...map.get(item.code)!,
          status: item.code === 'fr' ? 'ACTIVE' : (item.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE'),
          updatedAt: item.updatedAt || new Date().toISOString(),
          updatedBy: item.updatedBy || 'system'
        });
      }
    });

    // Français TOUJOURS ACTIVE
    const fr = map.get('fr')!;
    fr.status = 'ACTIVE';

    return Array.from(map.values());
  }

  private static saveLocal(list: LanguageItem[]): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
      }
    } catch {}
  }

  private static notifyListeners(list: LanguageItem[]): void {
    this.listeners.forEach(cb => {
      try { cb(list); } catch {}
    });
  }
}
