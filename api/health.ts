import { SERVER_VERSION } from "../src/config/appVersion";

export default function handler(_req: any, res: any) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.status(200).json({
    status: "ok",
    service: "AfriSOS Territorial Intelligence Server",
    version: SERVER_VERSION,
    geminiAvailable: Boolean(process.env.GEMINI_API_KEY),
    r2Available: Boolean(
      process.env.CLOUDFLARE_R2_ACCOUNT_ID &&
      process.env.CLOUDFLARE_R2_ACCESS_KEY_ID &&
      process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY
    )
  });
}
