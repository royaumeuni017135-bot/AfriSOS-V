import { GoogleAuth } from 'google-auth-library';
import * as fs from 'fs';
import * as path from 'path';

async function compileRules() {
  const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccountRaw) {
    console.error("❌ FIREBASE_SERVICE_ACCOUNT non défini.");
    process.exit(1);
  }

  const credentials = JSON.parse(serviceAccountRaw);
  const projectId = credentials.project_id || 'afri-3e790';

  const rulesPath = path.join(process.cwd(), 'firestore.rules');
  const rulesContent = fs.readFileSync(rulesPath, 'utf8');

  const auth = new GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/firebase', 'https://www.googleapis.com/auth/cloud-platform']
  });

  const client = await auth.getClient();
  const tokenResponse = await client.getAccessToken();
  const accessToken = tokenResponse.token;

  if (!accessToken) {
    throw new Error("Impossible d'obtenir un access token.");
  }

  const url = `https://firebaserules.googleapis.com/v1/projects/${projectId}/rulesets`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      source: {
        files: [{ name: 'firestore.rules', content: rulesContent }]
      }
    })
  });

  if (!res.ok) {
    console.error(`❌ Erreur ${res.status}: ${await res.text()}`);
    process.exit(1);
  }

  const data: any = await res.json();
  const rulesetId = data.name.split('/').pop();
  console.log(`✅ Ruleset compilé avec succès !`);
  console.log(`🔑 UUID : ${rulesetId}`);
}

compileRules().catch(console.error);
