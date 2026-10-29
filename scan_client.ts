import { initializeApp } from 'firebase/app';
import { getFirestore, collection, getDocs, query, limit } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: 'AIzaSyDMxtj-gAHaDFd3lqzgrFKEV9q1K0TufA0',
  authDomain: 'afri-3e790.firebaseapp.com',
  projectId: 'afri-3e790',
  storageBucket: 'afri-3e790.firebasestorage.app',
  messagingSenderId: '693925706167',
  appId: '1:693925706167:web:4eef3da8e38e76a6931032'
};

async function probe() {
  const app = initializeApp(firebaseConfig);
  const db = getFirestore(app);

  const collections = ['publications', 'incidents', 'comments', 'sosAlerts', 'alerts'];
  for (const col of collections) {
    try {
      const snap = await getDocs(query(collection(db, col), limit(100)));
      console.log(`[OK] ${col}: ${snap.size} docs retrieved.`);
      snap.forEach(d => {
        const data = d.data();
        const text = [d.id, data.title || '', data.caption || '', data.description || ''].join(' ');
        if (text.toLowerCase().includes('test')) {
          console.log(`  -> Match: ID: ${d.id} | Title/Caption: "${(data.title || data.caption || '').slice(0, 50)}" | Author: ${data.authorPseudo || data.authorName} (${data.authorId})`);
        }
      });
    } catch (e: any) {
      console.log(`[ERR] ${col}: ${e.message}`);
    }
  }
}

probe().catch(console.error);
