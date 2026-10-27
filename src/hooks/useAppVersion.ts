import { useState, useEffect } from 'react';
import { APP_VERSION, BUILD_TIME } from '../config/appVersion';
import { AppVersionService } from '../services/appVersionService';

export interface AppVersionState {
  version: string;
  buildTime: string;
  notes?: string;
  isOverridden: boolean;
  displayVersion: string;
}

/**
 * Hook universel réactif pour la version applicative unique AfriSOS.
 * Source de vérité : publicConfig/appVersion (gouvernance Fondateur en temps réel),
 * avec repli instantané sur APP_VERSION et BUILD_TIME issus du build package.json.
 */
export function useAppVersion(): AppVersionState {
  const [versionState, setVersionState] = useState<AppVersionState>(() => {
    // Lecture synchrone du cache pour éviter tout scintillement ou délai au montage
    const cached = AppVersionService.getCachedPublicAppVersion();
    if (cached?.currentVersion) {
      return {
        version: cached.currentVersion,
        buildTime: cached.buildTime || BUILD_TIME,
        notes: cached.notes,
        isOverridden: cached.currentVersion !== APP_VERSION,
        displayVersion: `v${cached.currentVersion}`
      };
    }
    return {
      version: APP_VERSION,
      buildTime: BUILD_TIME,
      notes: undefined,
      isOverridden: false,
      displayVersion: `v${APP_VERSION}`
    };
  });

  useEffect(() => {
    const unsub = AppVersionService.subscribePublicAppVersion((config) => {
      if (config && config.currentVersion) {
        setVersionState({
          version: config.currentVersion,
          buildTime: config.buildTime || BUILD_TIME,
          notes: config.notes,
          isOverridden: config.currentVersion !== APP_VERSION,
          displayVersion: `v${config.currentVersion}`
        });
      } else {
        setVersionState({
          version: APP_VERSION,
          buildTime: BUILD_TIME,
          notes: undefined,
          isOverridden: false,
          displayVersion: `v${APP_VERSION}`
        });
      }
    });

    return () => unsub();
  }, []);

  return versionState;
}
