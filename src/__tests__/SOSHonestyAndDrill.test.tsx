import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import fs from 'fs';
import path from 'path';

const { mockCollection, mockOnSnapshot, mockDoc, mockSetDoc, mockUpdateDoc } = vi.hoisted(() => ({
  mockCollection: vi.fn((_db: any, ...segments: string[]) => ({ path: segments.join('/') })),
  mockOnSnapshot: vi.fn((..._args: any[]) => vi.fn()),
  mockDoc: vi.fn((_db: any, ...segments: string[]) => ({ path: segments.join('/') })),
  mockSetDoc: vi.fn(),
  mockUpdateDoc: vi.fn()
}));

vi.mock('firebase/firestore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('firebase/firestore')>();
  return {
    ...actual,
    collection: mockCollection,
    onSnapshot: mockOnSnapshot,
    doc: mockDoc,
    setDoc: mockSetDoc,
    updateDoc: mockUpdateDoc
  };
});

vi.mock('../context/ModuleRegistryContext', () => ({
  useSubFeature: () => ({ active: true, visible: true, status: 'ACTIVE' }),
  useModuleStatus: () => ({ active: true, visible: true, status: 'ACTIVE' })
}));

vi.mock('../config/founder', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../config/founder')>();
  return {
    ...actual,
    useSupremeFounderClaim: () => true,
    isSupremeFounder: () => true
  };
});

import { SOSModal, TrustedContactConfirmPublicView, SOS_NO_AUTO_SMS_MESSAGE, formatSosSentSmsMessage } from '../components/SOSModal';
import { SOSRepository } from '../repositories/SOSRepository';
import { EmergencyContactRepository } from '../repositories/EmergencyContactRepository';
import { LocationService } from '../services/LocationService';
import { DeviceStatusService } from '../services/DeviceStatusService';
import { ShareLocationService } from '../services/ShareLocationService';
import { DEFAULT_PRIMARY_GEMINI_MODEL, getPrimaryGeminiModel } from '../services/copilotActions';

const TEST_CITY = {
  id: 'abidjan',
  name: 'Abidjan',
  country: "Côte d'Ivoire",
  lat: 5.3484,
  lng: -4.0305,
  zoom: 12
};

const MOCK_CREATED_SOS = {
  id: 'sos_test_123456',
  userId: 'test_citizen_uid',
  userName: 'Kouadio Marc',
  userAvatar: '',
  userLevel: '1',
  userPhone: '+2250700000000',
  city: 'Abidjan',
  location: {
    lat: 5.3484,
    lng: -4.0305,
    accuracy: 12,
    addressName: 'Cocody Riviera'
  },
  locationAvailable: true,
  timestamp: '2026-10-31T10:00:00.000Z',
  batteryLevel: 82,
  batteryCharging: false,
  batteryAvailable: true,
  networkStatus: 'online' as const,
  destinationRoute: null,
  emergencyType: 'SECURITY' as const,
  status: 'RECEIVED' as const,
  customNote: '',
  emergencyContactsNotified: ['c1', 'c2'],
  syncedToCloud: true,
  createdAt: '2026-10-31T10:00:00.000Z',
  updatedAt: '2026-10-31T10:00:00.000Z'
};

