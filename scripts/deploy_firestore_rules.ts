import { GoogleAuth } from 'google-auth-library';
import * as fs from 'fs';
import * as path from 'path';

async function deployRules() {
  console.log("==================================================================");
  console.log("   DÉPLOIEMENT OFFICIEL DU RULESET FIRESTORE VIA GOOGLE CLOUD    ");
  console.log("==================================================================\n");

  const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccountRaw) {
    console.error("❌ FIREBASE_SERVICE_ACCOUNT non défini dans l'environnement.");
    process.exit(1);
  }

  const credentials = JSON.parse(serviceAccountRaw);
  const projectId = credentials.project_id || 'afri-3e790';

  const rulesPath = path.join(process.cwd(), 'firestore.rules');
  const rulesContent = fs.readFileSync(rulesPath, 'utf8');
  const rulesByteSize = Buffer.byteLength(rulesContent, 'utf8');

  console.log(`📦 Projet cible : ${projectId}`);
  console.log(`📄 Fichier : firestore.rules (${rulesByteSize} octets, ${rulesContent.split('\n').length} lignes)`);

  const auth = new GoogleAuth({
    credentials,
    scopes: [
      'https://www.googleapis.com/auth/firebase',
      'https://www.googleapis.com/auth/cloud-platform'
    ]
  });

  const client = await auth.getClient();
  const tokenResponse = await client.getAccessToken();
  const accessToken = tokenResponse.token;

  if (!accessToken) {
    throw new Error("Impossible d'obtenir un access token Google Cloud.");
  }

  // 1. Création du nouveau Ruleset
  console.log("\n🚀 1. Création du nouveau Ruleset via Firebase Rules API...");
  const createRulesetUrl = `https://firebaserules.googleapis.com/v1/projects/${projectId}/rulesets`;
  
  const createRes = await fetch(createRulesetUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      source: {
        files: [
          {
            name: 'firestore.rules',
            content: rulesContent
          }
        ]
      }
    })
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Échec de création du ruleset (${createRes.status}): ${errText}`);
  }

  const rulesetData = await createRes.json();
  const rulesetName = rulesetData.name; // projects/afri-3e790/rulesets/<UUID>
  const rulesetId = rulesetName.split('/').pop();
  const createTime = rulesetData.createTime;

  console.log(`  ✅ Nouveau Ruleset créé avec succès !`);
  console.log(`  🔑 Identifiant : ${rulesetId}`);
  console.log(`  🕒 Date de création : ${createTime}`);

  // 2. Publication / Mise à jour de la release "cloud.firestore"
  console.log("\n🚀 2. Activation de la release 'cloud.firestore' avec ce ruleset...");
  const releaseName = `projects/${projectId}/releases/cloud.firestore`;
  const updateReleaseUrl = `https://firebaserules.googleapis.com/v1/${releaseName}`;

  const releaseRes = await fetch(updateReleaseUrl, {
    method: 'PATCH',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      release: {
        name: releaseName,
        rulesetName: rulesetName
      }
    })
  });

  if (!releaseRes.ok) {
    console.log("  ⚠️ Release inexistante ou mise à jour directe refusée, tentative de création...");
    const postReleaseUrl = `https://firebaserules.googleapis.com/v1/projects/${projectId}/releases`;
    const postReleaseRes = await fetch(postReleaseUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        name: releaseName,
        rulesetName: rulesetName
      })
    });

    if (!postReleaseRes.ok) {
      const errText = await postReleaseRes.text();
      throw new Error(`Échec de publication de la release (${postReleaseRes.status}): ${errText}`);
    }
  }

  console.log(`  ✅ Release 'cloud.firestore' activée sur le projet ${projectId} !`);
  console.log("\n==================================================================");
  console.log("🎉 RAPPORT DE PUBLICATION OFFICIEL DU RULESET :");
  console.log(`   - Identifiant du Ruleset : ${rulesetId}`);
  console.log(`   - Nom complet : ${rulesetName}`);
  console.log(`   - Date de publication : ${createTime}`);
  console.log(`   - Taille du ruleset publié : ${rulesByteSize} octets`);
  console.log("==================================================================\n");
}

deployRules().catch(err => {
  console.error("❌ Erreur lors du déploiement des règles:", err);
  process.exit(1);
});
