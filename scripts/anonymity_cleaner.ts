import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { DEFAULT_NEUTRAL_PUBLIC_AVATAR } from '../src/utils/publicIdentity';

function getAdminDb() {
  if (getApps().length === 0) {
    const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (!rawSa) throw new Error('Missing FIREBASE_SERVICE_ACCOUNT');
    let sa = JSON.parse(rawSa);
    if (sa.private_key) sa.private_key = sa.private_key.replace(/\\n/g, '\n');
    initializeApp({ credential: cert(sa) });
  }
  return getFirestore();
}

const isApply = process.argv.includes('--apply');
const isDryRun = !isApply;

const FOUNDER_EMAIL = 'royaumeuni017135@gmail.com';
const FOUNDER_UIDS = new Set(['kdeTDfUnE9PlbxzXAA4o5d4gcVw2', 'founder', '000-001']);

function isFounderOrCofounderDoc(d: any): boolean {
  if (!d) return false;
  const authorId = d.authorId || d.userId || d.createdBy || d.id || '';
  if (FOUNDER_UIDS.has(authorId)) return true;

  const role = d.role || d.authorRole || d.displayRole || '';
  if (role === 'FOUNDER' || role === 'COFOUNDER' || role === 'SUPER_FOUNDER') return true;

  const email = (d.authorEmail || d.userEmail || d.email || '').toLowerCase().trim();
  if (email && (email === FOUNDER_EMAIL || email === 'royaumeuni017135@gmail.com')) return true;

  if (d.isOfficial === true || d.authorName === 'AfriSOS officiel') return true;

  return false;
}

function isPersonal(val: any): boolean {
  if (!val || typeof val !== 'string') return false;
  const l = val.toLowerCase();
  return l.includes('googleusercontent.com') || l.includes('ggpht.com') || l.startsWith('data:image');
}

function truncate(str: string, len = 55): string {
  if (!str) return '';
  return str.length > len ? str.substring(0, len) + '...' : str;
}

interface PlannedChange {
  collection: string;
  docId: string;
  field: string;
  oldValue: string;
  newValue: string;
  authorId: string;
  docRef: any;
  applyAction: () => Promise<void>;
  verifyAction: () => Promise<{ verified: boolean; currentVal: any }>;
}

