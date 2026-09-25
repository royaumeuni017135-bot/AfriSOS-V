
const { S3Client, ListObjectsV2Command } = require("@aws-sdk/client-s3");

async function listR2Objects() {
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

  console.log(`Listing objects in bucket: ${bucketName}`);
  try {
    const response = await s3.send(new ListObjectsV2Command({
      Bucket: bucketName,
      Prefix: "publications/images/",
      MaxKeys: 20
    }));

    if (response.Contents) {
      console.log(`Found ${response.Contents.length} objects.`);
      response.Contents.sort((a, b) => b.LastModified - a.LastModified).forEach(obj => {
        console.log(`- ${obj.Key} (${obj.Size} bytes) [Modified: ${obj.LastModified}]`);
      });
    } else {
      console.log("No objects found with prefix 'publications/images/'.");
    }
  } catch (err) {
    console.error("Error listing objects:", err.message);
  }
}

listR2Objects();
