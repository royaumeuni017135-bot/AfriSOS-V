const KEY = 'afrisos_founder_device_id';

function uuid(): string {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  } catch { /* fallback ci-dessous */ }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/** Identifiant stable de cet appareil/navigateur pour le Fondateur (créé une seule fois, stocké localement). */
export function getFounderDeviceId(): string {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = uuid();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    return 'appareil-' + Date.now();
  }
}

/** Petit nom lisible de l'appareil, pour l'afficher dans la liste (ex : "Chrome sur Android"). */
export function getFounderDeviceLabel(): string {
  try {
    const ua = navigator.userAgent || '';
    let browser = 'Navigateur';
    if (/Edg\//.test(ua)) browser = 'Edge';
    else if (/Chrome\//.test(ua) && !/OPR\//.test(ua)) browser = 'Chrome';
    else if (/Firefox\//.test(ua)) browser = 'Firefox';
    else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = 'Safari';
    else if (/OPR\//.test(ua)) browser = 'Opera';

    let os = 'cet appareil';
    if (/Android/.test(ua)) os = 'Android';
    else if (/iPhone|iPad|iPod/.test(ua)) os = 'iPhone/iPad';
    else if (/Windows/.test(ua)) os = 'Windows';
    else if (/Macintosh/.test(ua)) os = 'Mac';
    else if (/Linux/.test(ua)) os = 'Linux';

    return `${browser} sur ${os}`;
  } catch {
    return 'Appareil';
  }
}
