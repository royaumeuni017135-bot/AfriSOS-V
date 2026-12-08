import { useFounderModeActive } from '../hooks/useFounderMode';
import React, { createContext, useContext, useState, useEffect, useMemo, ReactNode } from 'react';
import { CountryConfig, CountryStatus } from '../types/countryRegistry';
import { CountryRegistryRepository } from '../repositories/CountryRegistryRepository';
import { useAuth } from './AuthContext';
import { PublicationService } from '../services/PublicationService';
import { isSupremeFounder } from '../config/founder';

interface CountryRegistryContextType {
  countries: Record<string, CountryConfig>;
  countriesList: CountryConfig[];
  visibleCountriesList: CountryConfig[];
  loading: boolean;
  isSuperFounder: boolean;
  getCountry: (code: string) => CountryConfig | undefined;
  isCountryVisible: (code: string) => boolean;
  isCountryCitizenVisible: (code: string) => boolean;
  updateCountry: (code: string, partial: Partial<CountryConfig>) => Promise<boolean>;
  setCountryStatus: (code: string, status: CountryStatus) => Promise<boolean>;
  setCountryVisibility: (code: string, isCitizenVisible: boolean) => Promise<boolean>;
  resetCountry: (code: string) => Promise<boolean>;
}

const CountryRegistryContext = createContext<CountryRegistryContextType | undefined>(undefined);

export const CountryRegistryProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user, firebaseUser } = useAuth();
  const founderModeActive = useFounderModeActive();
  
  // Super founder verification
  const isSuperFounder = useMemo(() => {
    const email = (firebaseUser?.email || user?.email || '').toLowerCase().trim();
    if (!founderModeActive) return false;
    if (isSupremeFounder(user)) return true;
    if (user?.role === 'FOUNDER' || (user as any)?.displayRole === 'COFOUNDER' || (user as any)?.isFounder || (user as any)?.isCoFounder) return true;
    return PublicationService.isFounder(email, user);
  }, [firebaseUser?.email, user, founderModeActive]);

  const [countries, setCountries] = useState<Record<string, CountryConfig>>(
    CountryRegistryRepository.getCountriesFromCache()
  );
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = CountryRegistryRepository.subscribeCountries(
      (updated) => {
        setCountries(updated);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return () => unsubscribe();
  }, []);

  const countriesList = useMemo(() => {
    return Object.values(countries);
  }, [countries]);

  // Countries visible to current user (for Founder: all countries; for citizens: non-HIDDEN and isCitizenVisible !== false)
  const visibleCountriesList = useMemo(() => {
    if (isSuperFounder) {
      return countriesList;
    }
    return countriesList.filter(c => c.isCitizenVisible !== false && c.status !== 'HIDDEN');
  }, [countriesList, isSuperFounder]);

  const getCountry = (code: string): CountryConfig | undefined => {
    return countries[code];
  };

  const isCountryVisible = (code: string): boolean => {
    if (isSuperFounder) return true;
    const c = getCountry(code);
    return Boolean(c && c.status !== 'HIDDEN' && c.isCitizenVisible !== false);
  };

  const isCountryCitizenVisible = (code: string): boolean => {
    if (isSuperFounder) return true;
    const c = getCountry(code);
    if (!c) return false;
    return c.isCitizenVisible !== false && c.status !== 'HIDDEN';
  };

  const founderEmail = firebaseUser?.email || user?.email || 'SUPREME_FOUNDER';

  const updateCountry = async (code: string, partial: Partial<CountryConfig>): Promise<boolean> => {
    return CountryRegistryRepository.saveCountryConfig(code, partial, founderEmail);
  };

  const setCountryStatus = async (code: string, status: CountryStatus): Promise<boolean> => {
    return CountryRegistryRepository.saveCountryConfig(code, { status }, founderEmail);
  };

  const setCountryVisibility = async (code: string, isCitizenVisible: boolean): Promise<boolean> => {
    return CountryRegistryRepository.saveCountryConfig(code, { isCitizenVisible }, founderEmail);
  };

  const resetCountry = async (code: string): Promise<boolean> => {
    return CountryRegistryRepository.resetCountryToDefault(code, founderEmail);
  };

  return (
    <CountryRegistryContext.Provider
      value={{
        countries,
        countriesList,
        visibleCountriesList,
        loading,
        isSuperFounder,
        getCountry,
        isCountryVisible,
        isCountryCitizenVisible,
        updateCountry,
        setCountryStatus,
        setCountryVisibility,
        resetCountry
      }}
    >
      {children}
    </CountryRegistryContext.Provider>
  );
};

export const useCountryRegistry = (): CountryRegistryContextType => {
  const context = useContext(CountryRegistryContext);
  if (!context) {
    const cache = CountryRegistryRepository.getCountriesFromCache();
    const list = Object.values(cache);
    return {
      countries: cache,
      countriesList: list,
      visibleCountriesList: list.filter(c => c.isCitizenVisible !== false && c.status !== 'HIDDEN'),
      loading: false,
      isSuperFounder: false,
      getCountry: (code: string) => cache[code],
      isCountryVisible: (code: string) => cache[code]?.status !== 'HIDDEN' && cache[code]?.isCitizenVisible !== false,
      isCountryCitizenVisible: (code: string) => cache[code]?.isCitizenVisible !== false && cache[code]?.status !== 'HIDDEN',
      updateCountry: async () => false,
      setCountryStatus: async () => false,
      setCountryVisibility: async () => false,
      resetCountry: async () => false
    };
  }
  return context;
};
