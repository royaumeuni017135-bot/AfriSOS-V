import { GoogleAuth } from 'google-auth-library';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as fs from 'fs';
import * as path from 'path';

function compareLineByLine(text1: string, text2: string): string[] {
  const lines1 = text1.split('\n');
  const lines2 = text2.split('\n');
  const diffs: string[] = [];
  const maxLen = Math.max(lines1.length, lines2.length);

  for (let i = 0; i < maxLen; i++) {
    const l1 = lines1[i];
    const l2 = lines2[i];
    if (l1 !== l2) {
      if (l1 === undefined) {
        diffs.push(`+ Ligne ${i + 1} en local : "${l2.slice(0, 80)}"`);
      } else if (l2 === undefined) {
        diffs.push(`- Ligne ${i + 1} sur distant : "${l1.slice(0, 80)}"`);
      } else {
        diffs.push(`~ Ligne ${i + 1} : distant="${l1.trim().slice(0, 50)}" <==> local="${l2.trim().slice(0, 50)}"`);
      }
    }
  }
  return diffs;
}

async function runAudit() {
  console.log("==================================================================");
  console.log("   AUDIT SOUVERAIN EN LECTURE SEULE (SANS AUCUNE MODIFICATION)    ");
  console.log("==================================================================\n");

  const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccountRaw) {
    console.error("❌ FIREBASE_SERVICE_ACCOUNT manquant.");
    process.exit(1);
  }

  const credentials = JSON.parse(serviceAccountRaw);
  const projectId = credentials.project_id || 'afri-3e790';

  // 1. Google Auth pour Firebase Rules API
  const auth = new GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/cloud-platform']
  });
  const client = await auth.getClient();
  const tokenRes = await client.getAccessToken();
  const accessToken = tokenRes.token;

  // ------------------------------------------------------------------
  // POINT 1 : Release et Ruleset actif sur afri-3e790
  // ------------------------------------------------------------------
  console.log("🔍 1. INTERROGATION DU RULESET ACTIF SUR FIRESTORE...");
  const releaseUrl = `https://firebaserules.googleapis.com/v1/projects/${projectId}/releases/cloud.firestore`;
  const releaseRes = await fetch(releaseUrl, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  let activeRulesetName = '';
  let activeRulesetId = '';
  let activeReleaseTime = '';

  if (releaseRes.ok) {
    const releaseData = await releaseRes.json();
    activeRulesetName = releaseData.rulesetName || '';
    activeRulesetId = activeRulesetName.split('/').pop() || '';
    activeReleaseTime = releaseData.updateTime || releaseData.createTime || '';
    console.log(`  - Release cloud.firestore active : ${releaseData.name}`);
    console.log(`  - Ruleset actif : ${activeRulesetId}`);
    console.log(`  - Date d'activation de la release : ${activeReleaseTime}`);
  } else {
    console.warn(`  ⚠️ Impossible de lire la release cloud.firestore (${releaseRes.status})`);
  }

  // Informations détaillées du ruleset actif
  let activeRulesetContent = '';
  let activeRulesetCreateTime = '';
  if (activeRulesetName) {
    const rulesetUrl = `https://firebaserules.googleapis.com/v1/${activeRulesetName}`;
    const rRes = await fetch(rulesetUrl, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (rRes.ok) {
      const rData = await rRes.json();
      activeRulesetContent = rData.source?.files?.[0]?.content || '';
      activeRulesetCreateTime = rData.createTime || '';
      console.log(`  - Date de création du ruleset actif : ${activeRulesetCreateTime}`);
    }
  }

  // ------------------------------------------------------------------
  // POINT 2 : Comparaison avec firestore.rules local & 29ccbe55-9e94-4047-b3d2-58b63d7bac21
  // ------------------------------------------------------------------
  console.log("\n🔍 2. COMPARAISON DU TEXTE DES RULESETS...");
  const localRulesPath = path.join(process.cwd(), 'firestore.rules');
  const localRulesContent = fs.existsSync(localRulesPath) ? fs.readFileSync(localRulesPath, 'utf8') : '';

  // Comparaison Actif vs Local
  console.log("\n  a) Comparaison Ruleset Actif vs firestore.rules local :");
  if (activeRulesetContent === localRulesContent) {
    console.log("    ✅ Le ruleset actif est 100% IDENTIQUE au fichier local firestore.rules.");
  } else {
    console.log("    ⚠️ Des différences existent entre le ruleset actif et le fichier local :");
    const diffs = compareLineByLine(activeRulesetContent, localRulesContent);
    diffs.slice(0, 10).forEach(d => console.log(`      ${d}`));
    if (diffs.length > 10) console.log(`      ... (${diffs.length - 10} autres lignes de différences)`);
  }

  // Comparaison Ruleset 29ccbe55-9e94-4047-b3d2-58b63d7bac21 vs Local
  const targetRuleset29Name = `projects/${projectId}/rulesets/29ccbe55-9e94-4047-b3d2-58b63d7bac21`;
  console.log(`\n  b) Interrogation du ruleset 29ccbe55-9e94-4047-b3d2-58b63d7bac21...`);
  const r29Res = await fetch(`https://firebaserules.googleapis.com/v1/${targetRuleset29Name}`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });

  let r29Content = '';
  if (r29Res.ok) {
    const r29Data = await r29Res.json();
    r29Content = r29Data.source?.files?.[0]?.content || '';
    console.log(`    - Ruleset 29ccbe55 trouvé (Créé le: ${r29Data.createTime})`);
    if (r29Content === localRulesContent) {
      console.log("    ✅ Le ruleset 29ccbe55-9e94-4047-b3d2-58b63d7bac21 est 100% IDENTIQUE à firestore.rules local.");
    } else {
      console.log("    ❌ Le ruleset 29ccbe55-9e94-4047-b3d2-58b63d7bac21 est DIFFÉRENT du fichier local :");
      const diffs29 = compareLineByLine(r29Content, localRulesContent);
      diffs29.slice(0, 10).forEach(d => console.log(`      ${d}`));
      if (diffs29.length > 10) console.log(`      ... (${diffs29.length - 10} autres lignes de différences)`);
    }
  } else {
    console.log(`    ⚠️ Ruleset 29ccbe55 introuvable ou inaccessible (${r29Res.status})`);
  }

  // ------------------------------------------------------------------
  // POINT 3 : Lecture Firestore Admin SDK - Collection systemModules
  // ------------------------------------------------------------------
  console.log("\n🔍 3. LECTURE DES SYSTEM MODULES DANS FIRESTORE (ADMIN SDK)...");
  const adminApp = getApps().length === 0
    ? initializeApp({ credential: cert(credentials) })
    : getApps()[0];
  const db = getFirestore(adminApp);

  const modulesSnap = await db.collection('systemModules').get();
  console.log(`  - Total documents dans /systemModules : ${modulesSnap.size}`);

  const thresholdDate = new Date('2026-10-19T12:00:00.000Z').getTime();
  const modifiedSinceThreshold: any[] = [];
  const allModulesMap: Record<string, any> = {};

  modulesSnap.docs.forEach(docSnap => {
    const data = docSnap.data();
    const id = docSnap.id;
    allModulesMap[id] = data;

    const updatedAtStr = data.updatedAt || '';
    const updatedTime = updatedAtStr ? new Date(updatedAtStr).getTime() : 0;

    if (updatedTime >= thresholdDate) {
      modifiedSinceThreshold.push({
        id,
        name: data.name,
        status: data.status,
        isCitizenVisible: data.isCitizenVisible,
        updatedAt: data.updatedAt,
        updatedBy: data.updatedBy
      });
    }
  });

  console.log(`\n  a) Modules modifiés depuis le 19/10/2026 à 12:00 UTC (${modifiedSinceThreshold.length}) :`);
  if (modifiedSinceThreshold.length === 0) {
    console.log("     Aucun module modifié dans Firestore depuis cette date.");
  } else {
    modifiedSinceThreshold.forEach(m => {
      console.log(`     - [${m.id}] ${m.name || ''} | status=${m.status} | isCitizenVisible=${m.isCitizenVisible} | updatedAt=${m.updatedAt} | updatedBy=${m.updatedBy}`);
    });
  }

  const keyModuleIds = [
    'services', 'sentinel', 'wallet', 'avatar_shop', 
    'cosmetic_token_satchel', 'report', 'publications', 'sos'
  ];

  console.log("\n  b) État actuel des modules clés demandés dans Firestore :");
  keyModuleIds.forEach(mId => {
    const data = allModulesMap[mId];
    if (!data) {
      console.log(`     - [${mId}] ⚠️ NON EXISTANT DANS FIRESTORE (Par défaut: ACTIVE / Visible)`);
    } else {
      const status = data.status ?? 'ACTIVE';
      const isCitizenVisible = data.isCitizenVisible ?? true;
      const isActiveAndVisible = status === 'ACTIVE' && isCitizenVisible !== false;
      console.log(`     - [${mId}] status=${status} | isCitizenVisible=${isCitizenVisible} => ${isActiveAndVisible ? '✅ ACTIF ET VISIBLE' : '❌ INACTIF OU MASQUÉ'}`);
    }
  });

  // ------------------------------------------------------------------
  // POINT 4 : Analyse des 6 sous-modules gardés par les règles
  // ------------------------------------------------------------------
  console.log("\n🔍 4. ANALYSE DU BLOCAGE CITOYEN POUR LES 6 SOUS-MODULES ET LEURS PARENTS...");
  const guardedSubModules = [
    { id: 'report_desc', parentId: 'report', label: 'Signalement description' },
    { id: 'publications_feed', parentId: 'publications', label: 'Flux de publications' },
    { id: 'publications_comments', parentId: 'publications', label: 'Commentaires publications' },
    { id: 'sos_trigger', parentId: 'sos', label: 'Déclenchement SOS' },
    { id: 'services_quote', parentId: 'services', label: 'Demande de devis services' },
    { id: 'sentinel_application', parentId: 'sentinel', label: 'Candidature sentinelle' }
  ];

  guardedSubModules.forEach(item => {
    const subData = allModulesMap[item.id];
    const parentData = allModulesMap[item.parentId];

    const subStatus = subData?.status ?? 'ACTIVE';
    const subVisible = subData?.isCitizenVisible ?? true;
    const parentStatus = parentData?.status ?? 'ACTIVE';
    const parentVisible = parentData?.isCitizenVisible ?? true;

    const isSubOk = (!subData) || (subStatus === 'ACTIVE' && subVisible !== false);
    const isParentOk = (!parentData) || (parentStatus === 'ACTIVE' && parentVisible !== false);
    const isAllowed = isSubOk && isParentOk;

    console.log(`\n  - Sous-module [${item.id}] (${item.label}) :`);
    console.log(`    Parent [${item.parentId}] : ${parentData ? `status=${parentStatus}, visible=${parentVisible}` : 'Non présent dans Firestore (Default = ACTIVE)'}`);
    console.log(`    Enfant [${item.id}] : ${subData ? `status=${subStatus}, visible=${subVisible}` : 'Non présent dans Firestore (Default = ACTIVE)'}`);
    console.log(`    => RÉSULTAT RÈGLE FIRESTORE : ${isAllowed ? '✅ AUTORISÉ (Aucun blocage citoyen)' : '❌ BLOQUÉ pour les citoyens'}`);
  });

  console.log("\n==================================================================");
  console.log("   FIN DE L'AUDIT SOUVERAIN (AUCUNE PUBLICATION/MODIFICATION)    ");
  console.log("==================================================================\n");
}

runAudit().catch(err => {
  console.error("❌ Erreur lors de l'audit:", err);
  process.exit(1);
});
