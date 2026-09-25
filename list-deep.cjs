
const { S3Client, ListObjectsV2Command } = require("@aws-sdk/client-s3");

async function listR2Folders() {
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

  console.log(`Deep listing in bucket: ${bucketName}`);
  try {
    const response = await s3.send(new ListObjectsV2Command({
      Bucket: bucketName,
      MaxKeys: 100
    }));

    if (response.Contents) {
      console.log(`Total objects: ${response.Contents.length}`);
      response.Contents.forEach(obj => {
        console.log(`- ${obj.Key} (${obj.Size} bytes)`);
      });
    } else {
      console.log("Empty bucket.");
    }
  } catch (err) {
    console.error("Error:", err.message);
  }
}

listR2Folders();
