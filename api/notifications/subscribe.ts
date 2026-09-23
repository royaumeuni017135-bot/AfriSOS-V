import { authenticateRequest, saveUserPushTokenToFirestore, PushSubscriptionPayload } from '../_pushLib';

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
      message: 'Seul POST est autorisé.'
    });
    return;
  }

  try {
    const authUser = await authenticateRequest(req);
    if (!authUser || !authUser.uid) {
      res.status(401).json({ 
        success: false,
        error: 'UNAUTHORIZED',
        message: 'Authentification requise pour enregistrer un abonnement push.' 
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

    const { subscription, userAgent } = body || {};
    if (!subscription || !subscription.endpoint || !subscription.keys?.p256dh || !subscription.keys?.auth) {
      res.status(400).json({ 
        success: false,
        error: 'INVALID_PAYLOAD',
        message: 'Format de subscription Web Push incomplet ou invalide.' 
      });
      return;
    }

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

    // Save token to Firestore
    await saveUserPushTokenToFirestore(authUser.uid, newSub, authUser.token);

    res.status(200).json({
      success: true,
      message: 'Abonnement push enregistré avec succès.',
      userId: authUser.uid,
    });
  } catch (err: any) {
    console.error('[Subscribe API Error]:', err?.message || err);
    res.status(500).json({
      success: false,
      error: 'SERVER_ERROR',
      message: err?.message || 'Erreur interne lors de la souscription push.',
    });
  }
}
