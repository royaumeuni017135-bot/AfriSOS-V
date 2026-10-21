import { GoogleAuth } from 'google-auth-library';
import * as fs from 'fs';
import * as path from 'path';

async function main() {
  const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccountRaw) {
    console.error("❌ FIREBASE_SERVICE_ACCOUNT non défini.");
    process.exit(1);
  }

  const credentials = JSON.parse(serviceAccountRaw);
  const projectId = credentials.project_id || 'afri-3e790';

  const auth = new GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/firebase', 'https://www.googleapis.com/auth/cloud-platform']
  });

  const client = await auth.getClient();
  const tokenResponse = await client.getAccessToken();
  const accessToken = tokenResponse.token;

  const ids = [
    { id: 'f204d508-fe8a-4da3-b252-613c4adb164a', label: 'ancien' },
    { id: 'bb518a98-2dba-4c1d-85f1-8e0cb6e4d03b', label: 'actif' }
  ];

  for (const item of ids) {
    console.log(`\n--- Fetching ${item.label} (${item.id}) ---`);
    const url = `https://firebaserules.googleapis.com/v1/projects/${projectId}/rulesets/${item.id}`;
    const res = await fetch(url, {
      headers: { 'Authorization': `Bearer ${accessToken}` }
    });

    if (!res.ok) {
      console.error(`❌ Erreur ${res.status}: ${await res.text()}`);
      continue;
    }

    const data: any = await res.json();
    const content = data.source?.files?.[0]?.content;
    if (content) {
      const fileName = `ruleset_${item.label}.rules`;
      fs.writeFileSync(fileName, content);
      console.log(`✅ Sauvegardé dans ${fileName}`);
    } else {
      console.log("⚠️ Aucun contenu trouvé.");
    }
  }
}

main().catch(console.error);
