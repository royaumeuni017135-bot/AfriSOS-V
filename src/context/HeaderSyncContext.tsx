import React, { createContext, useContext } from 'react';
import { useHeaderSync, HeaderSyncData } from '../hooks/useHeaderSync';

const defaultHeaderSyncData: HeaderSyncData = {
  locationStatus: 'INITIALIZING',
  locationText: 'Localisation en cours…',
  coords: null,
  detectedCommune: null,
  detectedMetropole: null,
  territoryChain: null,
  weatherStatus: 'LOADING',
  weatherText: 'Météo indisponible',
  weatherData: null,
  localTimeStr: '',
  alertsStatus: 'LOADING',
  alertsText: 'État des alertes indisponible',
  activeAlertsCount: 0,
  criticalAlertsCount: 0,
};

const HeaderSyncContext = createContext<HeaderSyncData>(defaultHeaderSyncData);

export const HeaderSyncProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const syncData = useHeaderSync();
  return (
    <HeaderSyncContext.Provider value={syncData}>
      {children}
    </HeaderSyncContext.Provider>
  );
};

export const useHeaderSyncContext = (): HeaderSyncData => {
  const ctx = useContext(HeaderSyncContext);
  return ctx || defaultHeaderSyncData;
};
