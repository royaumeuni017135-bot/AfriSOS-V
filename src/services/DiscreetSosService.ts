import { CITY_PRESETS } from '../data/mockData';
import { loadSavedCity } from '../utils/homeZone';
import { LocationService, PositionResult } from './LocationService';
import { DeviceStatusService } from './DeviceStatusService';
import { SOSRepository } from '../repositories/SOSRepository';
import { EmergencyContactRepository } from '../repositories/EmergencyContactRepository';
import { UserRepository } from '../repositories/UserRepository';
import { ShareLocationService } from './ShareLocationService';
import { getSosSendMode } from './SosSendModeService';
import { auth } from '../config/firebase';

/**
 * SOS silencieux : même alerte que le SOS normal (enregistrement + prévenir les proches),
 * mais sans son, sans vibration, sans message à l'écran.
 * - Jamais pour un invité (pas de compte = personne à prévenir).
 * - Si le réseau manque, l'envoi aux proches est retenté dès le retour du réseau.
 */
export type DiscreetResult = 'sent' | 'already' | 'blocked';

const NO_GPS: PositionResult = { lat: 0, lng: 0, accuracy: null, locationAvailable: false, addressName: '' };

async function notifyContacts(sosId: string, shareId: string | undefined, contacts: ReturnType<typeof EmergencyContactRepository.getAll>) {
  let token = '';
  try { token = (await auth?.currentUser?.getIdToken?.()) || ''; } catch { token = ''; }
  const res = await fetch('/api/sos/notify-contacts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({
      sosId,
      shareId,
      skipSms: getSosSendMode() === 'manual' ? true : undefined,
      contacts: contacts.slice(0, 5).map((c) => ({ id: c.id, name: c.name, relation: c.relation, phone: c.phone })),
    }),
  });
  if (!res.ok) throw new Error('notify_failed');
}

export function canSendDiscreetSos(): boolean {
  return !!auth?.currentUser && !auth.currentUser.isAnonymous;
}

export async function sendDiscreetSos(): Promise<DiscreetResult> {
  if (!canSendDiscreetSos()) return 'blocked';
  if (SOSRepository.getActiveSOS()) return 'already';
  // Sans réseau l'alerte est mise en file ; cette écoute l'envoie dès que le réseau revient (même sur l'écran noir)
  SOSRepository.initAutoSync();

  const city = loadSavedCity(CITY_PRESETS) || CITY_PRESETS[0];
  const contacts = EmergencyContactRepository.getAll();

  const pos: PositionResult = await Promise.race([
    LocationService.getCurrentPosition().catch(() => NO_GPS),
    new Promise<PositionResult>((r) => setTimeout(() => r(NO_GPS), 9000)),
  ]);
  const dev = await DeviceStatusService.getDeviceStatus();

  const uid = auth?.currentUser?.uid || '';
  const firstName = String(UserRepository.get()?.name || 'Citoyen').split(' ')[0];
  const sharePromise: Promise<string | null> = pos.locationAvailable
    ? ShareLocationService.createShare(pos, uid, firstName, 60).then((s: any) => s.shareId as string).catch(() => null)
    : Promise.resolve(null);

  const created = await SOSRepository.triggerSOS({
    emergencyType: 'SECURITY',
    cityPreset: city,
    locationData: pos,
    deviceStatus: dev,
    emergencyContactsNotified: contacts.map((c) => c.id),
  });
  const shareId = (await sharePromise) || undefined;
  if (shareId) { created.shareId = shareId; SOSRepository.setActiveSOS(created); }

  const attempt = async (triesLeft: number): Promise<void> => {
    try {
      await notifyContacts(created.id, shareId, contacts);
    } catch {
      if (triesLeft <= 0) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        const onBack = () => { window.removeEventListener('online', onBack); void attempt(triesLeft - 1); };
        window.addEventListener('online', onBack);
      } else {
        setTimeout(() => { void attempt(triesLeft - 1); }, 4000);
      }
    }
  };
  void attempt(4);
  return 'sent';
}

const ARMED_KEY = 'afrisos_discreet_armed';
const SHAKE_KEY = 'afrisos_shake_sos';
export const isDiscreetArmed = (): boolean => { try { return localStorage.getItem(ARMED_KEY) === '1'; } catch { return false; } };
export const setDiscreetArmed = (on: boolean) => { try { on ? localStorage.setItem(ARMED_KEY, '1') : localStorage.removeItem(ARMED_KEY); } catch {} };
export const isShakeSosOn = (): boolean => { try { return localStorage.getItem(SHAKE_KEY) === '1'; } catch { return false; } };
export const setShakeSos = (on: boolean) => {
  try { on ? localStorage.setItem(SHAKE_KEY, '1') : localStorage.removeItem(SHAKE_KEY); window.dispatchEvent(new Event('afrisos-shake-sos-changed')); } catch {}
};
