import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import * as fs from 'fs';
import * as path from 'path';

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

function hasPersonalAvatar(val: any): boolean {
  if (!val || typeof val !== 'string') return false;
  const lower = val.toLowerCase();
  return lower.includes('googleusercontent.com') || lower.includes('ggpht.com') || lower.startsWith('data:image');
}

interface AuthorDocMatch {
  collection: string;
  docId: string;
  authorId: string;
  field: string;
  currentAvatar: string;
  titleOrContentSnippet?: string;
  data: any;
}

async function runAudit() {
  const { db, auth } = getAdmin();

  const matches: AuthorDocMatch[] = [];
  const authorMap: Record<string, {
    uid: string;
    email: string;
    role: string;
    displayName: string;
    docsCount: { incidents: number; publications: number; comments: number; total: number };
    items: Array<{ type: string; docId: string; field: string }>;
  }> = {};

  async function resolveAuthor(uid: string) {
    if (!uid) uid = 'UNKNOWN';
    if (!authorMap[uid]) {
      let email = 'Inconnu (pas d\'email)';
      let role = 'UNKNOWN';
      let displayName = 'Sans nom';

      try {
        const uDoc = await db.collection('users').doc(uid).get();
        if (uDoc.exists) {
          const ud = uDoc.data() || {};
          email = ud.email || email;
          role = ud.role || ud.userRole || role;
          displayName = ud.displayName || ud.name || ud.pseudo || displayName;
        }
      } catch {}

      if (email.startsWith('Inconnu') && uid !== 'UNKNOWN') {
        try {
          const authUser = await auth.getUser(uid);
          email = authUser.email || email;
          displayName = authUser.displayName || displayName;
        } catch {}
      }

      authorMap[uid] = {
        uid,
        email,
        role,
        displayName,
        docsCount: { incidents: 0, publications: 0, comments: 0, total: 0 },
        items: []
      };
    }
    return authorMap[uid];
  }

  // 1. Incidents
  const incidentsSnap = await db.collection('incidents').get();
  for (const doc of incidentsSnap.docs) {
    const data = doc.data();
    if (hasPersonalAvatar(data.authorAvatar)) {
      const authorId = data.userId || data.authorId || 'UNKNOWN';
      matches.push({
        collection: 'incidents',
        docId: doc.id,
        authorId,
        field: 'authorAvatar',
        currentAvatar: data.authorAvatar,
        titleOrContentSnippet: data.title || data.type || '',
        data
      });
      const a = await resolveAuthor(authorId);
      a.docsCount.incidents++;
      a.docsCount.total++;
      a.items.push({ type: 'incident', docId: doc.id, field: 'authorAvatar' });
    }
  }

  // 2. Publications & Comments
  const pubSnap = await db.collection('publications').get();
  for (const doc of pubSnap.docs) {
    const data = doc.data();
    let docHasMatch = false;

    // authorAvatar de la publication
    if (hasPersonalAvatar(data.authorAvatar)) {
      const authorId = data.authorId || data.userId || 'UNKNOWN';
      matches.push({
        collection: 'publications',
        docId: doc.id,
        authorId,
        field: 'authorAvatar',
        currentAvatar: data.authorAvatar,
        titleOrContentSnippet: data.content ? data.content.substring(0, 50) : '',
        data
      });
      const a = await resolveAuthor(authorId);
      a.docsCount.publications++;
      a.docsCount.total++;
      a.items.push({ type: 'publication', docId: doc.id, field: 'authorAvatar' });
      docHasMatch = true;
    }

    // Tableau comments dans le document publication
    if (Array.isArray(data.comments)) {
      data.comments.forEach((c: any, idx: number) => {
        if (hasPersonalAvatar(c.authorAvatar)) {
          const commentAuthorId = c.authorId || c.userId || 'UNKNOWN';
          matches.push({
            collection: 'publications',
            docId: `${doc.id}#comments[${idx}]`,
            authorId: commentAuthorId,
            field: `comments[${idx}].authorAvatar`,
            currentAvatar: c.authorAvatar,
            titleOrContentSnippet: c.content ? c.content.substring(0, 40) : '',
            data: c
          });
          docHasMatch = true;
          // Asynchrone dans boucle
        }
      });
    }

    // Sous-collection publications/{id}/comments
    try {
      const subComments = await doc.ref.collection('comments').get();
      for (const cDoc of subComments.docs) {
        const cData = cDoc.data();
        if (hasPersonalAvatar(cData.authorAvatar)) {
          const cAuthorId = cData.authorId || cData.userId || 'UNKNOWN';
          matches.push({
            collection: `publications/${doc.id}/comments`,
            docId: cDoc.id,
            authorId: cAuthorId,
            field: 'authorAvatar',
            currentAvatar: cData.authorAvatar,
            titleOrContentSnippet: cData.content ? cData.content.substring(0, 40) : '',
            data: cData
          });
          const a = await resolveAuthor(cAuthorId);
          a.docsCount.comments++;
          a.docsCount.total++;
          a.items.push({ type: 'comment_subcol', docId: `${doc.id}/comments/${cDoc.id}`, field: 'authorAvatar' });
        }
      }
    } catch {}
  }

  // Traiter les commentaires imbriqués dans les tableaux
  for (const m of matches) {
    if (m.field.startsWith('comments[')) {
      const a = await resolveAuthor(m.authorId);
      a.docsCount.comments++;
      a.docsCount.total++;
      a.items.push({ type: 'comment_array', docId: m.docId, field: m.field });
    }
  }

  // 2. Exportation JSON local de sauvegarde avant toute écriture
  const backupDir = path.resolve(process.cwd(), 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFilePath = path.join(backupDir, `anonymity_pre_clean_backup_${timestampStr}.json`);
  
  fs.writeFileSync(backupFilePath, JSON.stringify({
    metadata: {
      generatedAt: new Date().toISOString(),
      purpose: "Sauvegarde avant nettoyage des avatars publics personnels (publications, incidents, comments)",
      totalDocumentsConcerned: matches.length,
      note: "Sauvegarde brute des documents originaux Firestore"
    },
    authors: Object.values(authorMap),
    documents: matches
  }, null, 2), 'utf-8');

  console.log(JSON.stringify({
    backupFilePath,
    totalConcerned: matches.length,
    authors: Object.values(authorMap)
  }, null, 2));
}

runAudit().catch(err => {
  console.error('Erreur audit:', err);
  process.exit(1);
});
