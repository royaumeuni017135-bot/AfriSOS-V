import fs from "fs";
import path from "path";

function getAppVersion(): string {
  try {
    const versionPath = path.join(process.cwd(), "public", "version.json");
    if (fs.existsSync(versionPath)) {
      const raw = fs.readFileSync(versionPath, "utf-8");
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.version === "string") {
        return parsed.version;
      }
    }
  } catch {
    // Fallback silencieux en cas d'environnement restreint
  }
  return "0.9.0";
}

export default function handler(_req: any, res: any) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Access-Control-Allow-Origin", "*");
  const version = getAppVersion();
  res.status(200).json({
    status: "ok",
    service: "AfriSOS Territorial Intelligence Server (Serverless Health)",
    version,
    geminiAvailable: Boolean(process.env.GEMINI_API_KEY),
    r2Available: Boolean(
      process.env.CLOUDFLARE_R2_ACCOUNT_ID &&
      process.env.CLOUDFLARE_R2_ACCESS_KEY_ID &&
      process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY
    )
  });
}
