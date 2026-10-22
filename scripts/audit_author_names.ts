import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import dotenv from 'dotenv';

dotenv.config();

function getAdmin() {
  if (getApps().length === 0) {
    const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!rawSa) throw new Error('Missing FIREBASE_SERVICE_ACCOUNT');
    let sa = JSON.parse(rawSa);
    if (sa.private_key) sa.private_key = sa.private_key.replace(/\\n/g, '\n');
    initializeApp({ credential: cert(sa) });
  }
  return { db: getFirestore(), auth: getAuth() };
}

function isRealNameFormat(name?: string): boolean {
  if (!name || typeof name !== 'string') return false;
  const trimmed = name.trim();
  if (!trimmed) return false;
  
  // Ignore standard generic / pseudo patterns
  if (/^Veilleur-\d{3}-\d{3}$/i.test(trimmed)) return false;
  if (/^Sentinelle-\d{3}-\d{3}$/i.test(trimmed)) return false;
  if (trimmed === 'Citoyen AfriSOS' || trimmed === 'Citoyen Sentinelle' || trimmed === 'AfriSOS officiel') return false;
  
  return true;
}

function maskNameToInitials(name?: string): string {
  if (!name) return 'A. N.';
  const parts = name.trim().split(/\s+/);
  return parts.map(p => p[0] ? p[0].toUpperCase() + '.' : '').join(' ');
}

async function runAudit() {
  const { db } = getAdmin();

  const stats = {
    publications: {
      total: 0,
      differentNameAndPseudoCount: 0,
      realNameCount: 0,
      maskedExamples: [] as string[]
    },
    comments: {
      total: 0,
      differentNameAndPseudoCount: 0,
      realNameCount: 0,
      maskedExamples: [] as string[]
    },
    incidents: {
      total: 0,
      differentNameAndPseudoCount: 0,
      realNameCount: 0,
      maskedExamples: [] as string[]
    }
  };

  // 1. Audit Incidents
  const incidentsSnap = await db.collection('incidents').get();
  stats.incidents.total = incidentsSnap.size;

  for (const doc of incidentsSnap.docs) {
    const data = doc.data();
    const authorName = data.authorName || '';
    const authorPseudo = data.authorPseudo || data.publicPseudo || '';

    const isDiff = Boolean(authorName && authorPseudo && authorName.trim() !== authorPseudo.trim());
    const isReal = isRealNameFormat(authorName);

    if (isDiff) stats.incidents.differentNameAndPseudoCount++;
    if (isReal) {
      stats.incidents.realNameCount++;
      if (stats.incidents.maskedExamples.length < 3) {
        stats.incidents.maskedExamples.push(maskNameToInitials(authorName));
      }
    }
  }

  // 2. Audit Publications & Comments
  const pubSnap = await db.collection('publications').get();
  stats.publications.total = pubSnap.size;

  for (const doc of pubSnap.docs) {
    const data = doc.data();
    const authorName = data.authorName || '';
    const authorPseudo = data.authorPseudo || data.publicPseudo || '';

    const isDiff = Boolean(authorName && authorPseudo && authorName.trim() !== authorPseudo.trim());
    const isReal = isRealNameFormat(authorName);

    if (isDiff) stats.publications.differentNameAndPseudoCount++;
    if (isReal) {
      stats.publications.realNameCount++;
      if (stats.publications.maskedExamples.length < 3) {
        stats.publications.maskedExamples.push(maskNameToInitials(authorName));
      }
    }

    // Array comments
    if (Array.isArray(data.comments)) {
      for (const c of data.comments) {
        stats.comments.total++;
        const cName = c.authorName || '';
        const cPseudo = c.authorPseudo || c.publicPseudo || '';
        const cDiff = Boolean(cName && cPseudo && cName.trim() !== cPseudo.trim());
        const cReal = isRealNameFormat(cName);

        if (cDiff) stats.comments.differentNameAndPseudoCount++;
        if (cReal) {
          stats.comments.realNameCount++;
          if (stats.comments.maskedExamples.length < 3) {
            stats.comments.maskedExamples.push(maskNameToInitials(cName));
          }
        }
      }
    }

    // Subcollection comments
    try {
      const subComments = await doc.ref.collection('comments').get();
      for (const cDoc of subComments.docs) {
        stats.comments.total++;
        const cData = cDoc.data();
        const cName = cData.authorName || '';
        const cPseudo = cData.authorPseudo || cData.publicPseudo || '';
        const cDiff = Boolean(cName && cPseudo && cName.trim() !== cPseudo.trim());
        const cReal = isRealNameFormat(cName);

        if (cDiff) stats.comments.differentNameAndPseudoCount++;
        if (cReal) {
          stats.comments.realNameCount++;
          if (stats.comments.maskedExamples.length < 3) {
            stats.comments.maskedExamples.push(maskNameToInitials(cName));
          }
        }
      }
    } catch {}
  }

  console.log(JSON.stringify(stats, null, 2));
}

runAudit().catch(err => {
  console.error('Audit author names error:', err);
  process.exit(1);
});
