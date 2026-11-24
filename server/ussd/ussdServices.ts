import type { UssdServices } from './menuEngine';
import { analyzeScamInput, levelFromScore } from '../../src/shared/scamEngine';

const URGENCES = "Police 170, Pompiers 180, SAMU 185";
const FREE_PER_DAY = 10;
const sosLast = new Map<string, number>();

export interface UssdServiceDeps {
  db: any;
  /** Handler de /api/sos/notify-contacts (req/res Express). */
  notifyContacts: (req: any, res: any) => Promise<void>;
  /** Client Gemini (ou null). */
  getAi: () => any | null;
  lookupScam: (items: Array<{ type: string; value: string }>) => Promise<{ validated: number; pending: number }>;
}

const utcDay = () => new Date().toISOString().slice(0, 10);

export function buildUssdServices(deps: UssdServiceDeps): UssdServices {
  const { db } = deps;

  return {
    async triggerSos(uid) {
      if (!db) return { ok: false, text: `SOS indisponible. Appelez: ${URGENCES}` };
      const last = sosLast.get(uid) || 0;
      if (Date.now() - last < 60_000) {
        return { ok: true, text: "SOS deja envoye il y a un instant. Restez en lieu sur." };
      }
      sosLast.set(uid, Date.now());
      const userSnap = await db.collection('users').doc(uid).get();
      const u: any = userSnap.exists ? userSnap.data() : {};
      const nowIso = new Date().toISOString();
      const id = `sos_${Date.now()}_ussd${Math.random().toString(36).slice(2, 6)}`;
      await db.collection('sosAlerts').doc(id).set({
        id,
        userId: uid,
        userName: u.publicPseudo || u.displayName || 'Citoyen',
        userLevel: String(u.level ?? ''),
        city: u.city || '',
        locationAvailable: false,
        timestamp: nowIso,
        emergencyType: 'USSD',
        status: 'RECEIVED',
        customNote: 'SOS envoye par USSD (position inconnue)',
        emergencyContactsNotified: [],
        syncedToCloud: true,
        source: 'USSD',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      let status = 0;
      const fakeRes: any = {
        status(c: number) { status = c; return fakeRes; },
        json() { return fakeRes; },
        send() { return fakeRes; },
      };
      try {
        await deps.notifyContacts({ body: { sosId: id }, headers: {}, _testAuthUser: { uid } }, fakeRes);
      } catch (e) {
        console.warn('[USSD SOS] notify error', e);
      }
      if (status === 0 || (status >= 200 && status < 300)) {
        return { ok: true, text: `SOS envoye. Vos contacts verifies sont prevenus. Danger: ${URGENCES}` };
      }
      return { ok: true, text: `SOS enregistre, contacts non joints. Appelez: ${URGENCES}` };
    },

    async checkScamNumber(digits) {
      const analysis = analyzeScamInput(digits);
      const community = await deps.lookupScam([{ type: 'NUMERO', value: digits }]);
      let score = analysis.score;
      if (community.validated > 0) score = Math.max(score, 85);
      else if (community.pending >= 3) score = Math.max(score, 45);
      else if (community.pending > 0) score = Math.min(100, score + 15);
      const level = levelFromScore(score);
      if (level === 'DANGER') return { ok: true, text: "DANGER: numero signale comme arnaque. Ne payez rien, ne donnez aucun code." };
      if (level === 'SUSPECT') return { ok: true, text: "Numero SUSPECT. Soyez prudent, ne donnez ni code ni argent." };
      return { ok: true, text: "Peu de signaux, mais restez prudent: ne donnez jamais code ni argent." };
    },

    async askRaphael(uid, question) {
      if (!db) return { ok: false, text: "Raphael indisponible." };
      const ai = deps.getAi();
      if (!ai) return { ok: false, text: "Raphael indisponible pour le moment." };

      const usageRef = db.collection('ussdRaphaelUsage').doc(`${uid}_${utcDay()}`);
      const walletMain = db.collection('users').doc(uid).collection('tokenWallet').doc('main');
      const walletCur = db.collection('users').doc(uid).collection('tokenWallet').doc('current');
      const usedSnap = await usageRef.get();
      const used = usedSnap.exists ? Number(usedSnap.data()?.count ?? 0) : 0;
      const needsToken = used >= FREE_PER_DAY;
      if (needsToken) {
        const [m, c] = await Promise.all([walletMain.get(), walletCur.get()]);
        const bal = m.exists ? Number(m.data()?.balance ?? 0) : c.exists ? Number(c.data()?.balance ?? 0) : 0;
        if (bal < 1) return { ok: false, text: "10 questions gratuites utilisees. Rechargez: 5 Mon compte, 2." };
      }

      let answer = '';
      try {
        const resp = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: question,
          config: {
            systemInstruction:
              "Tu es Raphael, assistant de securite AfriSOS en Afrique francophone. Reponds en francais simple, en 100 caracteres maximum, sans accents ni emoji, sans markdown. Pour un danger immediat, rappelle: police 170, pompiers 180, SAMU 185.",
          },
        });
        answer = String(resp?.text || '').replace(/\s+/g, ' ').trim();
      } catch (e) {
        console.warn('[USSD Raphael] erreur IA', e);
        return { ok: false, text: "Raphael n'a pas pu repondre. Vous n'etes pas debite." };
      }
      if (!answer) return { ok: false, text: "Pas de reponse. Vous n'etes pas debite." };
      if (answer.length > 110) answer = answer.slice(0, 107).trimEnd() + '...';

      const nowIso = new Date().toISOString();
      if (needsToken) {
        await db.runTransaction(async (tx: any) => {
          const [m, c] = await Promise.all([tx.get(walletMain), tx.get(walletCur)]);
          const bal = m.exists ? Number(m.data()?.balance ?? 0) : c.exists ? Number(c.data()?.balance ?? 0) : 0;
          if (bal < 1) throw new Error('NO_TOKEN');
          const after = bal - 1;
          const ledger = db.collection('tokenLedger').doc();
          tx.set(walletMain, { balance: after, updatedAt: nowIso }, { merge: true });
          tx.set(walletCur, { balance: after, updatedAt: nowIso }, { merge: true });
          tx.set(ledger, { id: ledger.id, uid, type: 'ussd_raphael_question', amount: -1, balanceAfter: after, createdAt: nowIso });
        }).catch(() => { answer = "10 questions gratuites utilisees. Rechargez: 5 Mon compte, 2."; });
      } else {
        await usageRef.set({ uid, day: utcDay(), count: used + 1, updatedAt: nowIso }, { merge: true });
      }
      return { ok: true, text: answer };
    },
  };
}
