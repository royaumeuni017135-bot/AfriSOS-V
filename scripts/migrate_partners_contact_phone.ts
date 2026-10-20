import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import * as dotenv from 'dotenv';

dotenv.config();

async function runPartnerMigration() {
  console.log("==================================================================");
  console.log("   MIGRATION SOUVERAINE : ISOLATION DU CONTACT PHONE PARTENAIRE   ");
  console.log("==================================================================\n");

  const serviceAccountRaw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!serviceAccountRaw) {
    console.error("❌ Variable FIREBASE_SERVICE_ACCOUNT manquante.");
    process.exit(1);
  }

  const serviceAccount = JSON.parse(serviceAccountRaw);

  const app = getApps().length === 0
    ? initializeApp({ credential: cert(serviceAccount) })
    : getApps()[0];

  const db = getFirestore(app);
  const partnersSnap = await db.collection('partners').get();

  console.log(`🔍 ${partnersSnap.size} document(s) partenaire(s) trouvé(s) dans /partners.`);

  let migratedCount = 0;
  let alreadyCleanCount = 0;

  for (const docSnap of partnersSnap.docs) {
    const data = docSnap.data();
    const partnerId = docSnap.id;
    const phone = data?.contactPhone;

    if (phone && typeof phone === 'string' && phone.trim()) {
      console.log(`➡️  Migration de ${partnerId} (téléphone détecté : ${phone.slice(0, 7)}***)...`);

      // 1. Écriture sécurisée dans la sous-collection /partners/{id}/private/contact
      const privateDocRef = db.collection('partners').doc(partnerId).collection('private').doc('contact');
      await privateDocRef.set({
        partnerId,
        contactPhone: phone.trim(),
        migratedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }, { merge: true });

      // 2. Suppression propre du champ racine sur le document public
      await db.collection('partners').doc(partnerId).update({
        contactPhone: FieldValue.delete(),
        updatedAt: new Date().toISOString()
      });

      console.log(`  ✅ ${partnerId} : contactPhone déplacé vers /private/contact et supprimé de la racine.`);
      migratedCount++;
    } else {
      alreadyCleanCount++;
    }
  }

  console.log("\n==================================================================");
  console.log(`📊 BILAN MIGRATION : ${migratedCount} migré(s), ${alreadyCleanCount} déjà sans téléphone à la racine.`);
  console.log("==================================================================\n");
}

runPartnerMigration().catch((err) => {
  console.error("❌ Erreur critique lors de la migration:", err);
  process.exit(1);
});
