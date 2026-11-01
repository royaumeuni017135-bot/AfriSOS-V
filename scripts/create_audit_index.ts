import { GoogleAuth } from 'google-auth-library';

async function main() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) {
    console.error('❌ FIREBASE_SERVICE_ACCOUNT non défini.');
    process.exit(1);
  }
  const credentials = JSON.parse(raw);
  const projectId = credentials.project_id || 'afri-3e790';
  const auth = new GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/datastore', 'https://www.googleapis.com/auth/cloud-platform']
  });
  const client = await auth.getClient();
  const token = (await client.getAccessToken()).token;

  const url = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/collectionGroups/deploymentAuditLogs/indexes`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      queryScope: 'COLLECTION',
      fields: [
        { fieldPath: 'who', order: 'ASCENDING' },
        { fieldPath: 'action', order: 'ASCENDING' },
        { fieldPath: 'timestamp', order: 'ASCENDING' }
      ]
    })
  });
  const text = await res.text();
  if (res.ok) {
    console.log("✅ Création de l'index lancée (la construction prend quelques minutes).");
    console.log(text);
  } else if (res.status === 409) {
    console.log("ℹ️ L'index existe déjà.");
  } else {
    console.error(`❌ Échec (${res.status}) : ${text}`);
    console.error("Si le code est 403 : le compte de service n'a pas le droit de créer des index, utilise la console Firebase.");
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
