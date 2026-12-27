import type express from "express";
import fs from "fs";
import path from "path";

export function handleAssetLinksJson(_req: express.Request, res: express.Response): void {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  const publicFilePath = path.join(process.cwd(), "public", ".well-known", "assetlinks.json");
  const distFilePath = path.join(process.cwd(), "dist", ".well-known", "assetlinks.json");

  let targetPath = publicFilePath;
  if (!fs.existsSync(targetPath) && fs.existsSync(distFilePath)) {
    targetPath = distFilePath;
  }

  if (fs.existsSync(targetPath)) {
    try {
      const content = fs.readFileSync(targetPath, "utf-8");
      res.status(200).send(content);
      return;
    } catch (err) {
      console.error("[AssetLinks] Error reading assetlinks.json:", err);
    }
  }

  // Fallback valide si le fichier n'est pas trouvé sur le disque
  res.status(200).send(JSON.stringify([
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "com.afrisos.app",
        sha256_cert_fingerprints: []
      }
    }
  ], null, 2));
}
