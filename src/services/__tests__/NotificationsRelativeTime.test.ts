import { describe, it, expect, beforeEach } from 'vitest';
import { formatTimeAgo, getNotificationTimeAgo, parseTimestampToMs } from '../../utils/storage';
import { NotificationRepository } from '../../repositories/NotificationRepository';

describe('Notifications Relative Time Calculation', () => {
  const fixedNow = new Date('2026-11-03T12:00:00.000Z').getTime();

  beforeEach(() => {
    localStorage.clear();
  });

  it('1. notification créée il y a 5 minutes affiche "Il y a 5 min" et non "À l\'instant"', () => {
    const fiveMinAgoIso = new Date(fixedNow - 5 * 60 * 1000).toISOString();
    const notif = {
      id: `notif_${fixedNow - 5 * 60 * 1000}_abcd`,
      createdAt: fiveMinAgoIso,
      timeAgo: "À l'instant" // ancienne valeur figée
    };

    const result = getNotificationTimeAgo(notif, fixedNow);
    expect(result).toBe('Il y a 5 min');
    expect(result).not.toBe("À l'instant");
  });

  it('2. notification créée il y a 3h affiche "Il y a 3 h" et non "À l\'instant"', () => {
    const threeHoursAgoIso = new Date(fixedNow - 3 * 60 * 60 * 1000).toISOString();
    const notif = {
      id: `notif_${fixedNow - 3 * 60 * 60 * 1000}_efgh`,
      createdAt: threeHoursAgoIso,
      timeAgo: "À l'instant" // ancienne valeur figée
    };

    const result = getNotificationTimeAgo(notif, fixedNow);
    expect(result).toBe('Il y a 3 h');
    expect(result).not.toBe("À l'instant");
  });

  it('3. supporte les Timestamps Firestore ({ seconds, nanoseconds } et { _seconds, _nanoseconds }) ainsi que les nombres epoch', () => {
    const threeHoursAgoSec = Math.floor((fixedNow - 3 * 60 * 60 * 1000) / 1000);

    expect(formatTimeAgo({ seconds: threeHoursAgoSec, nanoseconds: 0 }, fixedNow)).toBe('Il y a 3 h');
    expect(formatTimeAgo({ _seconds: threeHoursAgoSec, _nanoseconds: 0 }, fixedNow)).toBe('Il y a 3 h');
    expect(formatTimeAgo(fixedNow - 5 * 60 * 1000, fixedNow)).toBe('Il y a 5 min');
  });

  it('4. NotificationRepository.add enregistre createdAt et NotificationRepository.getAll recalcule dynamiquement timeAgo', () => {
    const twoHoursAgoIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    NotificationRepository.add({
      title: 'Alerte Test',
      message: 'Message test',
      type: 'alert',
      createdAt: twoHoursAgoIso
    });

    const all = NotificationRepository.getAll();
    expect(all.length).toBe(1);
    expect(all[0].createdAt).toBe(twoHoursAgoIso);
    expect(all[0].timeAgo).toBe('Il y a 2 h');
  });

  it('5. récupère la date depuis notif_<timestamp>_... si une ancienne notification en localStorage n\'avait pas de champ createdAt', () => {
    const tenMinAgoMs = fixedNow - 10 * 60 * 1000;
    const legacyNotif = {
      id: `notif_${tenMinAgoMs}_xy12`,
      title: 'Ancienne notif sans createdAt',
      message: 'Corps',
      type: 'system',
      timeAgo: "À l'instant",
      read: false
    };

    expect(getNotificationTimeAgo(legacyNotif, fixedNow)).toBe('Il y a 10 min');
    expect(parseTimestampToMs(tenMinAgoMs)).toBe(tenMinAgoMs);
  });

  it('6. Lieux surveillés : crée une notification réelle quand un incident survient à moins de 2 km et ignore ceux au-delà de 2 km', async () => {
    const { ProtectedTripRepository } = await import('../../repositories/ProtectedTripRepository');
    const { AlertEngine } = await import('../AlertCommandCenter');

    await ProtectedTripRepository.saveFavoritePlace({
      id: 'fav_domicile_cocody',
      label: 'Domicile (Cocody)',
      customName: 'Domicile (Cocody)',
      address: 'Cocody Riviera 2, Abidjan',
      city: 'Abidjan',
      lat: 5.3480,
      lng: -3.9850,
      alertRadiusKm: 2,
      active: true
    });

    // Incident à ~400m du Domicile (< 2 km)
    AlertEngine.evaluateWatchedPlacesForIncident({
      id: 'inc_near_1',
      type: 'incendie',
      title: 'Incendie signalé',
      description: 'Fumée importante',
      severity: 'eleve',
      createdAt: new Date().toISOString(),
      location: {
        lat: 5.3500,
        lng: -3.9840,
        city: 'Abidjan',
        district: 'Cocody',
        addressName: 'Riviera 2'
      },
      confirmationsCount: 1,
      contestationsCount: 0,
      confirmerIds: [],
      contesterIds: [],
      confidenceStatus: 'en_verification',
      authorName: 'Veilleur-100-200',
      updatedAt: new Date().toISOString(),
      authorLevel: 'Nouveau'
    });

    const notifsAfterNear = NotificationRepository.getAll();
    expect(notifsAfterNear.length).toBe(1);
    expect(notifsAfterNear[0].message).toContain(
      '⚠️ Incident signalé près de votre lieu surveillé Domicile (Cocody) : Incendie'
    );
    expect(notifsAfterNear[0].metadata?.isWatchedPlaceAlert).toBe(true);

    // Incident à ~10 km (Yopougon, > 2 km) -> ne doit PAS déclencher d'alerte Lieu surveillé
    AlertEngine.evaluateWatchedPlacesForIncident({
      id: 'inc_far_2',
      type: 'accident',
      title: 'Collision',
      description: 'Embouteillage',
      severity: 'modere',
      createdAt: new Date().toISOString(),
      location: {
        lat: 5.3370,
        lng: -4.0680,
        city: 'Abidjan',
        district: 'Yopougon',
        addressName: 'Carrefour Sable'
      },
      confirmationsCount: 1,
      contestationsCount: 0,
      confirmerIds: [],
      contesterIds: [],
      confidenceStatus: 'en_verification',
      authorName: 'Veilleur-100-201',
      updatedAt: new Date().toISOString(),
      authorLevel: 'Nouveau'
    });

    expect(NotificationRepository.getAll().length).toBe(1);
  });
});
