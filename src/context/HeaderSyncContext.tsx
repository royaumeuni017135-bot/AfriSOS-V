import React, { createContext, useContext } from 'react';
import { useHeaderSync, HeaderSyncData } from '../hooks/useHeaderSync';

const HeaderSyncContext = createContext<HeaderSyncData | null>(null);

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
  if (!ctx) {
    throw new Error('useHeaderSyncContext must be used within a HeaderSyncProvider');
  }
  return ctx;
};
