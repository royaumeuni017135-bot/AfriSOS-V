import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Service Worker Push Handlers & Tag Stability (push-handlers.js)', () => {
  let swCode: string;

  beforeEach(() => {
    swCode = fs.readFileSync(path.resolve(__dirname, '../../public/push-handlers.js'), 'utf-8');
  });

  it('1. Le code de storeLastPushMetadata ne rejette jamais et gère les erreurs en douceur', () => {
    expect(swCode).toContain('storeLastPushMetadata');
    // Vérifie qu'il y a un resolve doux sans propagation d'erreur
    expect(swCode).toContain('IndexedDB storage failed (safe ignored)');
    // Vérifie que Promise.all([storagePromise, notificationPromise]) n'existe plus pour éviter de faire échouer le push après showNotification
    expect(swCode).not.toContain('Promise.all([storagePromise');
  });

  it('2. La notification de secours (Nouvelle alerte) ne s affiche QUE si la notification principale n a pas été appelée', async () => {
    // Simuler le contexte SW
    const shownNotifications: Array<{ title: string; options: any }> = [];
    const showNotificationMock = vi.fn().mockImplementation((title: string, options: any) => {
      shownNotifications.push({ title, options });
      return Promise.resolve();
    });

    let pushListener: any = null;
    const fakeSelf: any = {
      addEventListener: vi.fn((event: string, handler: any) => {
        if (event === 'push') pushListener = handler;
      }),
      registration: {
        showNotification: showNotificationMock
      },
      clients: {
        matchAll: vi.fn().mockResolvedValue([])
      }
    };

    // Évaluer le code du SW dans un bac à sable avec faux self et IndexedDB qui échoue
    const sandbox = new Function('self', 'indexedDB', swCode);
    sandbox(fakeSelf, {
      open: () => {
        throw new Error('IndexedDB blocked in private mode');
      }
    });

    expect(pushListener).toBeDefined();

    // Déclencher un push normal
    const fakePushEvent: any = {
      data: {
        json: () => ({
          title: 'Signalement confirmé',
          body: 'Quelqu’un a confirmé votre signalement',
          tag: 'afrisos_notif_reaction_like_pub123',
          type: 'REACTION'
        })
      },
      waitUntil: vi.fn((promise: Promise<any>) => promise)
    };

    await fakePushEvent.waitUntil(pushListener(fakePushEvent));

    // Doit avoir affiché UNIQUEMENT la vraie notification, JAMAIS le fallback
    expect(showNotificationMock).toHaveBeenCalledTimes(1);
    expect(shownNotifications).toHaveLength(1);
    expect(shownNotifications[0].title).toBe('Signalement confirmé');
    expect(shownNotifications[0].options.tag).toBe('afrisos_notif_reaction_like_pub123');
    expect(shownNotifications[0].options.body).toBe('Quelqu’un a confirmé votre signalement');
  });

  it('3. Si showNotification principal échoue réellement (ex: permission refusée par le système), le fallback tente de s afficher', async () => {
    const shownNotifications: Array<{ title: string; options: any }> = [];
    let callCount = 0;
    const showNotificationMock = vi.fn().mockImplementation((title: string, options: any) => {
      callCount++;
      if (callCount === 1) {
        return Promise.reject(new Error('Permission or OS window error'));
      }
      shownNotifications.push({ title, options });
      return Promise.resolve();
    });

    let pushListener: any = null;
    const fakeSelf: any = {
      addEventListener: vi.fn((event: string, handler: any) => {
        if (event === 'push') pushListener = handler;
      }),
      registration: {
        showNotification: showNotificationMock
      }
    };

    const sandbox = new Function('self', 'indexedDB', swCode);
    sandbox(fakeSelf, null);

    const fakePushEvent: any = {
      data: {
        json: () => ({
          title: 'Alerte test',
          body: 'Corps test'
        })
      },
      waitUntil: vi.fn((promise: Promise<any>) => promise)
    };

    await fakePushEvent.waitUntil(pushListener(fakePushEvent));

    // 1er appel a échoué -> 2e appel (fallback) a été tenté
    expect(showNotificationMock).toHaveBeenCalledTimes(2);
    expect(shownNotifications).toHaveLength(1);
    expect(shownNotifications[0].title).toBe('AfriSOS');
    expect(shownNotifications[0].options.body).toBe('Nouvelle alerte');
    expect(shownNotifications[0].options.tag).toBe('afrisos_fallback');
  });

  it('4. Tag stable : deux push avec le même identifiant/tag partagent le même tag stable pour remplacer la notification précédente', async () => {
    const shownNotifications: Array<{ title: string; options: any }> = [];
    const showNotificationMock = vi.fn().mockImplementation((title: string, options: any) => {
      shownNotifications.push({ title, options });
      return Promise.resolve();
    });

    let pushListener: any = null;
    const fakeSelf: any = {
      addEventListener: vi.fn((event: string, handler: any) => {
        if (event === 'push') pushListener = handler;
      }),
      registration: {
        showNotification: showNotificationMock
      }
    };

    const sandbox = new Function('self', 'indexedDB', swCode);
    sandbox(fakeSelf, null);

    // Push 1 : Réaction sur une publication (ex: 1er like)
    const push1: any = {
      data: {
        json: () => ({
          title: 'Signalement confirmé',
          body: '1 personne a confirmé votre signalement',
          tag: 'afrisos_notif_reaction_like_pub_456',
          data: { notificationId: 'reaction_like_pub_456' }
        })
      },
      waitUntil: vi.fn((p: Promise<any>) => p)
    };

    // Push 2 : Deuxième réaction (ex: 2e like groupé)
    const push2: any = {
      data: {
        json: () => ({
          title: 'Signalement confirmé',
          body: '2 personnes ont confirmé votre signalement',
          tag: 'afrisos_notif_reaction_like_pub_456',
          data: { notificationId: 'reaction_like_pub_456' }
        })
      },
      waitUntil: vi.fn((p: Promise<any>) => p)
    };

    await push1.waitUntil(pushListener(push1));
    await push2.waitUntil(pushListener(push2));

    expect(shownNotifications).toHaveLength(2);
    // Les deux notifications partagent le même tag, ce qui permet à l'OS/navigateur de remplacer la 1re sans doublon
    expect(shownNotifications[0].options.tag).toBe('afrisos_notif_reaction_like_pub_456');
    expect(shownNotifications[1].options.tag).toBe('afrisos_notif_reaction_like_pub_456');
    expect(shownNotifications[0].options.tag).toBe(shownNotifications[1].options.tag);
  });
});
