import type { Express } from "express";
import type express from "express";
import crypto from "crypto";

export interface AuthEmailRoutesDeps {
  getAdminDb: () => any;
  getAdminAuth: () => any;
  authenticateFirebaseRequest: (req: express.Request) => Promise<any>;
  consumeFirestoreRateLimit: (opts: { scope: string; subject: string; max: number; windowMs: number; nowMs: number }, db: any) => Promise<{ allowed: boolean }>;
  getClientIpAddress: (req: express.Request) => string;
}

/**
 * Fabrique les deux gestionnaires d'e-mails d'authentification.
 * Séparée de l'enregistrement des routes pour que server.ts puisse continuer
 * à exporter les gestionnaires (utilisés directement par les tests).
 */
export function createAuthEmailHandlers(deps: AuthEmailRoutesDeps) {
  // fonctions hissées de server.ts : wrappers paresseux
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  const consumeFirestoreRateLimit = (...a: any[]): any => (deps.consumeFirestoreRateLimit as any)(...a);
  const getClientIpAddress = (...a: any[]): any => (deps.getClientIpAddress as any)(...a);

function buildAfriSOSVerificationEmailContent(verificationLink: string): { html: string; text: string } {
  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light dark" />
  <meta name="supported-color-schemes" content="light dark" />
  <title>Bienvenue sur AfriSOS</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#F8FAFC;color:#111827;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;padding:32px 24px;box-sizing:border-box;">
          <tr>
            <td align="center" style="padding-bottom:16px;">
              <img src="https://afrisos.online/icons/icon-192.png" width="72" height="72" alt="AfriSOS" style="display:block;width:72px;height:72px;border-radius:16px;border:0;outline:none;text-decoration:none;margin:0 auto;" />
              <div style="margin-top:10px;font-size:24px;font-weight:800;letter-spacing:0.04em;color:#111827;">AfriSOS</div>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding-bottom:16px;">
              <h1 style="margin:0;font-size:22px;line-height:1.35;font-weight:800;color:#111827;">Bienvenue sur AfriSOS</h1>
            </td>
          </tr>
          <tr>
            <td style="padding-bottom:24px;font-size:16px;line-height:1.6;color:#1F2937;text-align:left;">
              <p style="margin:0;">Tu viens de créer ton compte AfriSOS, l'application qui veille sur ta sécurité et celle de ta communauté. Confirme ton adresse e-mail pour l'activer.</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding-bottom:24px;">
              <a href="${verificationLink}" target="_blank" rel="noopener noreferrer" style="display:inline-block;background-color:#D4AF37;color:#111827;font-size:16px;font-weight:800;line-height:1.2;text-decoration:none;padding:16px 32px;border-radius:12px;border:1px solid #B8941F;">Valider mon adresse</a>
            </td>
          </tr>
          <tr>
            <td style="padding-bottom:20px;font-size:13px;line-height:1.5;color:#4B5563;word-break:break-all;text-align:left;">
              <a href="${verificationLink}" target="_blank" rel="noopener noreferrer" style="color:#1D4ED8;text-decoration:underline;word-break:break-all;">${verificationLink}</a>
            </td>
          </tr>
          <tr>
            <td style="padding-top:16px;border-top:1px solid #E5E7EB;font-size:14px;line-height:1.55;color:#4B5563;text-align:left;">
              <p style="margin:0 0 12px 0;">Pas reçu ou le lien ne marche pas ? Regarde aussi dans tes spams, puis demande un nouvel e-mail depuis l'application.</p>
              <p style="margin:0 0 16px 0;">Si tu n'as pas créé de compte AfriSOS, ignore simplement ce message.</p>
              <p style="margin:0;font-weight:700;color:#111827;">L'équipe AfriSOS</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const text = [
    "AfriSOS",
    "",
    "Bienvenue sur AfriSOS",
    "",
    "Tu viens de créer ton compte AfriSOS, l'application qui veille sur ta sécurité et celle de ta communauté. Confirme ton adresse e-mail pour l'activer.",
    "",
    "Valider mon adresse :",
    verificationLink,
    "",
    "Pas reçu ou le lien ne marche pas ? Regarde aussi dans tes spams, puis demande un nouvel e-mail depuis l'application.",
    "",
    "Si tu n'as pas créé de compte AfriSOS, ignore simplement ce message.",
    "",
    "L'équipe AfriSOS"
  ].join("\n");

  return { html, text };
}

