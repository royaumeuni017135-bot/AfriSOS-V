/**
 * Middleware CORS strict pour fonctions serverless Vercel.
 * Autorise UNIQUEMENT l'origine configurée dans APP_ORIGIN et localhost.
 * Jamais de wildcard "*" sur les routes protégées.
 */

const ALLOWED_STATIC_ORIGINS = new Set<string>([
  "http://localhost:3000",
  "http://localhost:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5173",
]);

export function applyCors(req: any, res: any): { isOptions: boolean; isAllowed: boolean } {
  const origin = req.headers?.origin || req.headers?.Origin;

  // Construction dynamique des origines autorisées avec APP_ORIGIN
  const allowedOrigins = new Set<string>(ALLOWED_STATIC_ORIGINS);
  const appOrigin = process.env.APP_ORIGIN;
  if (appOrigin) {
    appOrigin.split(",").forEach((o) => {
      const trimmed = o.trim();
      if (trimmed) allowedOrigins.add(trimmed);
    });
  }

  let isAllowed = false;
  if (origin && typeof origin === "string") {
    const isLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    if (isLocalhost || allowedOrigins.has(origin)) {
      isAllowed = true;
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS, PATCH");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With");
    }
  }

  const isOptions = req.method === "OPTIONS";
  if (isOptions) {
    res.status(204).end();
  }

  return { isOptions, isAllowed };
}