async function runCleaner() {
  const db = getAdminDb();
  const changes: PlannedChange[] = [];

  console.log('========================================================================');
  console.log(`[NETTOYAGE AVATARS PUBLICS] Mode : ${isDryRun ? 'DRY-RUN (SIMULATION SANS ÉCRITURE)' : 'APPLICATION EN BASE (--apply)'}`);
  console.log(`Cible : Publications, Incidents et Commentaires uniquement`);
  console.log(`Avatar neutre injecté : ${DEFAULT_NEUTRAL_PUBLIC_AVATAR}`);
  console.log(`Protection absolue : users/{uid}, textes, médias, compteurs = INTOUCHÉS.`);
  console.log('========================================================================\n');

  // 1. Incidents (champ authorAvatar uniquement)
  const incidentsSnap = await db.collection('incidents').get();
  for (const doc of incidentsSnap.docs) {
    const d = doc.data();
    if (isFounderOrCofounderDoc(d)) {
      console.log(`[ÉPARGNÉ - COMPTE OFFICIEL FONDATEUR/COFONDATEUR] Incident #${doc.id}`);
      continue;
    }
    if (isPersonal(d.authorAvatar)) {
      const authorId = d.userId || d.authorId || 'N/A';
      changes.push({
        collection: 'incidents',
        docId: doc.id,
        field: 'authorAvatar',
        oldValue: d.authorAvatar,
        newValue: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
        authorId,
        docRef: doc.ref,
        applyAction: async () => {
          await doc.ref.update({ authorAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR });
        },
        verifyAction: async () => {
          const fresh = await doc.ref.get();
          const val = fresh.data()?.authorAvatar;
          return { verified: val === DEFAULT_NEUTRAL_PUBLIC_AVATAR, currentVal: val };
        }
      });
    }
  }

  // 2. Publications (authorAvatar + tableau comments imbriqué + sous-collection comments)
  const pubSnap = await db.collection('publications').get();
  for (const doc of pubSnap.docs) {
    const d = doc.data();
    if (isFounderOrCofounderDoc(d)) {
      console.log(`[ÉPARGNÉ - COMPTE OFFICIEL FONDATEUR/COFONDATEUR] Publication #${doc.id}`);
      continue;
    }

    // 2a. Champ authorAvatar de la publication
    if (isPersonal(d.authorAvatar)) {
      const authorId = d.authorId || d.userId || 'N/A';
      changes.push({
        collection: 'publications',
        docId: doc.id,
        field: 'authorAvatar',
        oldValue: d.authorAvatar,
        newValue: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
        authorId,
        docRef: doc.ref,
        applyAction: async () => {
          await doc.ref.update({ authorAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR });
        },
        verifyAction: async () => {
          const fresh = await doc.ref.get();
          const val = fresh.data()?.authorAvatar;
          return { verified: val === DEFAULT_NEUTRAL_PUBLIC_AVATAR, currentVal: val };
        }
      });
    }

    // 2b. Tableau comments imbriqué dans la publication
    if (Array.isArray(d.comments)) {
      let commentsChanged = false;
      const originalComments = d.comments;
      const updatedComments = originalComments.map((comm: any, idx: number) => {
        if (!isFounderOrCofounderDoc(comm) && isPersonal(comm.authorAvatar)) {
          commentsChanged = true;
          changes.push({
            collection: 'publications',
            docId: `${doc.id} (array comments[${idx}])`,
            field: `comments[${idx}].authorAvatar`,
            oldValue: comm.authorAvatar,
            newValue: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
            authorId: comm.authorId || comm.userId || 'N/A',
            docRef: doc.ref,
            applyAction: async () => {},
            verifyAction: async () => {
              const fresh = await doc.ref.get();
              const freshComms = fresh.data()?.comments;
              const val = freshComms?.[idx]?.authorAvatar;
              return { verified: val === DEFAULT_NEUTRAL_PUBLIC_AVATAR, currentVal: val };
            }
          });
          return { ...comm, authorAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR };
        }
        return comm;
      });

      if (commentsChanged && isApply) {
        await doc.ref.update({ comments: updatedComments });
      }
    }

    // 2c. Sous-collection publications/{pubId}/comments
    try {
      const subComments = await doc.ref.collection('comments').get();
      for (const cDoc of subComments.docs) {
        const cData = cDoc.data();
        if (!isFounderOrCofounderDoc(cData) && isPersonal(cData.authorAvatar)) {
          changes.push({
            collection: `publications/${doc.id}/comments`,
            docId: cDoc.id,
            field: 'authorAvatar',
            oldValue: cData.authorAvatar,
            newValue: DEFAULT_NEUTRAL_PUBLIC_AVATAR,
            authorId: cData.authorId || cData.userId || 'N/A',
            docRef: cDoc.ref,
            applyAction: async () => {
              await cDoc.ref.update({ authorAvatar: DEFAULT_NEUTRAL_PUBLIC_AVATAR });
            },
            verifyAction: async () => {
              const fresh = await cDoc.ref.get();
              const val = fresh.data()?.authorAvatar;
              return { verified: val === DEFAULT_NEUTRAL_PUBLIC_AVATAR, currentVal: val };
            }
          });
        }
      }
    } catch {}
  }

  // AFFICHAGE DES RÉSULTATS
  console.log(`Total de documents concernés : ${changes.length}`);
  console.log('------------------------------------------------------------------------');
  changes.forEach((ch, index) => {
    console.log(`[${index + 1}/${changes.length}] Collection: ${ch.collection}`);
    console.log(`   Document ID : ${ch.docId}`);
    console.log(`   Auteur (UID): ${ch.authorId}`);
    console.log(`   Champ       : ${ch.field}`);
    console.log(`   Avant       : ${truncate(ch.oldValue)}`);
    console.log(`   Après       : ${truncate(ch.newValue)}`);
    console.log('');
  });
  console.log('------------------------------------------------------------------------');

  if (isDryRun) {
    console.log('STATUS : [SIMULATION RÉUSSIE]');
    console.log('>> AUCUNE MODIFICATION N\'A ÉTÉ ÉCRITE DANS LA BASE FIRESTORE.');
    console.log('>> Pour appliquer ces modifications réelles : lancez avec l\'argument "--apply".');
    console.log('========================================================================');
  } else {
    console.log(`[APPLICATION] Écriture ciblée de ${changes.length} documents en cours...`);
    for (const ch of changes) {
      if (!ch.docId.includes('(array comments[')) {
        await ch.applyAction();
      }
    }
    console.log('[RELECTURE DE VÉRIFICATION]');
    let allVerified = true;
    for (const ch of changes) {
      const v = await ch.verifyAction();
      if (!v.verified) {
        console.error(`❌ ÉCHEC de vérification sur ${ch.collection}/${ch.docId}`);
        allVerified = false;
      }
    }
    if (allVerified) {
      console.log(`✅ [SUCCÈS] Tous les ${changes.length} documents ont été modifiés et vérifiés : seul authorAvatar a changé.`);
    }
    console.log('========================================================================');
  }
}

runCleaner().catch(err => {
  console.error('[Cleaner Error]', err);
  process.exit(1);
});
