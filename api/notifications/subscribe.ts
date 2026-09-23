import { authenticateRequest, loadSubscriptions, saveSubscriptions, PushSubscriptionPayload } from '../_pushLib';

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
        error: 'Authentification requise pour enregistrer un abonnement push.' 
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

    const { subscription, userAgent } = body || {};
    if (!subscription || !subscription.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
      res.status(400).json({ 
        stage: 'payload_validation',
        error: 'Format de subscription Web Push incomplet ou invalide.' 
      });
      return;
    }

    const subscriptions = loadSubscriptions();
    const existing = subscriptions.get(authUser.uid) || [];
    const filtered = existing.filter((s) => s.endpoint !== subscription.endpoint);

    const newSub: PushSubscriptionPayload = {
      endpoint: subscription.endpoint,
      expirationTime: subscription.expirationTime || null,
      keys: {
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
      },
      userAgent: userAgent || req.headers?.['user-agent'] || '',
      updatedAt: new Date().toISOString(),
    };

    filtered.push(newSub);
    subscriptions.set(authUser.uid, filtered);
    saveSubscriptions(subscriptions);

    res.status(200).json({
      success: true,
      stage: 'registered',
      message: 'Abonnement push enregistré avec succès.',
      userId: authUser.uid,
      activeSubscriptionsCount: filtered.length,
    });
  } catch (err: any) {
    console.error('[Subscribe API Error]:', err);
    res.status(500).json({
      stage: 'server_exception',
      error: err?.message || 'Erreur interne lors de la souscription push.',
    });
  }
}
