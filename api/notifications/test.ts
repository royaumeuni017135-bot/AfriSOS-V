import webpush from 'web-push';
import { authenticateRequest, loadSubscriptions, vapidConfig, PushSubscriptionPayload } from '../_pushLib';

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
      error: 'Méthode non autorisée. Seul POST est accepté.'
    });
    return;
  }

  try {
    const authUser = await authenticateRequest(req);
    if (!authUser || !authUser.uid) {
      res.status(401).json({ 
        success: false,
        stage: 'auth',
        error: 'Authentification requise pour déclencher une notification de test.' 
      });
      return;
    }

    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        // Continue with unparsed body
      }
    }

    const subscriptions = loadSubscriptions();
    let subs: PushSubscriptionPayload[] = subscriptions.get(authUser.uid) || [];

    // Also support direct subscription passed in request payload for high reliability
    if (body?.subscription?.endpoint && body?.subscription?.keys?.p256dh && body?.subscription?.keys?.auth) {
      const directSub: PushSubscriptionPayload = {
        endpoint: body.subscription.endpoint,
        expirationTime: body.subscription.expirationTime || null,
        keys: {
          p256dh: body.subscription.keys.p256dh,
          auth: body.subscription.keys.auth,
        },
        userAgent: req.headers?.['user-agent'] || '',
        updatedAt: new Date().toISOString(),
      };
      // Prioritize direct active subscription
      subs = [directSub, ...subs.filter(s => s.endpoint !== directSub.endpoint)];
    }

    if (subs.length === 0) {
      res.status(404).json({
        success: false,
        stage: 'no_subscription',
        error: "Aucun appareil Android/PWA actif enregistré pour cet utilisateur. Veuillez d'abord activer les notifications.",
      });
      return;
    }

    const payload = JSON.stringify({
      title: '🚨 AfriSOS — Test Système Réel',
      body: 'Test de notification push Android opérationnel. Votre terminal recevra les alertes critiques.',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: `test-notif-${Date.now()}`,
      data: {
        url: '/',
        type: 'test',
        timestamp: new Date().toISOString(),
      },
    });

    let sentCount = 0;
    const errors: string[] = [];

    for (const sub of subs) {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.keys.p256dh,
              auth: sub.keys.auth,
            },
          },
          payload,
          {
            TTL: 60,
            urgency: 'high',
            vapidDetails: {
              subject: vapidConfig.subject,
              publicKey: vapidConfig.publicKey,
              privateKey: vapidConfig.privateKey,
            },
          }
        );
        sentCount++;
      } catch (err: any) {
        console.warn('[Push Send Error for sub]:', err?.statusCode || err?.message);
        errors.push(err?.message || `Status ${err?.statusCode}`);
      }
    }

    if (sentCount > 0) {
      res.status(200).json({
        success: true,
        stage: 'sent',
        sentCount,
        totalDevices: subs.length,
        message: "Notification push système transmise avec succès à l'appareil.",
      });
    } else {
      res.status(502).json({
        success: false,
        stage: 'push_gateway',
        error: "Impossible de joindre le service de notification Push de l'appareil (abonnement expiré ou passerelle injoignable).",
      });
    }
  } catch (err: any) {
    console.error('[Test Push API Error]:', err);
    res.status(500).json({
      success: false,
      stage: 'server_exception',
      error: err?.message || "Erreur interne lors de l'envoi de la notification test.",
    });
  }
}
