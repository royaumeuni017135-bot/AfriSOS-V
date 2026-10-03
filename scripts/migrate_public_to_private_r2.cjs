/**
 * SCRIPT PROPOSÉ (NON EXÉCUTÉ) - MIGRATION DES FICHIERS PUBLICS VERS LE BUCKET PRIVÉ
 * 
 * Ce script permet de migrer automatiquement tous les fichiers existants des dossiers :
 * - identity/sentinel-applications/
 * - wallet/proofs/
 * 
 * du bucket public (CLOUDFLARE_R2_BUCKET_NAME, ex: afrisos-media)
 * vers le bucket privé (R2_PRIVATE_BUCKET_NAME, ex: afrisos-private).
 * 
 * Utilisation :
 * node scripts/migrate_public_to_private_r2.cjs
 */

const { S3Client, ListObjectsV2Command, CopyObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
require('dotenv').config();

const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID;
const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY;

const sourceBucket = process.env.CLOUDFLARE_R2_BUCKET_NAME || 'afrisos-media';
const targetPrivateBucket = process.env.R2_PRIVATE_BUCKET_NAME || process.env.CLOUDFLARE_R2_PRIVATE_BUCKET_NAME || 'afrisos-private';

if (!accountId || !accessKeyId || !secretAccessKey) {
  console.error("❌ Variables d'environnement R2 manquantes.");
  process.exit(1);
}

const s3 = new S3Client({
  region: 'auto',
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId, secretAccessKey },
});

const FOLDERS_TO_MIGRATE = [
  'identity/sentinel-applications',
  'wallet/proofs'
];

async function migrateFolder(folderPrefix) {
  console.log(`\n📦 Analyse du dossier : ${folderPrefix} ...`);
  let continuationToken = undefined;
  let totalMigrated = 0;

  do {
    const listCmd = new ListObjectsV2Command({
      Bucket: sourceBucket,
      Prefix: folderPrefix,
      ContinuationToken: continuationToken,
    });

    const listRes = await s3.send(listCmd);
    const objects = listRes.Contents || [];

    for (const obj of objects) {
      const key = obj.Key;
      if (!key) continue;

      console.log(`➡️  Copie de ${key} (${sourceBucket} -> ${targetPrivateBucket})`);

      try {
        // 1. Copier vers le bucket privé
        await s3.send(new CopyObjectCommand({
          Bucket: targetPrivateBucket,
          CopySource: `${sourceBucket}/${encodeURIComponent(key)}`,
          Key: key,
        }));

        // 2. Supprimer du bucket public d'origine
        await s3.send(new DeleteObjectCommand({
          Bucket: sourceBucket,
          Key: key,
        }));

        totalMigrated++;
        console.log(`✅ Fichier déplacé avec succès : ${key}`);
      } catch (err) {
        console.error(`❌ Échec de migration pour ${key}:`, err.message);
      }
    }

    continuationToken = listRes.NextContinuationToken;
  } while (continuationToken);

  console.log(`🎉 Migration terminée pour ${folderPrefix} : ${totalMigrated} fichier(s) déplacé(s).`);
}

async function runMigration() {
  console.log("=== DEBUT DE LA MIGRATION BUCKET PUBLIC -> BUCKET PRIVE ===");
  console.log(`Source : ${sourceBucket}`);
  console.log(`Cible  : ${targetPrivateBucket}`);

  for (const folder of FOLDERS_TO_MIGRATE) {
    await migrateFolder(folder);
  }

  console.log("\n=== MIGRATION GLOBALE TERMINEE AVEC SUCCES ===");
}

// Décommenter la ligne suivante pour exécuter manuellement :
// runMigration();
