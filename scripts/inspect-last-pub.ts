import { initializeApp, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { S3Client, HeadObjectCommand } from "@aws-sdk/client-s3";

async function inspect() {
  const targetProjectId = process.env.VITE_FIREBASE_PROJECT_ID || "afri-3e790";
  if (getApps().length === 0) {
    initializeApp({
      projectId: targetProjectId
    });
  }
  const db = getFirestore();
  
  const snapshot = await db.collection("publications")
    .orderBy("createdAt", "desc")
    .limit(1)
    .get();

  if (snapshot.empty) {
    console.log("FIRESTORE_DOCUMENT : NONE");
    console.log("FIRESTORE_CREATED : NON");
    return;
  }

  const doc = snapshot.docs[0];
  const data = doc.data();

  console.log("FIRESTORE_DOCUMENT :", doc.id);
  console.log("FIRESTORE_CREATED : OUI");
  console.log("MEDIA_URL :", data.mediaUrl);
  console.log("MEDIA_TYPE :", data.mediaType);
  console.log("CREATED_AT :", data.createdAt);
  console.log("STATUS :", data.status);

  // Extract key from mediaUrl
  const url = data.mediaUrl || "";
  const match = url.match(/key=([^&]+)/);
  const objectKey = match ? decodeURIComponent(match[1]) : "";
  console.log("R2_OBJECT :", objectKey || "INCONNU");

  if (!objectKey) {
    console.log("R2_FOUND : NON");
    return;
  }

  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID;
  const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;
  const bucketName = process.env.CLOUDFLARE_R2_BUCKET_NAME || "afrisos-media";

  if (!accountId || !accessKeyId || !secretAccessKey) {
    console.log("R2_FOUND : NON (Credentials manquants)");
    return;
  }

  const s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey }
  });

  try {
    const cmd = new HeadObjectCommand({ Bucket: bucketName, Key: objectKey });
    const res = await s3.send(cmd);
    console.log("R2_FOUND : OUI");
    console.log("R2_SIZE :", res.ContentLength);
    console.log("R2_CONTENT_TYPE :", res.ContentType);
  } catch (err: any) {
    console.log("R2_FOUND : NON");
    console.log("R2_ERROR :", err.name, err.message);
  }
}

inspect().catch(console.error);
