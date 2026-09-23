import { sendJsonResponse } from '../_pushLib';

const DEFAULT_VAPID_PUBLIC_KEY = "BK0-zhWysxxUP88Tbn1m79I5RAclOQD8MSba5j1Y4mp5jOgLIvtpD3aLp4MD0T1vqSFiGxKZCxkUsNkSrgxOaJM";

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

  const publicKey = process.env.VAPID_PUBLIC_KEY || DEFAULT_VAPID_PUBLIC_KEY;
  sendJsonResponse(res, 200, { publicKey });
}
