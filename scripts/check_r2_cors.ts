import { S3Client, PutBucketCorsCommand, GetBucketCorsCommand } from '@aws-sdk/client-s3';

async function checkAndSetCors() {
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID;
  const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;
  const bucket = process.env.CLOUDFLARE_R2_BUCKET_NAME || 'afrisos-media';

  const s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: accessKeyId!,
      secretAccessKey: secretAccessKey!
    }
  });

  console.log(`Checking existing CORS on bucket: ${bucket}`);
  try {
    const existing = await s3.send(new GetBucketCorsCommand({ Bucket: bucket }));
    console.log('Existing CORS rules:', JSON.stringify(existing.CORSRules, null, 2));
  } catch (err: any) {
    console.log('GetBucketCors error:', err?.name, err?.message);
  }
}

checkAndSetCors();
