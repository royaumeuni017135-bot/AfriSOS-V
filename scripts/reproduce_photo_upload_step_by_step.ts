import { S3Client, PutObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

// Helper to create a dummy valid-ish JPEG buffer of exact size
function createDummyJpeg(sizeBytes: number): Buffer {
  const buf = Buffer.alloc(sizeBytes);
  // JPEG SOI marker
  buf[0] = 0xFF; buf[1] = 0xD8;
  // APP0 marker
  buf[2] = 0xFF; buf[3] = 0xE0;
  buf[4] = 0x00; buf[5] = 0x10; // length 16
  buf.write('JFIF\0', 6, 'latin1');
  buf[11] = 0x01; buf[12] = 0x01; // version 1.1
  buf[13] = 0x00; // aspect ratio
  buf[14] = 0x00; buf[15] = 0x01; // density
  buf[16] = 0x00; buf[17] = 0x01;
  // Fill payload
  for (let i = 18; i < sizeBytes - 2; i++) {
    buf[i] = (i % 250);
  }
  // JPEG EOI marker
  buf[sizeBytes - 2] = 0xFF; buf[sizeBytes - 1] = 0xD9;
  return buf;
}

async function runStepByStepTest() {
  console.log('=== ÉTAPE 1 : GÉNÉRATION D\'UNE IMAGE JPEG DE 4 MO ===');
  const size = 4 * 1024 * 1024; // 4 Mo
  const jpegBuffer = createDummyJpeg(size);
  console.log(`Buffer généré avec succès : ${jpegBuffer.length} octets (${(jpegBuffer.length / (1024 * 1024)).toFixed(2)} Mo).`);
  console.log(`En-tête JPEG : 0x${jpegBuffer.subarray(0, 4).toString('hex').toUpperCase()}`);
  console.log(`Fin JPEG    : 0x${jpegBuffer.subarray(jpegBuffer.length - 2).toString('hex').toUpperCase()}`);

  console.log('\n=== ÉTAPE 2 : DEMANDE D\'URL PRÉ-SIGNÉE (/api/storage/presigned-url) ===');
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

  const uid = 'test_citizen_4mo';
  const fileName = 'photo_terrain_4mo.jpg';
  const contentType = 'image/jpeg';
  const folder = 'reports/images';
  const objectKey = `${folder}/${uid}/${Date.now()}-test_unique_id-${fileName}`;

  console.log(`Dossier : ${folder}`);
  console.log(`ObjectKey générée : ${objectKey}`);
  console.log(`Content-Type demandé : ${contentType}`);
  console.log(`Bucket cible : ${bucket}`);

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: objectKey,
    ContentType: contentType
  });

  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 600 });
  console.log(`URL pré-signée générée :`);
  console.log(uploadUrl.substring(0, 110) + '... (tronquée)');

  console.log('\n=== ÉTAPE 3 : ENVOI DU FLUX BINAIRE VIA HTTP PUT (EXACTEMENT COMME LE CLIENT) ===');
  const startTime = Date.now();
  const putResponse = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': contentType
    },
    body: jpegBuffer
  });
  const durationMs = Date.now() - startTime;

  console.log(`Statut HTTP     : ${putResponse.status} ${putResponse.statusText}`);
  console.log(`Durée transfert : ${durationMs} ms`);
  console.log('En-têtes de réponse R2 :');
  putResponse.headers.forEach((val, key) => {
    console.log(`   ${key}: ${val}`);
  });
  const responseBody = await putResponse.text();
  console.log(`Corps de réponse: ${responseBody || '(aucun corps, standard pour S3 PUT 200 OK)'}`);

  console.log('\n=== ÉTAPE 4 : CONTRÔLE D\'EXISTENCE ET D\'INTÉGRITÉ SUR R2 ===');
  try {
    const headRes = await s3.send(new HeadObjectCommand({
      Bucket: bucket,
      Key: objectKey
    }));
    console.log(`HeadObject sur R2 : OBJET TROUVÉ !`);
    console.log(`   Taille en base R2 : ${headRes.ContentLength} octets (${((headRes.ContentLength || 0) / (1024 * 1024)).toFixed(2)} Mo)`);
    console.log(`   Content-Type R2   : ${headRes.ContentType}`);
    console.log(`   ETag R2           : ${headRes.ETag}`);
    console.log(`   Dernière modif    : ${headRes.LastModified?.toISOString()}`);
  } catch (headErr: any) {
    console.error(`Erreur HeadObject :`, headErr?.message || headErr);
  }

  console.log('\n=== ÉTAPE 5 : VÉRIFICATION DE LA PRÉ-VOLÉE NAVIGATEUR (CORS OPTIONS) ===');
  const corsResponse = await fetch(uploadUrl, {
    method: 'OPTIONS',
    headers: {
      'Origin': 'https://afrisos.online',
      'Access-Control-Request-Method': 'PUT',
      'Access-Control-Request-Headers': 'content-type'
    }
  });
  console.log(`Statut CORS OPTIONS : ${corsResponse.status} ${corsResponse.statusText}`);
  console.log('En-têtes CORS retournés par R2 :');
  corsResponse.headers.forEach((val, key) => {
    console.log(`   ${key}: ${val}`);
  });
  const corsBody = await corsResponse.text();
  console.log(`Corps CORS OPTIONS   : ${corsBody || '(vide)'}`);
}

runStepByStepTest().catch(e => console.error('Erreur globale test:', e));
