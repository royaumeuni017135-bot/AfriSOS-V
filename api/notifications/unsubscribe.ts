import { authenticateRequest } from '../_pushLib';

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({
      success: false,
      error: 'METHOD_NOT_ALLOWED',
      message: 'Seul POST est accepté.'
    });
    return;
  }

  try {
    const authUser = await authenticateRequest(req);
    if (!authUser || !authUser.uid) {
      res.status(401).json({ 
        success: false,
        error: 'UNAUTHORIZED',
        message: "Authentification requise pour désinscrire l'abonnement push." 
      });
      return;
    }

    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }

    const { endpoint } = body || {};
    if (!endpoint) {
      res.status(400).json({ 
        success: false,
        error: 'INVALID_PAYLOAD',
        message: "Le paramètre 'endpoint' est requis." 
      });
      return;
    }

    if (authUser.uid && authUser.uid !== 'guest_user' && !authUser.uid.startsWith('guest_')) {
      const projectId = process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790";
      const apiKey = process.env.VITE_FIREBASE_API_KEY || "AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0";
      const tokenHash = Buffer.from(endpoint.slice(-24)).toString('base64').replace(/[^a-zA-Z0-9]/g, '_');
      const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/users/${authUser.uid}/push_tokens/${tokenHash}?key=${apiKey}`;

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authUser.token && !authUser.token.startsWith('dev_token_') && !authUser.token.startsWith('guest_')) {
        headers['Authorization'] = `Bearer ${authUser.token}`;
      }

      await fetch(url, { method: 'DELETE', headers }).catch(() => {});
    }

    res.status(200).json({
      success: true,
      message: 'Abonnement push révoqué avec succès.',
    });
  } catch (err: any) {
    console.error('[Unsubscribe API Error]:', err?.message || err);
    res.status(500).json({
      success: false,
      error: 'SERVER_ERROR',
      message: err?.message || 'Erreur interne lors de la désinscription push.',
    });
  }
}