function buildAfriSOSPasswordResetEmailContent(resetLink: string): { html: string; text: string } {
  const base = buildAfriSOSVerificationEmailContent(resetLink);
  const html = base.html
    .split("Bienvenue sur AfriSOS").join("Réinitialise ton mot de passe")
    .replace(
      "Tu viens de créer ton compte AfriSOS, l'application qui veille sur ta sécurité et celle de ta communauté. Confirme ton adresse e-mail pour l'activer.",
      "Tu as demandé à réinitialiser ton mot de passe AfriSOS. Touche le bouton ci-dessous pour en choisir un nouveau."
    )
    .replace("Valider mon adresse", "Choisir un nouveau mot de passe")
    .replace(
      "Pas reçu ou le lien ne marche pas ? Regarde aussi dans tes spams, puis demande un nouvel e-mail depuis l'application.",
      "Pas reçu ou le lien ne marche pas ? Regarde aussi dans tes spams, puis refais la demande depuis l'application."
    )
    .replace(
      "Si tu n'as pas créé de compte AfriSOS, ignore simplement ce message.",
      "Si tu n'es pas à l'origine de cette demande, ignore simplement ce message : ton mot de passe ne change pas."
    );
  const text = [
    "AfriSOS",
    "",
    "Réinitialise ton mot de passe",
    "",
    "Tu as demandé à réinitialiser ton mot de passe AfriSOS. Ouvre ce lien pour en choisir un nouveau :",
    resetLink,
    "",
    "Si tu n'es pas à l'origine de cette demande, ignore simplement ce message : ton mot de passe ne change pas.",
    "",
    "L'équipe AfriSOS"
  ].join("\n");
  return { html, text };
}

// POST /api/auth/password-reset : e-mail de réinitialisation envoyé par AfriSOS (expéditeur « AfriSOS »), réponse toujours neutre.
async function handlePasswordResetEmail(req: express.Request, res: express.Response) {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return res.status(400).json({ success: false, error: "INVALID_EMAIL" });
    }
    if (!deps.getAdminAuth() || !deps.getAdminDb()) return res.status(503).json({ success: false, error: "UNAVAILABLE" });

    const ipRl = await consumeFirestoreRateLimit({ scope: "auth_pwreset_ip", subject: getClientIpAddress(req), max: 20, windowMs: 60 * 60 * 1000 } as any);
    const emailHash = crypto.createHash("sha256").update(email).digest("hex").slice(0, 32);
    const mailRl = await consumeFirestoreRateLimit({ scope: "auth_pwreset_email", subject: emailHash, max: 3, windowMs: 60 * 60 * 1000 } as any);
    if (!ipRl.allowed || !mailRl.allowed) {
      return res.status(429).json({ success: false, error: "RATE_LIMIT_EXCEEDED" });
    }

    const resendApiKey = typeof process.env.RESEND_API_KEY === "string" ? process.env.RESEND_API_KEY.trim() : "";
    if (!resendApiKey || typeof deps.getAdminAuth().generatePasswordResetLink !== "function") {
      return res.status(503).json({ success: false, error: "UNAVAILABLE" });
    }

    let link = "";
    try {
      const generated = await deps.getAdminAuth().generatePasswordResetLink(email, { url: "https://afrisos.online", handleCodeInApp: false });
      const oobCode = (new URL(generated).searchParams.get("oobCode") || "").trim();
      if (!oobCode) return res.status(503).json({ success: false, error: "UNAVAILABLE" });
      link = `https://afrisos.online/auth/action?mode=resetPassword&oobCode=${encodeURIComponent(oobCode)}&continueUrl=https%3A%2F%2Fafrisos.online&lang=fr`;
    } catch (e: any) {
      // Compte inexistant : réponse neutre (aucune fuite sur l'existence d'une adresse)
      if (e?.code === "auth/user-not-found" || e?.errorInfo?.code === "auth/user-not-found") {
        return res.status(200).json({ success: true });
      }
      return res.status(503).json({ success: false, error: "UNAVAILABLE" });
    }

    const { html, text } = buildAfriSOSPasswordResetEmailContent(link);
    const resp = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendApiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: "AfriSOS <noreply@afrisos.online>",
        reply_to: "afrisos.app@gmail.com",
        to: email,
        subject: "Réinitialise ton mot de passe AfriSOS",
        html,
        text
      })
    });
    if (!resp.ok) return res.status(503).json({ success: false, error: "UNAVAILABLE" });
    return res.status(200).json({ success: true });
  } catch {
    return res.status(503).json({ success: false, error: "UNAVAILABLE" });
  }
}

