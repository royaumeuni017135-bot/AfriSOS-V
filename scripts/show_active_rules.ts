import { GoogleAuth } from 'google-auth-library';
import * as fs from 'fs';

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
    scopes: ['https://www.googleapis.com/auth/firebase', 'https://www.googleapis.com/auth/cloud-platform']
  });
  const client = await auth.getClient();
  const token = (await client.getAccessToken()).token;
  const headers = { Authorization: `Bearer ${token}` };

  const relRes = await fetch(`https://firebaserules.googleapis.com/v1/projects/${projectId}/releases/cloud.firestore`, { headers });
  if (!relRes.ok) {
    console.error(`❌ Release introuvable (${relRes.status}): ${await relRes.text()}`);
    process.exit(1);
  }
  const release: any = await relRes.json();
  console.log('Ruleset ACTIF :', release.rulesetName);
  console.log('Dernière mise à jour :', release.updateTime);

  const rsRes = await fetch(`https://firebaserules.googleapis.com/v1/${release.rulesetName}`, { headers });
  if (!rsRes.ok) {
    console.error(`❌ Lecture du ruleset impossible (${rsRes.status}): ${await rsRes.text()}`);
    process.exit(1);
  }
  const rs: any = await rsRes.json();
  const content: string = rs.source?.files?.[0]?.content || '';
  fs.writeFileSync('ruleset_en_ligne.rules', content);

  const local = fs.readFileSync('firestore.rules', 'utf8');
  console.log('Taille en ligne :', Buffer.byteLength(content), 'octets | taille de firestore.rules :', Buffer.byteLength(local), 'octets');
  console.log('Règle fourre-tout {doc=**} en ligne :', content.includes('{doc=**}') ? 'OUI (permissif)' : 'non');
  console.log('Identique à firestore.rules :', content.trim() === local.trim() ? 'OUI' : 'NON');
  console.log('Copie de sauvegarde : ruleset_en_ligne.rules');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
