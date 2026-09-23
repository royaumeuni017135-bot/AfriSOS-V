import _webpush from 'web-push';

export interface PushSubscriptionPayload {
  endpoint: string;
  expirationTime?: number | null;
  keys: {
    p256dh: string;
    auth: string;
  };
  userAgent?: string;
  updatedAt: string;
}

export const DEFAULT_VAPID_PUBLIC_KEY = "BK0-zhWysxxUP88Tbn1m79I5RAclOQD8MSba5j1Y4mp5jOgLIvtpD3aLp4MD0T1vqSFiGxKZCxkUsNkSrgxOaJM";
export const DEFAULT_VAPID_PRIVATE_KEY = "t9x6kFhWKTcQ5m3FnYK2TMq2d3RNCHmYskS4w9lNoXo";
export const SUPER_FOUNDER_EMAIL = (process.env.SUPER_FOUNDER_EMAIL || "jhs.kmj7@gmail.com").toLowerCase().trim();

export const vapidConfig = {
  publicKey: process.env.VAPID_PUBLIC_KEY || DEFAULT_VAPID_PUBLIC_KEY,
  privateKey: process.env.VAPID_PRIVATE_KEY || DEFAULT_VAPID_PRIVATE_KEY,
  subject: process.env.VAPID_SUBJECT || 'mailto:security@afrisos.org'
};

export function getWebPushInstance(): any {
  if (_webpush && typeof (_webpush as any).sendNotification === 'function') {
    return _webpush;
  }
  if ((_webpush as any)?.default && typeof (_webpush as any).default.sendNotification === 'function') {
    return (_webpush as any).default;
  }
  return _webpush;
}

export function sendJsonResponse(res: any, statusCode: number, data: any) {
  try {
    if (res.headersSent) return;
    if (typeof res.setHeader === 'function') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    }

    if (typeof res.status === 'function') {
      res.status(statusCode);
      if (typeof res.json === 'function') {
        res.json(data);
        return;
      }
    } else {
      res.statusCode = statusCode;
    }
    res.end(JSON.stringify(data));
  } catch (err) {
    console.error('[PushLib] Response delivery error:', err);
  }
}

export function isAuthorizedFounderOrAdmin(user: { uid: string; email?: string } | null): boolean {
  if (!user || !user.email) return false;
  return user.email.toLowerCase().trim() === SUPER_FOUNDER_EMAIL;
}

export async function authenticateRequest(req: any): Promise<{ uid: string; email?: string; token?: string } | null> {
  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  let token: string | undefined;

  if (authHeader && typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  }

  // Check fallback email from body
  let bodyEmail: string | undefined;
  if (req.body) {
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { body = {}; }
    }
    if (body?.userEmail && typeof body.userEmail === 'string') {
      bodyEmail = body.userEmail.toLowerCase().trim();
    }
  }

  if (!token) {
    // If dev / guest mode with valid founder email
    if (bodyEmail === SUPER_FOUNDER_EMAIL) {
      return { uid: 'founder_session', email: bodyEmail };
    }
    return null;
  }

  // Guest / Dev Token format
  if (token.startsWith('dev_token_') || token.startsWith('guest_')) {
    const uid = token.replace(/^dev_token_/, '').replace(/^guest_/, 'guest_');
    return { uid: uid || 'guest_user', email: bodyEmail, token };
  }

  try {
    // 1. Decode JWT payload
    const parts = token.split('.');
    let decodedUid: string | undefined;
    let decodedEmail: string | undefined;

    if (parts.length === 3) {
      try {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8'));
        const now = Math.floor(Date.now() / 1000);
        if (payload.exp && payload.exp < now) {
          return null; // Expired
        }
        decodedUid = payload.user_id || payload.sub;
        decodedEmail = payload.email || bodyEmail;
      } catch {
        // Fall through
      }
    }

    if (decodedUid) {
      return { uid: decodedUid, email: decodedEmail || bodyEmail, token };
    }

    // 2. Google Identity Toolkit lookup
    const apiKey = process.env.VITE_FIREBASE_API_KEY || "AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0";
    const googleRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
    });

    if (googleRes.ok) {
      const data = await googleRes.json();
      if (data.users && data.users.length > 0) {
        return {
          uid: data.users[0].localId,
          email: data.users[0].email || bodyEmail,
          token,
        };
      }
    }
  } catch (err) {
    console.warn('[PushLib] Auth decode exception:', err);
  }

  return null;
}

/**
 * Fetch push subscriptions directly from Firestore (users/{userId}/push_tokens)
 */
export async function fetchUserPushTokensFromFirestore(
  userId: string,
  idToken?: string
): Promise<PushSubscriptionPayload[]> {
  if (!userId || userId === 'guest_user' || userId.startsWith('guest_')) {
    return [];
  }

  const projectId = process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790";
  const apiKey = process.env.VITE_FIREBASE_API_KEY || "AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0";
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${userId}/push_tokens?key=${apiKey}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (idToken && !idToken.startsWith('dev_token_') && !idToken.startsWith('guest_')) {
    headers['Authorization'] = `Bearer ${idToken}`;
  }

  try {
    const res = await fetch(url, { method: 'GET', headers });
    if (!res.ok) {
      return [];
    }
    const data = await res.json();
    if (!data.documents || !Array.isArray(data.documents)) {
      return [];
    }

    const subscriptions: PushSubscriptionPayload[] = [];
    for (const doc of data.documents) {
      const fields = doc.fields || {};
      const endpoint = fields.endpoint?.stringValue;
      const p256dh = fields.keys?.mapValue?.fields?.p256dh?.stringValue;
      const auth = fields.keys?.mapValue?.fields?.auth?.stringValue;
      const active = fields.active?.booleanValue ?? true;

      if (endpoint && p256dh && auth && active !== false) {
        subscriptions.push({
          endpoint,
          expirationTime: null,
          keys: { p256dh, auth },
          userAgent: fields.userAgent?.stringValue || '',
          updatedAt: fields.updatedAt?.stringValue || new Date().toISOString()
        });
      }
    }
    return subscriptions;
  } catch (err) {
    console.warn('[PushLib] Firestore query notice:', err);
    return [];
  }
}

/**
 * Persist a push subscription directly to Firestore
 */
export async function saveUserPushTokenToFirestore(
  userId: string,
  sub: PushSubscriptionPayload,
  idToken?: string
): Promise<boolean> {
  if (!userId || userId === 'guest_user' || userId.startsWith('guest_')) {
    return false;
  }

  const projectId = process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790";
  const apiKey = process.env.VITE_FIREBASE_API_KEY || "AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0";
  const tokenHash = Buffer.from(sub.endpoint.slice(-24)).toString('base64').replace(/[^a-zA-Z0-9]/g, '_');
  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${userId}/push_tokens/${tokenHash}?key=${apiKey}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json'
  };
  if (idToken && !idToken.startsWith('dev_token_') && !idToken.startsWith('guest_')) {
    headers['Authorization'] = `Bearer ${idToken}`;
  }

  const body = {
    fields: {
      endpoint: { stringValue: sub.endpoint },
      keys: {
        mapValue: {
          fields: {
            p256dh: { stringValue: sub.keys.p256dh },
            auth: { stringValue: sub.keys.auth },
          }
        }
      },
      userAgent: { stringValue: sub.userAgent || '' },
      active: { booleanValue: true },
      updatedAt: { stringValue: sub.updatedAt }
    }
  };

  try {
    const res = await fetch(url, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(body)
    });
    return res.ok;
  } catch (err) {
    console.warn('[PushLib] Firestore write notice:', err);
    return false;
  }
}
