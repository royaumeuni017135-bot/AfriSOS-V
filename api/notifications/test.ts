import webpush from 'web-push';
import { authenticateRequest, loadSubscriptions, vapidConfig } from '../_pushLib';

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
        error: 'Authentification requise pour déclencher une notification de test.' 
      });
      return;
    }

    const subscriptions = loadSubscriptions();
    const subs = subscriptions.get(authUser.uid) || [];

    if (subs.length === 0) {
      res.status(404).json({
        success: false,
        stage: 'no_subscription',
        error: "Aucun appareil Android/PWA enregistré pour cet utilisateur. Activez d'abord les notifications système.",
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
    const sendPromises = subs.map(async (sub) => {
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
      }
    });

    await Promise.all(sendPromises);

    res.status(200).json({
      success: sentCount > 0,
      stage: 'sent',
      sentCount,
      totalDevices: subs.length,
      message: sentCount > 0
        ? "Notification push système transmise avec succès à l'appareil."
        : "Échec de transmission vers l'appareil (abonnement expiré ou invalide).",
    });
  } catch (err: any) {
    console.error('[Test Push API Error]:', err);
    res.status(500).json({
      stage: 'server_exception',
      error: err?.message || "Erreur interne lors de l'envoi de la notification test.",
    });
  }
}
