import express from "express";
import helmet from "helmet";
import path from "path";
import crypto from "crypto";
import fs from "fs";

function getInlineScriptHashes(): string[] {
  try {
    const distPath = path.join(process.cwd(), "dist");
    const indexPath = path.join(distPath, "index.html");
    if (!fs.existsSync(indexPath)) return [];

    const html = fs.readFileSync(indexPath, "utf8");
    const scriptRegex = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
    const hashes: string[] = [];

    let match;
    while ((match = scriptRegex.exec(html)) !== null) {
      // Le navigateur calcule l'empreinte sur le texte EXACT du script (espaces et retours à la ligne compris) : pas de trim().
      const content = match[1];
      if (content.trim()) {
        const hash = crypto.createHash("sha256").update(content).digest("base64");
        hashes.push(`'sha256-${hash}'`);
      }
    }
    return hashes;
  } catch (err) {
    console.warn("[CSP] Error extracting script hashes:", err);
    return [];
  }
}

export function registerEarlySecurityMiddleware(app: express.Express): void {
  // Sécurité : en production, les raccourcis réservés aux tests ne peuvent jamais être utilisés (défense en profondeur).
  if (process.env.NODE_ENV === "production") {
    const TEST_ONLY_REQUEST_KEYS = [
      "_testAuthUser",
      "_testDb",
      "_testAdminDb",
      "_skipModuleCheck",
      "trustTestAuthUser",
      "badgeTestAuthUser",
    ];
    app.use((req, _res, next) => {
      for (const k of TEST_ONLY_REQUEST_KEYS) delete (req as any)[k];
      next();
    });
  }

  let cspReportCount = 0;
  let cspReportMinute = new Date().getMinutes();

  app.post(
    "/api/csp-report",
    express.json({ type: ["application/json", "application/csp-report", "application/reports+json"], limit: "20kb" }),
    (req, res) => {
      const currentMinute = new Date().getMinutes();
      if (currentMinute !== cspReportMinute) {
        cspReportMinute = currentMinute;
        cspReportCount = 0;
      }

      if (cspReportCount < 100) {
        const report = req.body?.["csp-report"] || req.body?.[0]?.body || req.body;
        if (report) {
          const reduced = {
            directive: report["violated-directive"] || report.effectiveDirective,
            blockedUri: report["blocked-uri"] || report.blockedURL,
            documentUri: (report["document-uri"] || report.documentURL || "").split("?")[0],
            sourceFile: report["source-file"] || report.sourceFile,
          };
          console.warn("[CSP_REPORT]", JSON.stringify(reduced));
          cspReportCount++;
        }
      }
      res.sendStatus(204);
    }
  );

  // Pages de connexion Firebase servies sous notre propre domaine (/__/auth/* et /__/firebase/init.json) :
  // la connexion Google affiche alors « afrisos.online » au lieu du nom technique firebaseapp.com.
  // Adresse fixe côté Firebase (aucune adresse choisie par l'utilisateur) ; placé avant helmet : ces pages gardent leurs propres en-têtes.
  const FIREBASE_AUTH_UPSTREAM = "https://afri-3e790.firebaseapp.com";
  app.get(/^\/__\/(auth\/[A-Za-z0-9_.\-\/]*|firebase\/init\.json)$/, async (req, res) => {
    try {
      if (req.path.includes("..")) return res.sendStatus(400);
      const r = await fetch(FIREBASE_AUTH_UPSTREAM + req.originalUrl, {
        signal: AbortSignal.timeout(8000),
        redirect: "follow",
      });
      const body = Buffer.from(await r.arrayBuffer());
      const ct = r.headers.get("content-type");
      if (ct) res.setHeader("Content-Type", ct);
      const cc = r.headers.get("cache-control");
      if (cc) res.setHeader("Cache-Control", cc);
      res.status(r.status).send(body);
    } catch (err: any) {
      console.error("[firebase-auth-proxy]", err?.message || err);
      res.status(502).send("Connexion momentanément indisponible.");
    }
  });

  const inlineScriptHashes = process.env.NODE_ENV === "production" ? getInlineScriptHashes() : [];

  app.use(
    helmet({
      contentSecurityPolicy:
        process.env.NODE_ENV === "production"
          ? {
              useDefaults: false,
              reportOnly: true,
              directives: {
                defaultSrc: ["'self'"],
                scriptSrc: ["'self'", "https://apis.google.com", ...inlineScriptHashes],
                styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://unpkg.com"],
                fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
                imgSrc: ["'self'", "data:", "blob:", "https:"],
                mediaSrc: ["'self'", "blob:", "https:"],
                connectSrc: [
                  "'self'",
                  "https://*.googleapis.com",
                  "https://apis.google.com",
                  "https://unpkg.com",
                  "https://fonts.gstatic.com",
                  "https://lh3.googleusercontent.com",
                  "https://images.unsplash.com",
                  "https://www.google.com",
                  "https://www.gstatic.com",
                  "https://*.firebaseio.com",
                  "wss://*.firebaseio.com",
                  "https://*.firebaseapp.com",
                  "https://*.cloudflarestorage.com",
                  "https://*.r2.dev",
                  "https://nominatim.openstreetmap.org",
                  "https://overpass-api.de",
                  "https://overpass.kumi.systems",
                  "https://overpass.private.coffee",
                  "https://router.project-osrm.org",
                  "https://routing.openstreetmap.de",
                  "https://api.open-meteo.com",
                  "https://api.dicebear.com",
                  "https://*.tile.openstreetmap.org",
                  "https://server.arcgisonline.com",
                ],
                frameSrc: ["'self'", "https://*.firebaseapp.com", "https://accounts.google.com"],
                workerSrc: ["'self'", "blob:"],
                manifestSrc: ["'self'"],
                objectSrc: ["'none'"],
                baseUri: ["'self'"],
                formAction: ["'self'"],
                frameAncestors: ["'self'"],
                reportUri: ["/api/csp-report"],
              },
            }
          : false,
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: false,
      crossOriginResourcePolicy: false,
      frameguard: process.env.NODE_ENV === "production" ? { action: "sameorigin" } : false,
      referrerPolicy: false,
      strictTransportSecurity: { maxAge: 15552000, includeSubDomains: false },
    })
  );
  app.set("trust proxy", 1);
}

export function registerCorsMiddleware(app: express.Express): void {
  // ==================== STRICT CORS CONFIGURATION ====================
  // Seuls localhost et l'origine de production APP_ORIGIN sont autorisés
  const ALLOWED_ORIGINS = new Set<string>([
    "http://localhost:3000",
    "http://localhost:5173",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:5173",
    "https://afrisos.online",
    "https://www.afrisos.online",
  ]);

  if (process.env.APP_ORIGIN) {
    process.env.APP_ORIGIN.split(",").forEach((orig) => {
      const trimmed = orig.trim();
      if (trimmed) ALLOWED_ORIGINS.add(trimmed);
    });
  }

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      // Sécurité : en production, l'adresse locale (localhost) n'est plus acceptée.
      const isLocalhost =
        process.env.NODE_ENV !== "production" && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
      const isAllowed =
        (process.env.NODE_ENV !== "production"
          ? ALLOWED_ORIGINS.has(origin)
          : ALLOWED_ORIGINS.has(origin) && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) ||
        isLocalhost;
      if (isAllowed) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Access-Control-Allow-Credentials", "true");
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, PATCH");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
      }
    }
    if (req.method === "OPTIONS") {
      return res.sendStatus(204);
    }
    next();
  });
}
