/**
 * Routes de conversation et d'historique Copilot/Raphaël.
 * Les dépendances Firestore et sécurité sont fournies par server.ts.
 */
export interface RaphaelChatRoutesDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  sanitizeSensitiveData: (text: string) => string;
  publicErrorMessage: (error: any, fallback?: string) => string;
}

export function registerRaphaelChatRoutes(app: any, deps: RaphaelChatRoutesDeps): void {
// Alias POST /api/copilot/chat -> /api/copilot/query pour assurer la comptabilité ascendante du client Raphaël
app.post("/api/copilot/chat", async (req, res) => {
  req.url = "/api/copilot/query";
  return (app as any)._router.handle(req, res);
});

// DELETE /api/copilot/history : Effacement de la conversation synchronisée Raphaël pour l'utilisateur authentifié
app.delete("/api/copilot/history", async (req, res) => {
  const adminDb = deps.getAdminDb();
  try {
    const authUser = await deps.authenticateFirebaseRequest(req);
    if (!authUser || !authUser.uid) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    if (!adminDb) {
      return res.status(503).json({ success: false, error: "Base de données non disponible." });
    }

    const uid = authUser.uid;
    const chatCollRef = adminDb.collection("users").doc(uid).collection("raphaelChat");
    const mainDocRef = chatCollRef.doc("main");
    await mainDocRef.delete();

    // Nettoyer également tous les anciens messages/documents orphelins éventuels
    const oldDocsSnap = await chatCollRef.limit(100).get();
    if (!oldDocsSnap.empty) {
      const batch = adminDb.batch();
      oldDocsSnap.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }

    return res.json({
      success: true,
      message: "Conversation Raphaël effacée avec succès."
    });
  } catch (err: any) {
    console.error("[Copilot History Delete Error]:", err?.message || err);
    return res.status(500).json({ success: false, error: "Erreur lors de la suppression de la conversation." });
  }
});

// POST /api/copilot/history/import : Import unique de l'ancien historique local (validé, 100 maximum, refusé si le document existe déjà)
app.post("/api/copilot/history/import", async (req, res) => {
  const adminDb = deps.getAdminDb();
  try {
    const authUser = await deps.authenticateFirebaseRequest(req);
    if (!authUser || !authUser.uid) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    if (!adminDb) {
      return res.status(503).json({ success: false, error: "Base de données non disponible." });
    }

    const uid = authUser.uid;
    const chatDocRef = adminDb.collection("users").doc(uid).collection("raphaelChat").doc("main");

    // Import unique : refusé si le document existe déjà
    const existingSnap = await chatDocRef.get();
    if (existingSnap.exists) {
      return res.status(409).json({
        success: false,
        error: "Un historique distant existe déjà pour ce compte. Import refusé."
      });
    }

    const rawMessages = req.body?.messages;
    if (!Array.isArray(rawMessages)) {
      return res.status(400).json({ success: false, error: "Format invalide : 'messages' doit être un tableau." });
    }

    // Validation stricte : [{ id, sender, text, timestamp }], aucun champ lourd (pas de base64, pas d'image)
    const validMessages: Array<{ id: string; sender: 'user' | 'assistant'; text: string; timestamp: string }> = [];

    for (const item of rawMessages) {
      if (!item || typeof item !== 'object') continue;
      const rawText = typeof item.text === 'string' ? item.text : '';
      if (!rawText.trim()) continue;

      // Rejet des images encodées en base64 et champs lourds
      if (rawText.includes('data:image/') || rawText.length > 50000) continue;

      const sanitizedText = deps.sanitizeSensitiveData(rawText).slice(0, 4000).trim();
      if (!sanitizedText) continue;

      const rawSender = item.sender === 'user' ? 'user' : (item.sender === 'copilot' || item.sender === 'assistant' ? 'assistant' : null);
      if (!rawSender) continue;

      const id = typeof item.id === 'string' && item.id.trim()
        ? item.id.trim().slice(0, 64)
        : `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      let timestamp = typeof item.timestamp === 'string' && !isNaN(new Date(item.timestamp).getTime())
        ? new Date(item.timestamp).toISOString()
        : new Date().toISOString();

      validMessages.push({
        id,
        sender: rawSender,
        text: sanitizedText,
        timestamp
      });
    }

    // Tri chronologique et troncature aux 100 derniers maximum
    validMessages.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    const finalMessages = validMessages.slice(-100);

    const nowIso = new Date().toISOString();
    await chatDocRef.set({
      messages: finalMessages,
      updatedAt: nowIso
    });

    return res.json({
      success: true,
      importedCount: finalMessages.length,
      message: `${finalMessages.length} message(s) importé(s) avec succès.`
    });
  } catch (err: any) {
    console.error("[Copilot History Import Error]:", err?.message || err);
    return res.status(500).json({ success: false, error: "Erreur lors de l'import de l'historique." });
  }
});

// Effacement complet de l'historique de chat Raphaël pour l'utilisateur authentifié
app.post("/api/raphael/chat/clear", async (req, res) => {
  const adminDb = deps.getAdminDb();
  try {
    const authUser = await deps.authenticateFirebaseRequest(req);
    if (!authUser || !authUser.uid) {
      return res.status(401).json({ success: false, error: "Authentification requise." });
    }
    if (!adminDb) {
      return res.status(503).json({ success: false, error: "Base de données non disponible." });
    }

    const uid = authUser.uid;
    const chatCollRef = adminDb.collection("users").doc(uid).collection("raphaelChat");

    let totalDeleted = 0;

    while (true) {
      const snap = await chatCollRef.limit(400).get();
      if (snap.empty) break;

      const batch = adminDb.batch();
      snap.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();

      totalDeleted += snap.size;
      if (snap.size < 400) break;
    }

    return res.json({
      success: true,
      deletedCount: totalDeleted,
      message: `${totalDeleted} message(s) de conversation Raphaël effacé(s).`
    });
  } catch (err: any) {
    console.error("[Raphaël Chat Clear Error]:", err?.message || err);
    return res.status(500).json({ success: false, error: deps.publicErrorMessage(err, "Erreur lors de la suppression de l'historique.") });
  }
});
}
