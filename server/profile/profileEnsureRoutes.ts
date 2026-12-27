import type { Express } from "express";
import type express from "express";
import { generateStablePublicPseudo, generateRandomCitizenPseudo } from "../../src/utils/publicIdentity";

export const SKELETON_PROFILE_CORE_FIELDS = [
  'role', 'level', 'trustScore', 'points', 'contributions',
  'status', 'sentinelStatus', 'sentinelRankTitle', 'createdAt',
  'email', 'photoURL'
] as const;

export async function executeEnsureUserProfile(
  db: any,
  authUser: { uid: string; email?: string | null; displayName?: string; name?: string; photoURL?: string; picture?: string }
): Promise<{ success: boolean; created: boolean; completed: boolean }> {
  const userRef = db.collection("users").doc(authUser.uid);

  const authUserAny = authUser as any;
  const displayName = authUserAny.displayName || authUserAny.name || authUser.email?.split('@')[0] || 'Membre AfriSOS';
  const photoURL = authUserAny.photoURL || authUserAny.picture || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150';
  const generatedPseudo = (displayName || 'citoyen')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .slice(0, 20);

  const nowIso = new Date().toISOString();
  const initialProfile: Record<string, any> = {
    displayName,
    email: authUser.email || '',
    pseudo: generatedPseudo,
    bio: 'Membre de la communauté de vigilance AfriSOS.',
    photoURL,
    city: 'Abidjan',
    district: 'Cocody',
    level: 'Nouveau',
    points: 0,
    trustScore: 10,
    contributions: 0,
    status: 'Membre AfriSOS',
    role: 'USER',
    sentinelStatus: 'NONE',
    sentinelRankTitle: '',
    createdAt: nowIso,
    updatedAt: nowIso
  };

  const result = await db.runTransaction(async (transaction: any) => {
    const snap = await transaction.get(userRef);

    if (!snap.exists) {
      transaction.set(userRef, initialProfile);
      return { created: true, completed: false };
    }

    const uData = snap.data() || {};
    const missing: Record<string, any> = {};

    SKELETON_PROFILE_CORE_FIELDS.forEach((field) => {
      if (uData[field] === undefined || uData[field] === null) {
        missing[field] = initialProfile[field];
      }
    });

    if (Object.keys(missing).length > 0) {
      missing.updatedAt = nowIso;
      transaction.update(userRef, missing);
      return { created: false, completed: true };
    }

    return { created: false, completed: false };
  });

  return { success: true, ...result };
}

