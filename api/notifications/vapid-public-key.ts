import { sendJsonResponse } from '../_pushLib';

export default function handler(req: any, res: any) {
  if (typeof res.setHeader === 'function') {
    res.setHeader('Cache-Control', 'public, max-age=3600');
  }

  if (req.method === 'OPTIONS') {
    if (typeof res.setHeader === 'function') {
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    }
    if (typeof res.status === 'function') {
      res.status(200).end();
    } else {
      res.statusCode = 200;
      res.end();
    }
    return;
  }

  const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
  sendJsonResponse(res, 200, { publicKey, pushEnabled: Boolean(publicKey) });
}