async function handleSendVerificationEmail(req: express.Request, res: express.Response) {
  try {
    // 1. Authentification par jeton Firebase uniquement
    const authUser = await authenticateFirebaseRequest(req);
    if (!authUser || !authUser.uid) {
      return res.status(401).json({
        success: false,
        error: "Authentification requise."
      });
    }

    // 2. Récupération de l'adresse e-mail et du statut depuis le compte Firebase (Admin SDK), jamais depuis req.body
    if (!deps.getAdminAuth() || typeof deps.getAdminAuth().getUser !== "function") {
      return res.status(503).json({
        success: false,
        error: "Service d'authentification temporairement indisponible."
      });
    }

    let accountEmail = "";
    let isAlreadyVerified = false;
    try {
      const userRecord = await deps.getAdminAuth().getUser(authUser.uid);
      accountEmail = typeof userRecord?.email === "string" ? userRecord.email.trim() : "";
      isAlreadyVerified = Boolean(userRecord?.emailVerified);
    } catch {
      return res.status(503).json({
        success: false,
        error: "Impossible de vérifier les informations du compte."
      });
    }

    if (!accountEmail || isAlreadyVerified) {
      return res.status(200).json({
        success: true,
        alreadyVerified: true
      });
    }

    // 3. Vérification de la disponibilité de Firestore et limites de débit (fail-closed)
    if (!deps.getAdminDb() || typeof deps.getAdminDb().runTransaction !== "function" || typeof deps.getAdminDb().collection !== "function") {
      return res.status(503).json({
        success: false,
        error: "Service temporairement indisponible. Aucun e-mail envoyé."
      });
    }

    const nowMs = typeof (req as any)._testNowMs === "number" ? (req as any)._testNowMs : Date.now();
    const clientIp = getClientIpAddress(req);
    const ipHash = crypto.createHash("sha256").update(clientIp).digest("hex").slice(0, 32);

    // Limite par compte : 1 envoi toutes les 60 secondes
    const cooldown60s = await consumeFirestoreRateLimit(
      {
        scope: "auth_verify_email_60s",
        subject: authUser.uid,
        max: 1,
        windowMs: 60 * 1000,
        nowMs
      },
      deps.getAdminDb()
    );
    if (!cooldown60s.allowed) {
      return res.status(429).json({
        success: false,
        error: "Patiente quelques minutes avant de demander un nouvel e-mail."
      });
    }

    // Limite par compte : 5 envois par heure maximum
    const hourlyAccount = await consumeFirestoreRateLimit(
      {
        scope: "auth_verify_email_hour",
        subject: authUser.uid,
        max: 5,
        windowMs: 60 * 60 * 1000,
        nowMs
      },
      deps.getAdminDb()
    );
    if (!hourlyAccount.allowed) {
      return res.status(429).json({
        success: false,
        error: "Patiente quelques minutes avant de demander un nouvel e-mail."
      });
    }

    // Limite par adresse IP : 20 envois par heure maximum
    const hourlyIp = await consumeFirestoreRateLimit(
      {
        scope: "auth_verify_email_ip_hour",
        subject: ipHash,
        max: 20,
        windowMs: 60 * 60 * 1000,
        nowMs
      },
      deps.getAdminDb()
    );
    if (!hourlyIp.allowed) {
      return res.status(429).json({
        success: false,
        error: "Patiente quelques minutes avant de demander un nouvel e-mail."
      });
    }

    // 4 & 6. Vérification de RESEND_API_KEY et génération du lien de validation via Admin SDK
    const resendApiKey = typeof process.env.RESEND_API_KEY === "string" ? process.env.RESEND_API_KEY.trim() : "";
    if (!resendApiKey) {
      console.error("[verify-email] RESEND_API_KEY absente sur le serveur : repli sur l'e-mail Firebase");
      return res.status(503).json({
        success: false,
        error: "Service d'envoi d'e-mail temporairement indisponible."
      });
    }

    if (typeof deps.getAdminAuth().generateEmailVerificationLink !== "function") {
      return res.status(503).json({
        success: false,
        error: "Service d'envoi d'e-mail temporairement indisponible."
      });
    }

    let verificationLink = "";
    try {
      const generatedLink = await deps.getAdminAuth().generateEmailVerificationLink(accountEmail, {
        url: "https://afrisos.online",
        handleCodeInApp: false
      });
      const parsedUrl = new URL(generatedLink);
      const oobCode = (parsedUrl.searchParams.get("oobCode") || "").trim();
      if (!oobCode) {
        return res.status(503).json({
          success: false,
          error: "Impossible de générer le lien de validation."
        });
      }
      verificationLink = `https://afrisos.online/auth/action?mode=verifyEmail&oobCode=${encodeURIComponent(oobCode)}&continueUrl=https%3A%2F%2Fafrisos.online&lang=fr`;
    } catch {
      // Ne jamais journaliser le lien ni le code oobCode
      return res.status(503).json({
        success: false,
        error: "Impossible de générer le lien de validation."
      });
    }

    // 5. Envoi de l'e-mail via POST HTTPS vers https://api.resend.com/emails
    const { html, text } = buildAfriSOSVerificationEmailContent(verificationLink);

    try {
      const resendResponse = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: "AfriSOS <noreply@afrisos.online>",
          reply_to: "afrisos.app@gmail.com",
          to: accountEmail,
          subject: "Confirme ton adresse e-mail pour AfriSOS",
          html,
          text
        })
      });

      if (!resendResponse.ok) {
        // Journal de diagnostic (jamais la clé ni le lien) : code + raison donnée par Resend + domaine du destinataire
        const reason = await resendResponse.text().catch(() => "");
        console.error("[verify-email] Resend a refusé l'envoi", resendResponse.status, reason.slice(0, 300), "domaine:", accountEmail.split("@")[1] || "?");
        return res.status(503).json({
          success: false,
          error: "Service d'envoi d'e-mail temporairement indisponible."
        });
      }

      console.log("[verify-email] envoyé via Resend, domaine:", accountEmail.split("@")[1] || "?");
      return res.status(200).json({ success: true });
    } catch (sendErr: any) {
      console.error("[verify-email] erreur réseau Resend:", sendErr?.message || sendErr);
      return res.status(503).json({
        success: false,
        error: "Service d'envoi d'e-mail temporairement indisponible."
      });
    }
  } catch {
    return res.status(503).json({
      success: false,
      error: "Service d'envoi d'e-mail temporairement indisponible."
    });
  }
}

  return { handlePasswordResetEmail, handleSendVerificationEmail };
}

export function registerAuthEmailRoutes(app: Express, deps: AuthEmailRoutesDeps) {
  const { handlePasswordResetEmail, handleSendVerificationEmail } = createAuthEmailHandlers(deps);

  // 11b. POST /api/auth/send-verification-email : Envoi souverain de l'e-mail de validation d'adresse via Resend
  app.post("/api/auth/send-verification-email", handleSendVerificationEmail);
  // 11c. POST /api/auth/password-reset : e-mail de réinitialisation du mot de passe avec expéditeur « AfriSOS » (secours : Firebase)
  app.post("/api/auth/password-reset", handlePasswordResetEmail);
}