export async function executeEnsurePublicPseudo(
  db: any,
  authUser: { uid: string; email?: string | null }
): Promise<{ success: boolean; publicPseudo: string; alreadySet: boolean }> {
  const userRef = db.collection("users").doc(authUser.uid);
  const userSnap = await userRef.get();
  const userData = userSnap.data();

  // ANTI-CHANGEMENT DE NOM : Si déjà présent, on renvoie tel quel (le stocké gagne toujours)
  if (userData?.publicPseudo) {
    return { success: true, publicPseudo: userData.publicPseudo, alreadySet: true };
  }

  let finalPseudo = '';
  let alreadySetInTx = false;

  // TENTATIVE D'ATTRIBUTION ATOMIQUE (Transaction)
  await db.runTransaction(async (transaction: any) => {
    // 1. Relire l'utilisateur à l'intérieur de la transaction pour garantir l'état le plus frais
    const freshSnap = await transaction.get(userRef);
    if (!freshSnap.exists) {
      // Si le profil n'existe pas encore (synchro serveur non terminée), on demande au client de réessayer plus tard (409 Conflict)
      throw new Error("TX_DOC_MISSING");
    }
    const freshData = freshSnap.data();

    // Double verrou : si un appel concurrent a déjà écrit le pseudo
    if (freshData?.publicPseudo) {
      finalPseudo = freshData.publicPseudo;
      alreadySetInTx = true;
      return;
    }

    // 2. Déterminer le candidat initial
    let candidate = generateStablePublicPseudo(authUser.uid, freshData?.role, freshData?.displayName || freshData?.name, authUser.email);
    let match = candidate.match(/(?:Veilleur-|Sentinelle-)?(\d{3}-\d{3})/i);
    let normalized = match ? match[1] : null;

    if (normalized) {
      const ownerRef = db.collection("watcherNumberOwners").doc(normalized);
      const ownerSnap = await transaction.get(ownerRef);
      
      if (ownerSnap.exists && ownerSnap.data()?.uid !== authUser.uid) {
        // Collision sur le déterministe -> Basculement sur Aléatoire avec retry
        let assigned = false;
        for (let i = 0; i < 5; i++) {
          candidate = generateRandomCitizenPseudo();
          match = candidate.match(/(?:Veilleur-|Sentinelle-)?(\d{3}-\d{3})/i);
          normalized = match ? match[1] : null;
          if (normalized) {
            const retryRef = db.collection("watcherNumberOwners").doc(normalized);
            const retrySnap = await transaction.get(retryRef);
            if (!retrySnap.exists) {
              assigned = true;
              break;
            }
          }
        }
        if (!assigned) throw new Error("Impossible de générer un numéro unique après 5 tentatives.");
      }
    }

    // 3. Écritures atomiques (update strict : le document DOIT exister)
    transaction.update(userRef, { 
      publicPseudo: candidate,
      updatedAt: new Date().toISOString()
    });

    if (normalized) {
      transaction.set(db.collection("watcherNumberOwners").doc(normalized), {
        uid: authUser.uid,
        assignedAt: new Date().toISOString(),
        source: 'ensure-public-pseudo'
      });
    }
    
    finalPseudo = candidate;
  });

  return { success: true, publicPseudo: finalPseudo, alreadySet: alreadySetInTx };
}

export interface ProfileEnsureRoutesDeps {
  getAdminDb: () => any;
  authenticateFirebaseRequest: (req: express.Request) => Promise<any>;
  executeEnsurePublicId: (db: any, uid: string) => Promise<string>;
}

export function registerProfileEnsureRoutes(app: Express, deps: ProfileEnsureRoutesDeps) {
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);

  // 3b. User: S'assurer que le document users/{uid} existe dans Firestore sans écraser le profil existant
  app.post("/api/profile/ensure", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }
      const adminDb = deps.getAdminDb();
      if (!adminDb) {
        return res.status(503).json({ success: false, error: "Base de données non disponible." });
      }

      const result = await executeEnsureUserProfile(adminDb, authUser);
      return res.json(result);
    } catch (err: any) {
      console.error("[Profile Ensure Error]:", err);
      return res.status(500).json({ success: false, error: "Erreur lors de la vérification du profil." });
    }
  });

  // 11. POST /api/identity/ensure-public-pseudo : Attribution souveraine du pseudonyme public (contourne restrictions client)
  app.post("/api/identity/ensure-public-pseudo", async (req, res) => {
    try {
      const authUser = await authenticateFirebaseRequest(req);
      if (!authUser || !authUser.uid) {
        return res.status(401).json({ success: false, error: "Authentification requise." });
      }

      const adminDb = deps.getAdminDb();
      if (!adminDb) return res.status(503).json({ success: false, error: "Base de données non disponible." });

      const result = await executeEnsurePublicPseudo(adminDb, authUser);
      let publicId = '';
      try { publicId = await deps.executeEnsurePublicId(adminDb, authUser.uid); } catch (e) { console.warn("[PublicId] attribution différée :", (e as any)?.message || e); }
      return res.json({ ...result, publicId });
    } catch (err: any) {
      if (err.message === "TX_DOC_MISSING") {
        return res.status(409).json({ success: false, retry: true });
      }
      console.error("[Ensure Public Pseudo Error]:", err);
      return res.status(500).json({ success: false, error: "Impossible d'attribuer le pseudo pour le moment." });
    }
  });
}
