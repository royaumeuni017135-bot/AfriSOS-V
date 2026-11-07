import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import fs from 'fs';
import path from 'path';

// Mocks Firestore pour tester le worker
import {
  evaluateProactiveAlerts,
  notifyWatchedPlacesForIncident,
  resetProactiveAlertsRunningForTest,
  getIsProactiveAlertsRunning
} from '../../server/workers/proactiveAlertWorker';

import { SOSModal } from '../components/SOSModal';
import { SOSRepository } from '../repositories/SOSRepository';
import { EmergencyContactRepository } from '../repositories/EmergencyContactRepository';
import { AuthProvider } from '../context/AuthContext';
import { ModuleRegistryProvider } from '../context/ModuleRegistryContext';
import { CityPreset, SOSAlertData } from '../types';

const mockCity: CityPreset = {
  id: 'abidjan',
  name: 'Abidjan',
  lat: 5.3364,
  lng: -4.0267,
  country: "Côte d'Ivoire",
  flag: '🇨🇮',
  zoom: 12,
  districts: ['Cocody', 'Plateau', 'Yopougon']
};

const renderWithProviders = (ui: React.ReactElement) => {
  return render(
    <AuthProvider>
      <ModuleRegistryProvider>
        {ui}
      </ModuleRegistryProvider>
    </AuthProvider>
  );
};

