import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

let r2Client: S3Client | null = null;
function getR2Client(): S3Client | null {
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID;
  const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    return null;
  }

  if (!r2Client) {
    r2Client = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }
  return r2Client;
}

const ALLOWED_R2_FOLDERS = new Set([
  "reports/images",
  "reports/videos",
  "publications/images",
  "publications/videos",
]);

const ALLOWED_R2_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/heic",
  "image/heif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/3gpp",
]);

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ success: false, error: 'METHOD_NOT_ALLOWED' });
    return;
  }

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch { body = {}; }
    }
    const { fileName, contentType, folder } = body || {};

    if (!fileName || !contentType || !folder) {
      res.status(400).json({ error: "fileName, contentType and folder are required" });
      return;
    }

    if (!ALLOWED_R2_FOLDERS.has(folder)) {
      res.status(400).json({ error: "Invalid folder destination" });
      return;
    }

    if (!ALLOWED_R2_MIME_TYPES.has(contentType)) {
      res.status(400).json({ error: "Unsupported MIME type" });
      return;
    }

    const client = getR2Client();
    const bucketName = process.env.CLOUDFLARE_R2_BUCKET_NAME || "afrisos-media";
    const publicDomain = process.env.CLOUDFLARE_R2_PUBLIC_DOMAIN;

    if (!client) {
      res.status(503).json({ error: "Storage service not configured" });
      return;
    }

    const sanitizedName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
    const uniqueKey = `${folder}/${Date.now()}_${Math.random().toString(36).substring(2, 8)}_${sanitizedName}`;

    const command = new PutObjectCommand({
      Bucket: bucketName,
      Key: uniqueKey,
      ContentType: contentType,
    });

    const uploadUrl = await getSignedUrl(client, command, { expiresIn: 900 });
    const publicUrl = publicDomain
      ? `https://${publicDomain.replace(/^https?:\/\//, "")}/${uniqueKey}`
      : `/api/storage/media?key=${encodeURIComponent(uniqueKey)}`;

    res.status(200).json({
      uploadUrl,
      publicUrl,
      key: uniqueKey,
      expiresIn: 900,
    });
  } catch (err: any) {
    console.error("[Storage Presigned URL Error]:", err);
    res.status(500).json({ error: err?.message || "Failed to generate presigned upload URL" });
  }
}
