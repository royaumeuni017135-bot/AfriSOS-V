import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

async function testR2() {
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID;
  const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;
  const bucket = process.env.CLOUDFLARE_R2_BUCKET_NAME || 'afrisos-media';

  console.log('Testing R2 configuration:');
  console.log('accountId:', accountId ? `${accountId.substring(0, 6)}...` : 'MISSING');
  console.log('accessKeyId:', accessKeyId ? `${accessKeyId.substring(0, 6)}...` : 'MISSING');
  console.log('bucket:', bucket);

  if (!accountId || !accessKeyId || !secretAccessKey) {
    console.error('Missing credentials');
    return;
  }

  const s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey
    }
  });

  const testKey = `reports/images/test_upload_${Date.now()}.jpg`;
  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: testKey,
    ContentType: 'image/jpeg'
  });

  console.log('Generating signed URL...');
  const signedUrl = await getSignedUrl(s3, command, { expiresIn: 600 });
  console.log('Signed URL generated:', signedUrl.substring(0, 80) + '...');

  console.log('Attempting HTTP PUT to signed URL...');
  const testBuffer = Buffer.from('test-image-data-bytes');
  const res = await fetch(signedUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': 'image/jpeg'
    },
    body: testBuffer
  });

  console.log('PUT response status:', res.status, res.statusText);
  const text = await res.text();
  console.log('PUT response body:', text);

  // Check CORS preflight response simulation:
  console.log('\nChecking CORS simulation (OPTIONS request)...');
  const corsRes = await fetch(signedUrl, {
    method: 'OPTIONS',
    headers: {
      'Origin': 'https://ais-dev-rvedisw2a2c6mjm2vl4j7q-396268488751.europe-west2.run.app',
      'Access-Control-Request-Method': 'PUT',
      'Access-Control-Request-Headers': 'content-type'
    }
  });
  console.log('CORS OPTIONS response status:', corsRes.status, corsRes.statusText);
  console.log('CORS headers:');
  console.log('  access-control-allow-origin:', corsRes.headers.get('access-control-allow-origin'));
  console.log('  access-control-allow-methods:', corsRes.headers.get('access-control-allow-methods'));
  console.log('  access-control-allow-headers:', corsRes.headers.get('access-control-allow-headers'));
}

testR2().catch(e => console.error('Error:', e));