describe('Lieux surveillés & Résilience Hors-Ligne', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    resetProactiveAlertsRunningForTest();
    SOSRepository.resetAutoSyncForTests();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('(a) un incident avec watchedPlacesNotifiedAt n\'est pas retraité', async () => {
    const favoritePlacesGetSpy = vi.fn().mockResolvedValue({
      empty: false,
      docs: [
        {
          id: 'place_1',
          data: () => ({
            userId: 'user_alpha',
            lat: 5.336,
            lng: -4.026,
            alertRadiusKm: 2,
            active: true,
            customName: 'Maison Cocody'
          }),
          ref: { parent: { parent: { id: 'user_alpha' } } }
        }
      ]
    });

    const notifSetSpy = vi.fn().mockResolvedValue(true);
    const notifGetSpy = vi.fn().mockResolvedValue({ exists: false });

    const nowIso = new Date().toISOString();
    const incidentWithNotif = {
      id: 'inc_already_notified',
      data: () => ({
        type: 'accident',
        title: 'Accident Carrefour Duncan',
        severity: 'modere',
        createdAt: nowIso,
        watchedPlacesNotifiedAt: '2026-11-07T05:00:00.000Z',
        location: { lat: 5.336, lng: -4.026 }
      })
    };

    const incidentNew = {
      id: 'inc_brand_new',
      data: () => ({
        type: 'incendie',
        title: 'Feu de broussaille',
        severity: 'modere',
        createdAt: nowIso,
        location: { lat: 5.336, lng: -4.026 }
      })
    };

    const runTransactionSpy = vi.fn().mockImplementation(async (callback: any) => {
      const transaction = {
        get: vi.fn().mockResolvedValue({
          exists: true,
          data: () => ({ ...incidentNew.data() })
        }),
        update: vi.fn()
      };
      await callback(transaction);
      return true;
    });

    const mockAdminDb: any = {
      collection: (colName: string) => {
        if (colName === 'incidents') {
          return {
            where: (field: string, op: string, val: any) => {
              expect(field).toBe('createdAt');
              expect(op).toBe('>=');
              return {
                limit: (lim: number) => {
                  expect(lim).toBe(300);
                  return {
                    get: vi.fn().mockResolvedValue({
                      docs: [incidentWithNotif, incidentNew]
                    })
                  };
                }
              };
            },
            doc: (docId: string) => ({ id: docId })
          };
        }
        if (colName === 'users') {
          return {
            doc: (uid: string) => ({
              collection: (subCol: string) => ({
                doc: (notifId: string) => ({
                  get: notifGetSpy,
                  set: notifSetSpy
                })
              })
            })
          };
        }
        return {};
      },
      collectionGroup: (groupName: string) => {
        if (groupName === 'favoritePlaces') {
          return { get: favoritePlacesGetSpy };
        }
        if (groupName === 'raphaelMemory') {
          return { get: vi.fn().mockResolvedValue({ docs: [] }) };
        }
        return { get: vi.fn().mockResolvedValue({ docs: [] }) };
      },
      runTransaction: runTransactionSpy
    };

    const result = await evaluateProactiveAlerts(mockAdminDb, null);

    // Seul le nouvel incident a été notifié
    expect(result.alertsSent).toBe(1);
    expect(runTransactionSpy).toHaveBeenCalledTimes(1);
    expect(notifSetSpy).toHaveBeenCalledTimes(1);

    // Vérification supplémentaire : si TOUS les incidents ont déjà watchedPlacesNotifiedAt, favoritePlaces n'est PAS lu
    favoritePlacesGetSpy.mockClear();
    const mockAdminDbOnlyNotified: any = {
      collection: () => ({
        where: () => ({
          limit: () => ({
            get: vi.fn().mockResolvedValue({
              docs: [incidentWithNotif]
            })
          })
        })
      }),
      collectionGroup: (groupName: string) => {
        if (groupName === 'favoritePlaces') {
          return { get: favoritePlacesGetSpy };
        }
        return { get: vi.fn().mockResolvedValue({ docs: [] }) };
      }
    };

    const result2 = await evaluateProactiveAlerts(mockAdminDbOnlyNotified, null);
    expect(result2.alertsSent).toBe(0);
    expect(favoritePlacesGetSpy).not.toHaveBeenCalled();
  });

  it('(b) une exécution avec N incidents ne fait qu\'une lecture de favoritePlaces', async () => {
    const favoritePlacesGetSpy = vi.fn().mockResolvedValue({
      empty: false,
      docs: [
        {
          id: 'place_cocody',
          data: () => ({
            userId: 'user_beta',
            lat: 5.340,
            lng: -4.020,
            alertRadiusKm: 3,
            active: true,
            customName: 'Bureau'
          }),
          ref: { parent: { parent: { id: 'user_beta' } } }
        }
      ]
    });

    const nowIso = new Date().toISOString();
    // 3 incidents simultanés non encore notifiés
    const incidents = [
      {
        id: 'inc_1',
        data: () => ({
          type: 'accident',
          title: 'Accident 1',
          createdAt: nowIso,
          location: { lat: 5.340, lng: -4.020 }
        })
      },
      {
        id: 'inc_2',
        data: () => ({
          type: 'danger',
          title: 'Danger 2',
          createdAt: nowIso,
          location: { lat: 5.341, lng: -4.021 }
        })
      },
      {
        id: 'inc_3',
        data: () => ({
          type: 'trafic',
          title: 'Embouteillage 3',
          createdAt: nowIso,
          location: { lat: 5.339, lng: -4.019 }
        })
      }
    ];

    const mockAdminDb: any = {
      collection: (col: string) => {
        if (col === 'incidents') {
          return {
            where: () => ({
              limit: () => ({
                get: vi.fn().mockResolvedValue({ docs: incidents })
              })
            }),
            doc: (id: string) => ({ id })
          };
        }
        if (col === 'users') {
          return {
            doc: () => ({
              collection: () => ({
                doc: () => ({
                  get: vi.fn().mockResolvedValue({ exists: false }),
                  set: vi.fn().mockResolvedValue(true)
                })
              })
            })
          };
        }
        return {};
      },
      collectionGroup: (group: string) => {
        if (group === 'favoritePlaces') {
          return { get: favoritePlacesGetSpy };
        }
        return { get: vi.fn().mockResolvedValue({ docs: [] }) };
      },
      runTransaction: vi.fn().mockImplementation(async (cb: any) => {
        await cb({
          get: vi.fn().mockResolvedValue({ exists: true, data: () => ({}) }),
          update: vi.fn()
        });
      })
    };

    const result = await evaluateProactiveAlerts(mockAdminDb, null);

    // Les 3 incidents ont été traités
    expect(result.alertsSent).toBe(3);
    // Mais favoritePlaces n'a été lu STRICTEMENT QU'UNE SEULE FOIS
    expect(favoritePlacesGetSpy).toHaveBeenCalledTimes(1);
  });

  it('(c) la navigation hors ligne renvoie le shell après 4 s', async () => {
    const swPath = path.join(process.cwd(), 'public', 'sw.js');
    const swContent = fs.readFileSync(swPath, 'utf-8');

    // 1. Vérification statique dans public/sw.js
    expect(swContent).toContain("event.request.mode === 'navigate'");
    expect(swContent).toContain('4000');
    expect(swContent).toContain("caches.match('/')");
    expect(swContent).toContain("caches.match('/index.html')");
    expect(swContent).toContain('Promise.race');

    // 2. Simulation dynamique de la logique Service Worker
    vi.useFakeTimers();

    const cachedShellResponse = new Response('<!doctype html><html><body>Shell en cache</body></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' }
    });

    const mockCaches = {
      match: vi.fn().mockImplementation((url: string) => {
        if (url === '/' || url === '/index.html') {
          return Promise.resolve(cachedShellResponse);
        }
        return Promise.resolve(null);
      }),
      open: vi.fn().mockResolvedValue({
        put: vi.fn()
      })
    };

    // Requête réseau qui pend (répond après 10 secondes)
    let networkCompleted = false;
    const slowNetworkPromise = new Promise<Response>((resolve) => {
      setTimeout(() => {
        networkCompleted = true;
        resolve(new Response('<!doctype html><html><body>Réseau tardif</body></html>', { status: 200 }));
      }, 10000);
    });

    // Reproduit fidèlement la fonction installée dans public/sw.js
    async function handleNavigationFetch(request: any): Promise<Response> {
      let timerId: any;
      const networkPromise = slowNetworkPromise.then((networkResponse) => {
        return networkResponse;
      });

      const timeoutPromise = new Promise<Response | null>((resolve) => {
        timerId = setTimeout(async () => {
          const cachedShell = (await mockCaches.match('/')) || (await mockCaches.match('/index.html'));
          if (cachedShell) {
            resolve(cachedShell);
          }
        }, 4000);
      });

      const winner = await Promise.race([networkPromise, timeoutPromise]);
      if (winner) {
        clearTimeout(timerId);
        return winner;
      }
      return await networkPromise;
    }

    const navigationPromise = handleNavigationFetch({ mode: 'navigate', headers: new Headers({ accept: 'text/html' }) });

    // Avance de 4 secondes
    await act(async () => {
      vi.advanceTimersByTime(4000);
      await Promise.resolve();
    });

    const resolvedResponse = await navigationPromise;
    expect(resolvedResponse).toBe(cachedShellResponse);
    const bodyText = await resolvedResponse.text();
    expect(bodyText).toContain('Shell en cache');

    // La requête réseau n'a pas été annulée et continue en arrière-plan
    expect(networkCompleted).toBe(false);
    await act(async () => {
      vi.advanceTimersByTime(6000);
      await Promise.resolve();
    });
    expect(networkCompleted).toBe(true);

    vi.useRealTimers();
  });

  it('(d) SOS hors ligne puis retour du réseau : un seul appel notify-contacts, aucun appel au-delà de 30 minutes', async () => {
    vi.useFakeTimers();
    vi.spyOn(EmergencyContactRepository, 'getAll').mockReturnValue([
      { id: 'c1', name: 'Maman', relation: 'Parent', phone: '+22507000001', whatsappEnabled: true },
      { id: 'c2', name: 'Papa', relation: 'Parent', phone: '+22507000002', whatsappEnabled: true }
    ]);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        results: [{ contactId: 'c1', status: 'envoyé', ok: true }],
        sentCount: 1
      })
    });
    vi.stubGlobal('fetch', fetchMock);

    // Initialise l'écouteur automatique du repository
    SOSRepository.initAutoSync();

    // 1. CAS A : SOS actif créé il y a 10 minutes (< 30 min), hors ligne, contacts non confirmés
    const tenMinutesAgoIso = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const offlineSOS: SOSAlertData = {
      id: 'sos_offline_123',
      userId: 'user_test',
      userName: 'Kouassi',
      city: 'Abidjan',
      emergencyType: 'SECURITY',
      status: 'QUEUED_OFFLINE',
      locationAvailable: true,
      timestamp: tenMinutesAgoIso,
      createdAt: tenMinutesAgoIso,
      updatedAt: tenMinutesAgoIso,
      batteryAvailable: true,
      networkStatus: 'offline',
      emergencyContactsNotified: ['c1', 'c2'],
      syncedToCloud: false,
      contactsNotificationConfirmed: false,
      contactsNotificationAttempted: false
    };

    SOSRepository.setActiveSOS(offlineSOS);

    // Simulation du retour du réseau
    Object.defineProperty(navigator, 'onLine', { value: true, writable: true });
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await vi.advanceTimersByTimeAsync(100);
    });

    // Exactement UN appel vers /api/sos/notify-contacts avec le bon corps
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/sos/notify-contacts',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"sosId":"sos_offline_123"')
      })
    );

    // Un 2e événement 'online' (ou tentative répétée) ne rappelle PAS /api/sos/notify-contacts
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // 2. CAS B : SOS actif créé il y a 35 minutes (> 30 min)
    fetchMock.mockClear();
    SOSRepository.resetAutoSyncForTests();
    SOSRepository.initAutoSync();

    const thirtyFiveMinutesAgoIso = new Date(Date.now() - 35 * 60 * 1000).toISOString();
    const expiredSOS: SOSAlertData = {
      id: 'sos_expired_456',
      userId: 'user_test',
      userName: 'Kouassi',
      city: 'Abidjan',
      emergencyType: 'SECURITY',
      status: 'QUEUED_OFFLINE',
      locationAvailable: true,
      timestamp: thirtyFiveMinutesAgoIso,
      createdAt: thirtyFiveMinutesAgoIso,
      updatedAt: thirtyFiveMinutesAgoIso,
      batteryAvailable: true,
      networkStatus: 'offline',
      emergencyContactsNotified: ['c1'],
      syncedToCloud: false,
      contactsNotificationConfirmed: false,
      contactsNotificationAttempted: false
    };

    SOSRepository.setActiveSOS(expiredSOS);

    // Rendu du modal SOS
    const { unmount } = renderWithProviders(
      <SOSModal isOpen={true} onClose={vi.fn()} selectedCity={mockCity} />
    );

    await act(async () => {
      await Promise.resolve();
    });

    // Retour du réseau au-delà de 30 minutes
    await act(async () => {
      window.dispatchEvent(new Event('online'));
      await vi.advanceTimersByTimeAsync(100);
    });

    // AUCUN appel vers /api/sos/notify-contacts
    expect(fetchMock).not.toHaveBeenCalled();

    // Affichage dans l'écran SOS du message requis
    expect(screen.getByText('Réseau revenu : prévenez vos proches manuellement')).toBeDefined();

    unmount();
    vi.useRealTimers();
  });
});
