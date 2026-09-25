
const { S3Client, GetBucketCorsCommand } = require("@aws-sdk/client-s3");

async function checkCORS() {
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

  console.log(`Checking CORS for bucket: ${bucketName}`);
  try {
    const response = await s3.send(new GetBucketCorsCommand({
      Bucket: bucketName
    }));
    console.log("CORS Configuration:");
    console.log(JSON.stringify(response.CORSRules, null, 2));
  } catch (err) {
    if (err.name === 'NoSuchCORSConfiguration') {
      console.log("No CORS configuration found for this bucket.");
    } else {
      console.error("Error fetching CORS:", err.message);
    }
  }
}

checkCORS();
