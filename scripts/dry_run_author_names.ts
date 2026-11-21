import { hashEmailForCompare } from '../src/config/founderEmailHash';
const KNOWN_FOUNDER_HASHES = ['1o0jdsvy1k', '1eifts9x7qo'];
const isFounderEmail = (e?: string) => KNOWN_FOUNDER_HASHES.includes(hashEmailForCompare(e));
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'fs';
import dotenv from 'dotenv';

dotenv.config();

function getAdminDb() {
  if (getApps().length === 0) {
    const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (rawSa) {
      let sa = JSON.parse(rawSa);
      if (sa.private_key) sa.private_key = sa.private_key.replace(/\\n/g, '\n');
      initializeApp({ credential: cert(sa) });
    } else {
      initializeApp();
    }
  }
  return getFirestore();
}

// Identifiants connus du Fondateur Suprême
const FOUNDER_UIDS = new Set([
  'kdeTDfUnE9PlbxzXAA4o5d4gcVw2'
]);

function maskNameToInitials(name: string | null | undefined): string {
  if (!name) return 'N/A';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].substring(0, 1).toUpperCase() + '.';
  }
  return parts.map(p => p.substring(0, 1).toUpperCase() + '.').join(' ');
}

function isFounder(uid?: string, email?: string): boolean {
  if (uid && FOUNDER_UIDS.has(uid)) return true;
  if (email && isFounderEmail(email)) return true;
  return false;
}

interface ItemAudit {
  collection: string;
  id: string;
  authorId: string;
  maskedOldAuthorName: string;
  newAuthorName: string;
  authorPseudo: string;
  isFounder: boolean;
}

async function runDryRun() {
  console.log('====================================================');
  console.log('   AUDIT DRY-RUN : HOMOGÉNÉISATION AUTHORNAME       ');
  console.log('====================================================\n');

  const db = getAdminDb();
  const auditResults: ItemAudit[] = [];

  // 1. Audit Incidents
  console.log('🔍 Inspection de la collection "incidents"...');
  try {
    const incidentsSnap = await db.collection('incidents').get();
    incidentsSnap.forEach(docSnap => {
      const data = docSnap.data();
      const authorId = data.authorId || '';
      const authorName = data.authorName || '';
      const authorPseudo = data.authorPseudo || data.publicPseudo || `Veilleur-${authorId.slice(0, 3)}-${authorId.slice(-3)}`;
      const founder = isFounder(authorId, data.authorEmail);

      const expectedName = founder ? 'AfriSOS officiel' : authorPseudo;

      if (authorName !== expectedName) {
        auditResults.push({
          collection: 'incidents',
          id: docSnap.id,
          authorId,
          maskedOldAuthorName: maskNameToInitials(authorName),
          newAuthorName: expectedName,
          authorPseudo,
          isFounder: founder
        });
      }
    });
  } catch (err: any) {
    console.warn('Note sur la collection incidents:', err?.message || err);
  }

  // 2. Audit Publications
  console.log('🔍 Inspection de la collection "publications"...');
  try {
    const pubSnap = await db.collection('publications').get();
    for (const docSnap of pubSnap.docs) {
      const data = docSnap.data();
      const authorId = data.authorId || '';
      const authorName = data.authorName || '';
      const authorPseudo = data.authorPseudo || data.publicPseudo || `Veilleur-${authorId.slice(0, 3)}-${authorId.slice(-3)}`;
      const founder = isFounder(authorId, data.authorEmail);

      const expectedName = founder ? 'AfriSOS officiel' : authorPseudo;

      if (authorName !== expectedName) {
        auditResults.push({
          collection: 'publications',
          id: docSnap.id,
          authorId,
          maskedOldAuthorName: maskNameToInitials(authorName),
          newAuthorName: expectedName,
          authorPseudo,
          isFounder: founder
        });
      }

      // 3. Audit Subcollection Comments
      try {
        const commentsSnap = await docSnap.ref.collection('comments').get();
        commentsSnap.forEach(commSnap => {
          const commData = commSnap.data();
          const commAuthorId = commData.authorId || '';
          const commAuthorName = commData.authorName || '';
          const commAuthorPseudo = commData.authorPseudo || commData.publicPseudo || `Veilleur-${commAuthorId.slice(0, 3)}-${commAuthorId.slice(-3)}`;
          const commFounder = isFounder(commAuthorId, commData.authorEmail);

          const commExpectedName = commFounder ? 'AfriSOS officiel' : commAuthorPseudo;

          if (commAuthorName !== commExpectedName) {
            auditResults.push({
              collection: `publications/${docSnap.id}/comments`,
              id: commSnap.id,
              authorId: commAuthorId,
              maskedOldAuthorName: maskNameToInitials(commAuthorName),
              newAuthorName: commExpectedName,
              authorPseudo: commAuthorPseudo,
              isFounder: commFounder
            });
          }
        });
      } catch (err) {
        // ignore subcollection err
      }
    }
  } catch (err: any) {
    console.warn('Note sur la collection publications:', err?.message || err);
  }

  // Fichier de sauvegarde HORS du dépôt (dans /tmp)
  const outputPath = '/tmp/audit_author_names_dryrun.json';
  fs.writeFileSync(outputPath, JSON.stringify(auditResults, null, 2), 'utf8');

  console.log(`\n✅ Audit terminé (0 modification effectuée, MODE SIMULATION PUR).`);
  console.log(`📊 Nombre de documents identifiés : ${auditResults.length}`);
  console.log(`💾 Rapport détaillé sauvegardé dans : ${outputPath}\n`);

  // Affichage synthétique des cas identifiés (données masquées)
  if (auditResults.length > 0) {
    console.log('--- Liste des cas (données masquées) ---');
    auditResults.forEach((item, index) => {
      console.log(`${index + 1}. [${item.collection}] ID: ${item.id} | Ancien Nom: "${item.maskedOldAuthorName}" -> Nouveau Nom: "${item.newAuthorName}" (${item.isFounder ? 'FONDATEUR' : 'CITOYEN'})`);
    });
  } else {
    console.log('Aucun ancien document citoyen avec un nom réel découpé ne requiert de modification.');
  }
}

runDryRun().catch(err => {
  console.error('Erreur audit dry-run:', err);
  process.exit(1);
});
