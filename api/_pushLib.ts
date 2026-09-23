import webpush from 'web-push';
import fs from 'fs';
import path from 'path';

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

export const vapidConfig = {
  publicKey: process.env.VAPID_PUBLIC_KEY || DEFAULT_VAPID_PUBLIC_KEY,
  privateKey: process.env.VAPID_PRIVATE_KEY || DEFAULT_VAPID_PRIVATE_KEY,
  subject: process.env.VAPID_SUBJECT || 'mailto:security@afrisos.org'
};

try {
  webpush.setVapidDetails(
    vapidConfig.subject,
    vapidConfig.publicKey,
    vapidConfig.privateKey
  );
} catch (e) {
  console.warn('[PushLib] VAPID details set warning:', e);
}

// Memory cache
const memorySubscriptions = new Map<string, PushSubscriptionPayload[]>();

// Storage path with /tmp fallback for Serverless
const PRIMARY_FILE = path.join(process.cwd(), '.push-subscriptions.json');
const TMP_FILE = path.join('/tmp', '.push-subscriptions.json');

function getStoragePath(): string {
  try {
    if (fs.existsSync(PRIMARY_FILE)) return PRIMARY_FILE;
    if (fs.existsSync(TMP_FILE)) return TMP_FILE;
    return process.env.VERCEL ? TMP_FILE : PRIMARY_FILE;
  } catch {
    return TMP_FILE;
  }
}

export function loadSubscriptions(): Map<string, PushSubscriptionPayload[]> {
  if (memorySubscriptions.size > 0) return memorySubscriptions;

  const paths = [PRIMARY_FILE, TMP_FILE];
  for (const p of paths) {
    try {
      if (fs.existsSync(p)) {
        const raw = JSON.parse(fs.readFileSync(p, 'utf-8'));
        for (const [uid, subs] of Object.entries(raw)) {
          if (Array.isArray(subs)) {
            memorySubscriptions.set(uid, subs as PushSubscriptionPayload[]);
          }
        }
        break;
      }
    } catch {
      // Continue to next path
    }
  }
  return memorySubscriptions;
}

export function saveSubscriptions(subsMap: Map<string, PushSubscriptionPayload[]>): void {
  try {
    const obj: Record<string, PushSubscriptionPayload[]> = {};
    for (const [uid, subs] of subsMap.entries()) {
      obj[uid] = subs;
    }
    const targetPath = getStoragePath();
    fs.writeFileSync(targetPath, JSON.stringify(obj, null, 2), 'utf-8');
  } catch (err) {
    // If primary fails in serverless, try /tmp
    try {
      const obj: Record<string, PushSubscriptionPayload[]> = {};
      for (const [uid, subs] of subsMap.entries()) {
        obj[uid] = subs;
      }
      fs.writeFileSync(TMP_FILE, JSON.stringify(obj, null, 2), 'utf-8');
    } catch {
      // In-memory fallback
    }
  }
}

export async function authenticateRequest(req: any): Promise<{ uid: string; email?: string } | null> {
  const authHeader = req.headers?.authorization || req.headers?.Authorization;
  if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.substring(7).trim();
  if (!token) return null;

  // Guest / Dev Token format
  if (token.startsWith('dev_token_') || token.startsWith('guest_')) {
    const uid = token.replace(/^dev_token_/, '').replace(/^guest_/, 'guest_');
    return { uid: uid || 'guest_user' };
  }

  try {
    // Attempt Google Identity Toolkit verification if it's a real Firebase ID Token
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
          email: data.users[0].email,
        };
      }
    }

    // JWT Payload decode fallback
    const parts = token.split('.');
    if (parts.length === 3) {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf-8'));
      const now = Math.floor(Date.now() / 1000);
      if (payload.exp && payload.exp < now) {
        return null; // Expired token
      }
      const uid = payload.user_id || payload.sub;
      if (uid) {
        return { uid, email: payload.email };
      }
    }
  } catch (err) {
    console.warn('[PushLib] Auth decode error:', err);
  }

  return null;
}
