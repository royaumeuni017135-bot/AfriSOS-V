const { S3Client, DeleteObjectCommand, ListObjectsV2Command } = require("@aws-sdk/client-s3");

async function deleteR2TestObjects() {
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID;
  const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;
  const bucketName = process.env.CLOUDFLARE_R2_BUCKET_NAME || "afrisos-media";

  const s3 = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  const testKeys = [
    "reports/images/test-user/test_1792800903197.jpg",
    "reports/images/test-user/test_1792800893923.jpg",
    "reports/images/test_checksum.jpg",
    "reports/images/test_citizen_4mo/1792577724419-test_unique_id-photo_terrain_4mo.jpg",
    "reports/images/test_upload_1792577072204.jpg",
    "publications/images/test-agent/1790280168998-test.jpg",
    "diagnostics/r2-real-test-1790274656568.txt",
    "test-diagnostic-1790266107867.txt"
  ];

  console.log(`=== DELETING ${testKeys.length} TEST OBJECTS FROM R2 BUCKET: ${bucketName} ===`);
  for (const key of testKeys) {
    try {
      console.log(`Deleting R2 object: ${key}...`);
      await s3.send(new DeleteObjectCommand({
        Bucket: bucketName,
        Key: key
      }));
      console.log(`  -> DELETED: ${key}`);
    } catch (e) {
      console.error(`  -> ERROR deleting ${key}:`, e.message);
    }
  }

  console.log("\nVerifying remaining objects in bucket...");
  const res = await s3.send(new ListObjectsV2Command({
    Bucket: bucketName,
    MaxKeys: 50
  }));
  const remainingKeys = (res.Contents || []).map(o => o.Key);
  console.log(`Remaining objects count: ${remainingKeys.length}`);
  const stillHasTest = remainingKeys.some(k => testKeys.includes(k));
  console.log(`Any deleted test key still present? ${stillHasTest ? 'YES (Error)' : 'NO (Success - Clean)'}`);
}

deleteR2TestObjects().catch(console.error);