describe('SOS Honnêteté, Notification Fondateur, Écouteur Livraison & Mode Exercice', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    mockCollection.mockClear();
    mockOnSnapshot.mockClear();
    mockSetDoc.mockClear();
    mockUpdateDoc.mockClear();

    vi.spyOn(LocationService, 'getCurrentPosition').mockResolvedValue({
      lat: 5.3484,
      lng: -4.0305,
      accuracy: 12,
      locationAvailable: true,
      addressName: 'Cocody Riviera',
      source: 'gps'
    } as any);

    vi.spyOn(DeviceStatusService, 'getDeviceStatus').mockResolvedValue({
      batteryLevel: 82,
      batteryCharging: false,
      batteryAvailable: true,
      networkStatus: 'online'
    });

    vi.spyOn(ShareLocationService, 'createShare').mockResolvedValue({
      shareId: 'shr_test_999',
      userId: 'test_citizen_uid',
      userName: 'Kouadio',
      coordinates: { lat: 5.3484, lng: -4.0305, accuracy: 12 },
      createdAt: '2026-10-31T10:00:00.000Z',
      expiresAt: '2026-10-31T11:00:00.000Z',
      status: 'ACTIVE'
    } as any);

    vi.spyOn(SOSRepository, 'getActiveSOS').mockReturnValue(null);
    vi.spyOn(SOSRepository, 'triggerSOS').mockResolvedValue({ ...MOCK_CREATED_SOS });
    vi.spyOn(SOSRepository, 'setActiveSOS').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('1. Cas SMS désactivé (disabled: true) : affiche le message honnête de repli sans prétendre avoir transmis au réseau', async () => {
    vi.spyOn(EmergencyContactRepository, 'getAll').mockReturnValue([
      { id: 'c1', name: 'Maman', relation: 'Parent', phone: '+2250701020304', whatsappEnabled: true }
    ]);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: false,
        disabled: true,
        results: [],
        sentCount: 0
      })
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<SOSModal isOpen={true} onClose={vi.fn()} selectedCity={TEST_CITY as any} />);
    await act(async () => {
      await Promise.resolve();
    });

    const triggerBtn = screen.getByRole('button', { name: /DÉCLENCHER LE SOS RÉEL/i });
    fireEvent.click(triggerBtn);

    await act(async () => {
      vi.advanceTimersByTime(3000);
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/sos/notify-contacts',
      expect.objectContaining({ method: 'POST' })
    );
    expect(screen.getByText(SOS_NO_AUTO_SMS_MESSAGE)).toBeTruthy();
    expect(screen.queryByText(/Alerte transmise avec succès au réseau/i)).toBeNull();
  });

  it('2. Cas Quota dépassé (403 plafond mensuel et 429 limite journalière) : affiche le message honnête de repli', async () => {
    vi.spyOn(EmergencyContactRepository, 'getAll').mockReturnValue([
      { id: 'c1', name: 'Maman', relation: 'Parent', phone: '+2250701020304', whatsappEnabled: true }
    ]);

    for (const statusCode of [403, 429]) {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        status: statusCode,
        json: async () => ({ error: 'Quota dépassé' })
      });
      vi.stubGlobal('fetch', fetchMock);

      const { unmount } = render(<SOSModal isOpen={true} onClose={vi.fn()} selectedCity={TEST_CITY as any} />);
      await act(async () => {
        await Promise.resolve();
      });

      fireEvent.click(screen.getByRole('button', { name: /DÉCLENCHER LE SOS RÉEL/i }));

      await act(async () => {
        vi.advanceTimersByTime(3000);
        await Promise.resolve();
      });

      expect(screen.getByText(SOS_NO_AUTO_SMS_MESSAGE)).toBeTruthy();
      unmount();
    }
  });

  it('3. Cas Échec SMS (results en échec ou erreur serveur 500) : affiche le message honnête de repli et marque échec', async () => {
    vi.spyOn(EmergencyContactRepository, 'getAll').mockReturnValue([
      { id: 'c1', name: 'Maman', relation: 'Parent', phone: '+2250701020304', whatsappEnabled: true }
    ]);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: false,
        results: [{ contactId: 'c1', phone: '+2250701020304', status: 'échec', ok: false }],
        sentCount: 0
      })
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<SOSModal isOpen={true} onClose={vi.fn()} selectedCity={TEST_CITY as any} />);
    await act(async () => {
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole('button', { name: /DÉCLENCHER LE SOS RÉEL/i }));

    await act(async () => {
      vi.advanceTimersByTime(3000);
      await Promise.resolve();
    });

    expect(screen.getByText(SOS_NO_AUTO_SMS_MESSAGE)).toBeTruthy();
    expect(screen.getByTestId('sos-notif-status-c1').textContent).toContain('échec');
  });

  it('4. Cas Sans contact (contacts = []) : appelle le serveur pour notifier le fondateur et affiche le message honnête de repli', async () => {
    vi.spyOn(EmergencyContactRepository, 'getAll').mockReturnValue([]);

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        results: [],
        sentCount: 0
      })
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<SOSModal isOpen={true} onClose={vi.fn()} selectedCity={TEST_CITY as any} />);
    await act(async () => {
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole('button', { name: /DÉCLENCHER LE SOS RÉEL/i }));

    await act(async () => {
      vi.advanceTimersByTime(3000);
      await Promise.resolve();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByText(SOS_NO_AUTO_SMS_MESSAGE)).toBeTruthy();
  });

  it('5. Cas Succès N contacts + Écouteur sosAlerts/{id}/notifications (livré / échec)', async () => {
    vi.spyOn(EmergencyContactRepository, 'getAll').mockReturnValue([
      { id: 'c1', name: 'Maman', relation: 'Parent', phone: '+2250701020304', whatsappEnabled: true },
      { id: 'c2', name: 'Papa', relation: 'Parent', phone: '+2250501020304', whatsappEnabled: true }
    ]);

    let snapshotCallback: ((snap: any) => void) | null = null;
    mockOnSnapshot.mockImplementation((_ref: any, cb: any) => {
      snapshotCallback = cb;
      return vi.fn();
    });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        results: [
          { contactId: 'c1', phone: '+2250701020304', status: 'envoyé', ok: true },
          { contactId: 'c2', phone: '+2250501020304', status: 'envoyé', ok: true }
        ],
        sentCount: 2
      })
    });
    vi.stubGlobal('fetch', fetchMock);

    render(<SOSModal isOpen={true} onClose={vi.fn()} selectedCity={TEST_CITY as any} />);
    await act(async () => {
      await Promise.resolve();
    });

    fireEvent.click(screen.getByRole('button', { name: /DÉCLENCHER LE SOS RÉEL/i }));

    await act(async () => {
      vi.advanceTimersByTime(3000);
      await Promise.resolve();
    });

    expect(screen.getByText(formatSosSentSmsMessage(2))).toBeTruthy();
    expect(mockCollection).toHaveBeenCalledWith(expect.anything(), 'sosAlerts', 'sos_test_123456', 'notifications');

    // Simuler une mise à jour en temps réel depuis sosAlerts/{id}/notifications (c1 livré, c2 échec)
    expect(snapshotCallback).not.toBeNull();
    await act(async () => {
      snapshotCallback!({
        forEach: (fn: (doc: any) => void) => {
          fn({ id: 'c1', data: () => ({ contactId: 'c1', status: 'livré' }) });
          fn({ id: 'c2', data: () => ({ contactId: 'c2', status: 'échec' }) });
        }
      });
    });

    expect(screen.getByTestId('sos-notif-status-c1').textContent).toContain('livré');
    expect(screen.getByTestId('sos-notif-status-c2').textContent).toContain('échec');
  });

  it('6. Mode Exercice (🧪 Tester le SOS à blanc (aucun envoi)) : compte à rebours 3s, diagnostic GPS/batterie/contacts, aperçu du message, AUCUNE écriture et AUCUN envoi', async () => {
    vi.spyOn(EmergencyContactRepository, 'getAll').mockReturnValue([
      { id: 'c1', name: 'Maman', relation: 'Parent', phone: '+2250701020304', whatsappEnabled: true }
    ]);

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    render(<SOSModal isOpen={true} onClose={vi.fn()} selectedCity={TEST_CITY as any} />);
    await act(async () => {
      await Promise.resolve();
    });

    const drillBtn = screen.getByRole('button', { name: /🧪 Tester le SOS à blanc \(aucun envoi\)/i });
    fireEvent.click(drillBtn);

    // Compte à rebours réel de 3 secondes affiché avec bouton d'annulation
    expect(screen.getByText('3 s')).toBeTruthy();
    expect(screen.getByRole('button', { name: /ANNULER L'ALERTE IMMÉDIATEMENT/i })).toBeTruthy();

    await act(async () => {
      vi.advanceTimersByTime(3000);
      await Promise.resolve();
    });

    // Bandeau clair EXERCICE — AUCUNE ALERTE ENVOYÉE + vérifications GPS, batterie, contacts et aperçu message
    expect(screen.getByText('EXERCICE — AUCUNE ALERTE ENVOYÉE')).toBeTruthy();
    const drillReport = screen.getByTestId('sos-drill-report');
    expect(drillReport.textContent).toContain('GPS réel actif (±12m)');
    expect(drillReport.textContent).toContain('82%');
    expect(drillReport.textContent).toContain('1 contact(s)');
    expect(drillReport.textContent).toContain("SOS AFRISOS - ALERTE D'URGENCE DE SÉCURITÉ");

    // AUCUNE écriture et AUCUN envoi réseau
    expect(SOSRepository.triggerSOS).not.toHaveBeenCalled();
    expect(SOSRepository.setActiveSOS).not.toHaveBeenCalled();
    expect(ShareLocationService.createShare).not.toHaveBeenCalled();
    expect(mockSetDoc).not.toHaveBeenCalled();
    expect(mockUpdateDoc).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('7. Fondateur & Modèle : server.ts écoute ACTIVE et RECEIVED, notifie le fondateur avant les filtres SMS/contacts, respecte DISABLE_BACKGROUND_JOBS et unifie GEMINI_MODEL', () => {
    const rootDir = path.resolve(__dirname, '../..');
    const serverSrc = fs.readFileSync(path.join(rootDir, 'server.ts'), 'utf-8') + fs.readFileSync(path.join(rootDir, 'server/sos/sosSmsAlertRoutes.ts'), 'utf-8');
    const copilotSrc = fs.readFileSync(path.join(rootDir, 'src/services/copilotActions.ts'), 'utf-8');

    // 1. Écouteur Firestore du serveur couvre ACTIVE et RECEIVED
    expect(serverSrc).toContain('.where("status", "in", ["ACTIVE", "RECEIVED"])');
    expect(serverSrc).not.toContain('adminDb.collection("sosAlerts")\n      .where("status", "==", "ACTIVE")');

    // 2. Déduplication et respect de DISABLE_BACKGROUND_JOBS dans triggerFounderSosPushWithDeduplication
    expect(serverSrc).toContain('if (isBackgroundJobsDisabled || process.env.DISABLE_BACKGROUND_JOBS === "true")');
    expect(serverSrc).toContain('if (data?.founderNotifiedAt)');

    // 3. triggerFounderSosPushWithDeduplication est appelée dans /api/sos/notify-contacts AVANT la vérification smsEnabled / contacts.length === 0 / quotas
    const notifyContactsSection = serverSrc.split('app.post("/api/sos/notify-contacts"')[1]?.split('// 9. POST /api/sms/delivery-status')[0] || '';
    const founderCallIndex = notifyContactsSection.indexOf('triggerFounderSosPushWithDeduplication');
    const smsDisabledCheckIndex = notifyContactsSection.indexOf('!smsEnabled');
    const emptyContactsCheckIndex = notifyContactsSection.indexOf('if (contacts.length === 0)');
    expect(founderCallIndex).toBeGreaterThan(0);
    expect(founderCallIndex).toBeLessThan(smsDisabledCheckIndex);
    expect(founderCallIndex).toBeLessThan(emptyContactsCheckIndex);

    // 4. Route dédiée authentifiée /api/sos/notify-founder présente
    expect(serverSrc + fs.readFileSync(path.join(rootDir, 'server/founder/founderNotify.ts'), 'utf-8')).toContain('app.post("/api/sos/notify-founder"');

    // 5. Unification sur GEMINI_MODEL et gemini-3.8-flash
    expect(DEFAULT_PRIMARY_GEMINI_MODEL).toBe('gemini-3.8-flash');
    expect(getPrimaryGeminiModel(undefined)).toBe('gemini-3.8-flash');
    expect(serverSrc).not.toContain('GEMINI_PRIMARY_MODEL');
    expect(serverSrc).not.toContain('gemini-3-flash-preview');
    expect(copilotSrc).not.toContain('GEMINI_PRIMARY_MODEL');
    expect(copilotSrc).not.toContain('gemini-3-flash-preview');
  });

  it('8. Cercle de confiance UI : pastilles (En attente / Vérifié / Refusé), résumé « 2 vérifiés sur 3 », conseil si 0 vérifié, bouton Inviter (48h) et mode hors ligne avec dernier lieu connu', async () => {
    // 1. Cas 0 vérifié : affiche le conseil « Invite tes proches pour qu'ils soient prévenus automatiquement »
    vi.spyOn(EmergencyContactRepository, 'getAll').mockReturnValue([
      { id: 'c_p1', name: 'Maman', relation: 'Parent', phone: '+2250701020304', whatsappEnabled: true, status: 'PENDING' }
    ]);

    const { unmount } = render(<SOSModal isOpen={true} onClose={vi.fn()} selectedCity={TEST_CITY as any} />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByTestId('trusted-circle-unverified-tip').textContent).toContain(
      "Invite tes proches pour qu'ils soient prévenus automatiquement"
    );
    expect(screen.getByTestId('contact-status-pill-c_p1').textContent).toBe('En attente');
    unmount();

    // 2. Cas 2 vérifiés sur 3 + les 3 statuts (Vérifié, En attente, Refusé) + mode hors ligne avec Dernier lieu connu
    EmergencyContactRepository.saveLastKnownPosition({
      lat: 5.3601,
      lng: -3.9902,
      city: 'Abidjan',
      addressName: 'Angré 8e Tranche'
    });
    vi.spyOn(LocationService, 'getCurrentPosition').mockResolvedValue({
      lat: 0,
      lng: 0,
      locationAvailable: false,
      source: 'none'
    } as any);
    vi.spyOn(EmergencyContactRepository, 'getAll').mockReturnValue([
      { id: 'c1', name: 'Maman', relation: 'Parent', phone: '+2250701020304', whatsappEnabled: true, status: 'VERIFIED' },
      { id: 'c2', name: 'Papa', relation: 'Parent', phone: '+2250501020304', whatsappEnabled: true, status: 'VERIFIED' },
      { id: 'c3', name: 'Oncle', relation: 'Proche', phone: '+2250101020304', whatsappEnabled: false, status: 'OPTED_OUT' }
    ]);
    vi.spyOn(EmergencyContactRepository, 'inviteContact').mockResolvedValue({
      ok: true,
      contactId: 'c3',
      status: 'PENDING',
      token: 'tok_48h_abc',
      inviteUrl: 'https://afrisos.online/c/tok_48h_abc',
      expiresAt: new Date(Date.now() + 48 * 3600_000).toISOString()
    });

    render(<SOSModal isOpen={true} onClose={vi.fn()} selectedCity={TEST_CITY as any} />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(screen.getByTestId('trusted-circle-summary').textContent).toBe('2 vérifiés sur 3');
    expect(screen.queryByTestId('trusted-circle-unverified-tip')).toBeNull();
    expect(screen.getByTestId('contact-status-pill-c1').textContent).toBe('Vérifié');
    expect(screen.getByTestId('contact-status-pill-c2').textContent).toBe('Vérifié');
    expect(screen.getByTestId('contact-status-pill-c3').textContent).toBe('Refusé');

    // Les liens sms: et tel: fonctionnent hors ligne sur TOUS les contacts et incluent le dernier lieu connu quand le GPS est indisponible
    const smsLinkC1 = screen.getByTestId('contact-sms-link-c1') as HTMLAnchorElement;
    const telLinkC1 = screen.getByTestId('contact-tel-link-c1') as HTMLAnchorElement;
    expect(telLinkC1.getAttribute('href')).toBe('tel:+2250701020304');
    expect(decodeURIComponent(smsLinkC1.getAttribute('href') || '')).toContain('Dernier lieu connu : Angré 8e Tranche');

    // Clic sur « Inviter » pour c3 -> affiche les actions WhatsApp (48h) et Copier le lien
    fireEvent.click(screen.getByTestId('contact-invite-btn-c3'));
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.getByTestId('contact-invite-actions-c3')).toBeTruthy();
    expect(screen.getByTestId('contact-invite-whatsapp-c3')).toBeTruthy();
    expect(screen.getByTestId('contact-copy-invite-c3')).toBeTruthy();
  });

  it('9. Page publique légère /c/{jeton} : affiche « {nom} souhaite t’ajouter comme contact de confiance AfriSOS », J’accepte, Je refuse et retrait à tout moment', async () => {
    const fetchMock = vi
      .fn()
      // 1. Chargement initial GET /api/contacts/confirm?token=...&action=info
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          inviterName: 'Kouassi Marc',
          contactName: 'Maman',
          status: 'PENDING',
          expired: false
        })
      })
      // 2. Clic sur « J'accepte » -> VERIFIED
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          inviterName: 'Kouassi Marc',
          status: 'VERIFIED',
          message: 'Votre numéro est désormais confirmé comme contact de confiance AfriSOS.'
        })
      })
      // 3. Clic sur « Me retirer du cercle de confiance » -> OPTED_OUT
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          inviterName: 'Kouassi Marc',
          status: 'OPTED_OUT',
          withdrawn: true,
          message: "Votre refus a été enregistré. Vous ne recevrez aucun SMS d'alerte."
        })
      });
    vi.stubGlobal('fetch', fetchMock);

    render(<TrustedContactConfirmPublicView token="jeton_test_48h_valide_12345" />);
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('confirm-contact-headline').textContent).toBe(
      "Kouassi Marc souhaite t'ajouter comme contact de confiance AfriSOS"
    );
    expect(screen.getByTestId('confirm-contact-accept-btn')).toBeTruthy();
    expect(screen.getByTestId('confirm-contact-refuse-btn')).toBeTruthy();

    // Acceptation
    fireEvent.click(screen.getByTestId('confirm-contact-accept-btn'));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('confirm-contact-withdraw-btn')).toBeTruthy();

    // Retrait à tout moment
    fireEvent.click(screen.getByTestId('confirm-contact-withdraw-btn'));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('confirm-contact-opted-out')).toBeTruthy();
  });
});

