import { authenticateRequest, loadSubscriptions, saveSubscriptions } from '../_pushLib';

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Méthode non autorisée. Seul POST est accepté.' });
    return;
  }

  try {
    const authUser = await authenticateRequest(req);
    if (!authUser || !authUser.uid) {
      res.status(401).json({ 
        stage: 'auth',
        error: "Authentification requise pour désinscrire l'abonnement push." 
      });
      return;
    }

    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        // Invalid json
      }
    }

    const { endpoint } = body || {};
    if (!endpoint) {
      res.status(400).json({ 
        stage: 'payload_validation',
        error: "Le paramètre 'endpoint' est requis." 
      });
      return;
    }

    const subscriptions = loadSubscriptions();
    const existing = subscriptions.get(authUser.uid) || [];
    const updated = existing.filter((s) => s.endpoint !== endpoint);
    subscriptions.set(authUser.uid, updated);
    saveSubscriptions(subscriptions);

    res.status(200).json({
      success: true,
      stage: 'unsubscribed',
      message: 'Abonnement push révoqué avec succès.',
      activeSubscriptionsCount: updated.length,
    });
  } catch (err: any) {
    console.error('[Unsubscribe API Error]:', err);
    res.status(500).json({
      stage: 'server_exception',
      error: err?.message || 'Erreur interne lors de la désinscription push.',
    });
  }
}
