import { 
  collection, 
  doc, 
  setDoc, 
  onSnapshot, 
  Unsubscribe 
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { SUPPORTED_COUNTRIES } from '../data/locations';
import { CountryConfig, CountryStatus } from '../types/countryRegistry';
import { AuditLogRepository } from './AuditLogRepository';

const COLLECTION_NAME = 'systemCountries';

// Initial default map from SUPPORTED_COUNTRIES
const getDefaultCountryConfigs = (): Record<string, CountryConfig> => {
  const map: Record<string, CountryConfig> = {};
  SUPPORTED_COUNTRIES.forEach(c => {
    map[c.code] = {
      code: c.code,
      name: c.name,
      flag: c.flag,
      phoneCode: c.phoneCode,
      active: c.active,
      status: c.active ? 'ACTIVE' : 'COMING_SOON',
      isCitizenVisible: (c as any).isCitizenVisible !== false,
      statusBadge: c.statusBadge || (c.active ? undefined : 'Bientôt disponible'),
      region: c.region,
      availableCitiesCount: c.availableCitiesCount,
      updatedAt: new Date().toISOString(),
      updatedBy: 'SYSTEM_BOOTSTRAP'
    };
  });
  return map;
};

let inMemoryCountries: Record<string, CountryConfig> = getDefaultCountryConfigs();

export class CountryRegistryRepository {
  /**
   * Get all country configs from cache
   */
  static getCountriesFromCache(): Record<string, CountryConfig> {
    return { ...inMemoryCountries };
  }

  /**
   * Subscribe to real-time changes in Firestore collection `systemCountries`
   */
  static subscribeCountries(
    onUpdate: (countries: Record<string, CountryConfig>) => void,
    onError?: (error: any) => void
  ): Unsubscribe {
    if (!db) {
      onUpdate({ ...inMemoryCountries });
      return () => {};
    }

    try {
      const colRef = collection(db, COLLECTION_NAME);
      const unsubscribe = onSnapshot(
        colRef,
        (snapshot) => {
          if (snapshot.empty) {
            onUpdate({ ...inMemoryCountries });
            return;
          }

          const remoteConfigs: Record<string, Partial<CountryConfig>> = {};
          snapshot.forEach((docSnap) => {
            remoteConfigs[docSnap.id] = docSnap.data() as Partial<CountryConfig>;
          });

          const defaults = getDefaultCountryConfigs();
          const merged: Record<string, CountryConfig> = {};

          Object.keys(defaults).forEach(code => {
            if (remoteConfigs[code]) {
              const remote = remoteConfigs[code];
              const status: CountryStatus = remote.status || (remote.active ? 'ACTIVE' : 'COMING_SOON');
              const isCitizenVisible = remote.isCitizenVisible !== undefined ? remote.isCitizenVisible : defaults[code].isCitizenVisible;
              merged[code] = {
                ...defaults[code],
                ...remote,
                code,
                status,
                active: status === 'ACTIVE',
                isCitizenVisible: isCitizenVisible !== false
              };
            } else {
              merged[code] = { ...defaults[code] };
            }
          });

          // Custom remote added countries if any
          Object.keys(remoteConfigs).forEach(code => {
            if (!merged[code]) {
              const remote = remoteConfigs[code] as CountryConfig;
              merged[code] = {
                ...remote,
                code,
                active: remote.status === 'ACTIVE',
                isCitizenVisible: remote.isCitizenVisible !== false
              };
            }
          });

          inMemoryCountries = merged;
          onUpdate(merged);
        },
        (error) => {
          console.warn('[CountryRegistry] Firestore sync error, falling back to cache:', error);
          if (onError) onError(error);
          onUpdate({ ...inMemoryCountries });
        }
      );

      return unsubscribe;
    } catch (err) {
      console.warn('[CountryRegistry] Error subscribing to countries:', err);
      onUpdate({ ...inMemoryCountries });
      return () => {};
    }
  }

  /**
   * Save country configuration to Firestore
   */
  static async saveCountryConfig(
    countryCode: string,
    config: Partial<CountryConfig>,
    founderEmail: string = 'jhs.kmj7@gmail.com'
  ): Promise<boolean> {
    const existing = inMemoryCountries[countryCode] || {
      code: countryCode,
      name: countryCode,
      flag: '🌍',
      phoneCode: '+000',
      active: true,
      status: 'ACTIVE'
    };

    const status: CountryStatus = config.status || existing.status;
    const isCitizenVisible = config.isCitizenVisible !== undefined ? config.isCitizenVisible : (existing.isCitizenVisible !== false);
    const updated: CountryConfig = {
      ...existing,
      ...config,
      code: countryCode,
      status,
      active: status === 'ACTIVE',
      isCitizenVisible: isCitizenVisible !== false,
      updatedAt: new Date().toISOString(),
      updatedBy: founderEmail
    };

    const prevStatus = existing.status;
    const newStatus = updated.status;
    inMemoryCountries[countryCode] = updated;

    // Log to Audit trail
    try {
      await AuditLogRepository.logDeploymentAction({
        targetType: 'COUNTRY',
        targetId: countryCode,
        targetName: updated.name || countryCode,
        action: prevStatus !== newStatus ? `Changement statut territoire (${prevStatus} -> ${newStatus})` : 'Mise à jour configuration territoire',
        previousValue: { status: prevStatus, active: existing.active, isCitizenVisible: existing.isCitizenVisible, statusBadge: existing.statusBadge },
        newValue: { status: newStatus, active: updated.active, isCitizenVisible: updated.isCitizenVisible, statusBadge: updated.statusBadge },
        founderEmail
      });
    } catch (auditErr) {
      console.warn('[CountryRegistry] Audit logging error:', auditErr);
    }

    if (!db) {
      return true;
    }

    try {
      const docRef = doc(db, COLLECTION_NAME, countryCode);
      await setDoc(docRef, updated, { merge: true });
      return true;
    } catch (err) {
      console.error(`[CountryRegistry] Failed to save country ${countryCode} to Firestore:`, err);
      throw err;
    }
  }

  /**
   * Reset single country to default
   */
  static async resetCountryToDefault(
    countryCode: string,
    founderEmail: string = 'jhs.kmj7@gmail.com'
  ): Promise<boolean> {
    const defaults = getDefaultCountryConfigs();
    const def = defaults[countryCode];
    if (!def) return false;
    return this.saveCountryConfig(countryCode, def, founderEmail);
  }
}
