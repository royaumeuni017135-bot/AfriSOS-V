import express from "express";
import path from "path";
import fs from "fs";
import {
  PUBLIC_PAGES,
  SAFETY_NOTICE,
  isPrivatePath,
  isWwwHost,
  isNonProductionHost,
  buildRobotsTxt,
  buildSitemapXml,
  renderPublicPage,
} from "../seoPages";
import { applyOverrides, type OverrideMap } from "../seoPagesEdit";

// ==================== RÉFÉRENCEMENT (SEO) ====================
// Page fondateur : chemin gardé ici uniquement (jamais dans robots.txt ni sitemap.xml, qui sont publics).
export const FOUNDER_PAGE_PATH = "/The_Throne_Of_Sylvester_Founder";

export const FOUNDER_HOSTS = new Set(
  String(process.env.FOUNDER_HOST || "")
    .split(",")
    .map((h) =>
      h
        .trim()
        .toLowerCase()
        .replace(/^https?:\/\//, "")
        .replace(/[\/:?#].*$/, "")
        .replace(/\s+/g, "")
    )
    .filter(Boolean)
);

export interface SeoAndHostDeps {
  getAdminDb: () => any;
}

export function registerSeoAndHostRoutes(app: express.Express, deps: SeoAndHostDeps) {
  // www -> sans www (301) pour une seule adresse officielle.
  app.use((req, res, next) => {
    if ((req.method === "GET" || req.method === "HEAD") && isWwwHost(req.headers.host)) {
      return res.redirect(301, `https://afrisos.online${req.originalUrl}`);
    }
    next();
  });

  // ── ADRESSE FONDATEUR SÉPARÉE (interrupteur : variable FOUNDER_HOST, éteint par défaut) ──
  // Sans la variable : aucun changement. Avec : l'adresse secrète sert le tableau Fondateur,
  // et toutes les autres adresses (afrisos.online, onrender.com…) refusent la page et les commandes Fondateur.
  app.use((req, res, next) => {
    if (FOUNDER_HOSTS.size === 0) return next();
    const host = String(req.hostname || "").toLowerCase();
    if (host === "localhost" || host === "127.0.0.1") return next();
    const p = req.path || "";
    if (FOUNDER_HOSTS.has(host)) {
      // Sur l'adresse Fondateur, le manifeste de l'appli est TOUJOURS celui de FoundPort (nom + icône), quelle que soit la page d'où on installe.
      if ((req.method === "GET" || req.method === "HEAD") && p === "/manifest.json") {
        for (const dir of ["dist", "public"]) {
          const f = path.join(process.cwd(), dir, "founder-manifest.json");
          if (fs.existsSync(f)) {
            res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
            res.setHeader("Cache-Control", "no-store");
            return res.send(fs.readFileSync(f, "utf8"));
          }
        }
      }
      if ((req.method === "GET" || req.method === "HEAD") && (p === "/" || p === "")) {
        return res.redirect(302, FOUNDER_PAGE_PATH);
      }
      return next();
    }
    const isFounderPage =
      p.toLowerCase() === FOUNDER_PAGE_PATH.toLowerCase() ||
      p.toLowerCase().startsWith(FOUNDER_PAGE_PATH.toLowerCase() + "/");
    const isFounderApi =
      p.startsWith("/api/founder/") ||
      p.startsWith("/api/admin/") ||
      p === "/api/founder" ||
      p === "/api/admin";
    if (isFounderPage) return res.status(404).type("text/plain").send("Not found");
    if (isFounderApi) return res.status(404).json({ success: false, error: "Not found" });
    next();
  });

  // Diagnostic public minimal : cette adresse est-elle l'adresse Fondateur ? (ne révèle aucun nom)
  app.get("/api/host-mode", (req, res) => {
    const host = String(req.hostname || "").toLowerCase();
    res.setHeader("Cache-Control", "no-store");
    res.json({ separated: FOUNDER_HOSTS.size > 0, founderHost: FOUNDER_HOSTS.has(host) });
  });

  // Pages privées ou techniques, et tout le site de test : jamais indexés.
  app.use((req, res, next) => {
    if (isNonProductionHost(req.headers.host) || isPrivatePath(req.path, FOUNDER_PAGE_PATH)) {
      res.setHeader("X-Robots-Tag", "noindex, nofollow");
    }
    next();
  });

  app.get("/robots.txt", (req, res) => {
    res.type("text/plain; charset=utf-8").send(buildRobotsTxt(isNonProductionHost(req.headers.host)));
  });

  app.get("/sitemap.xml", (req, res) => {
    if (isNonProductionHost(req.headers.host)) return res.status(404).type("text/plain").send("Not found");
    res.type("application/xml; charset=utf-8").send(buildSitemapXml(new Date().toISOString().slice(0, 10)));
  });

  // Textes modifiés par le Fondateur (publicConfig/seoPages), relus au plus toutes les 60 s ; en cas de souci on garde les textes d'origine.
  let seoOverridesCache: { at: number; data: OverrideMap } = { at: 0, data: {} };
  async function getSeoOverrides(force = false): Promise<OverrideMap> {
    if (!force && Date.now() - seoOverridesCache.at < 60_000) return seoOverridesCache.data;
    try {
      const adminDb = deps.getAdminDb();
      if (!adminDb) return seoOverridesCache.data;
      const snap = await adminDb.collection("publicConfig").doc("seoPages").get();
      const pages = snap.exists ? snap.data()?.pages || {} : {};
      seoOverridesCache = { at: Date.now(), data: pages as OverrideMap };
    } catch (err) {
      console.warn("[SEO] lecture des textes modifiés impossible:", (err as any)?.message || err);
      seoOverridesCache = { ...seoOverridesCache, at: Date.now() };
    }
    return seoOverridesCache.data;
  }

  for (const seoPage of PUBLIC_PAGES) {
    app.get([seoPage.path, `${seoPage.path}/`], async (_req, res) => {
      const overrides = await getSeoOverrides();
      const page = applyOverrides(PUBLIC_PAGES, overrides, SAFETY_NOTICE).find((p) => p.path === seoPage.path) || seoPage;
      res.type("text/html; charset=utf-8").send(renderPublicPage(page));
    });
  }

  return { getSeoOverrides };
}
