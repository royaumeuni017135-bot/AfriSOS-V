import React, { useState } from 'react';
import { auth } from '../../config/firebase';

const DOCS: { id: string; title: string; help: string; template: any }[] = [
  {
    id: 'pharmaciesGarde',
    title: '💊 Pharmacies de garde',
    help: 'Une liste par commune (nom en minuscules). À mettre à jour chaque semaine.',
    template: { cocody: [{ nom: 'Pharmacie À REMPLIR', adresse: 'À REMPLIR', telephone: 'À REMPLIR' }], yopougon: [] }
  },
  {
    id: 'adminProcedures',
    title: '📄 Démarches administratives',
    help: 'Une entrée par démarche (cni, passeport, extrait de naissance…) avec ses étapes et pièces. Source officielle obligatoire.',
    template: { cni: { title: "Carte nationale d'identité", steps: ['Étape 1 À REMPLIR', 'Étape 2 À REMPLIR'], documents: ['Pièce À REMPLIR'] } }
  },
  {
    id: 'mobileMoneyFees',
    title: '📱 Frais Mobile Money',
    help: 'Par opérateur et par type (transfert, retrait, depot). Copie la grille officielle de chaque opérateur.',
    template: { Orange: { transfert: { brackets: [{ min: 1, max: 5000, fee: 0 }] } }, MTN: {}, Moov: {}, Wave: {} }
  },
  {
    id: 'transportFares',
    title: '🚕 Prix des transports',
    help: 'Liste de trajets avec fourchette de prix par type (taxi, wôrô-wôrô, gbaka).',
    template: { routes: [{ from: 'Cocody', to: 'Plateau', fares: { taxi: { min: 0, max: 0, note: 'À REMPLIR' } } }] }
  },
  {
    id: 'ceremonyBudgets',
    title: '🎉 Budgets cérémonie',
    help: 'Fourchettes par type (mariage, dot, bapteme, funerailles, anniversaire). Raphaël a déjà des valeurs indicatives si ce document est vide.',
    template: { mariage: { min: 0, max: 0, note: 'À REMPLIR' } }
  },
  {
    id: 'griotStories',
    title: '📜 Griot de quartier',
    help: 'Une histoire vérifiée par quartier (nom en minuscules).',
    template: { cocody: { title: 'Histoire de Cocody', story: 'Texte À REMPLIR' } }
  }
];

async function authedFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = await auth.currentUser?.getIdToken();
  return fetch(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
}

export const ReferenceDataManager: React.FC = () => {
  const [docId, setDocId] = useState(DOCS[0].id);
  const [text, setText] = useState('');
  const [source, setSource] = useState('');
  const [status, setStatus] = useState<{ type: 'ok' | 'err' | 'info'; msg: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const current = DOCS.find((d) => d.id === docId)!;

  const load = async (id: string) => {
    setBusy(true);
    setStatus(null);
    try {
      const res = await authedFetch(`/api/founder/reference-data/${id}`);
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Lecture impossible.');
      if (json.exists) {
        setText(JSON.stringify(json.data, null, 2));
        setSource(json.source || '');
        setStatus({ type: 'info', msg: json.updatedAt ? `Dernière mise à jour : ${new Date(json.updatedAt).toLocaleString('fr-FR')}` : 'Données chargées.' });
      } else {
        setText('');
        setSource('');
        setStatus({ type: 'info', msg: 'Aucune donnée enregistrée. Clique sur « Insérer le modèle » pour voir le format.' });
      }
    } catch (e: any) {
      setStatus({ type: 'err', msg: e?.message || 'Erreur.' });
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    let parsed: any;
    try {
      parsed = JSON.parse(text);
    } catch {
      setStatus({ type: 'err', msg: 'Le texte n’est pas au bon format (JSON invalide). Vérifie les virgules et les guillemets.' });
      return;
    }
    if (/À REMPLIR/.test(text)) {
      setStatus({ type: 'err', msg: 'Il reste des « À REMPLIR » dans le texte. Remplace-les par les vraies informations avant d’enregistrer.' });
      return;
    }
    setBusy(true);
    try {
      const res = await authedFetch(`/api/founder/reference-data/${docId}`, {
        method: 'PUT',
        body: JSON.stringify({ data: parsed, source: source.trim() })
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Enregistrement impossible.');
      setStatus({ type: 'ok', msg: 'Enregistré. Raphaël utilise ces données tout de suite (compétence activée requise).' });
    } catch (e: any) {
      setStatus({ type: 'err', msg: e?.message || 'Erreur.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="rounded-2xl border border-[#D4AF37]/40 bg-white dark:bg-[#0A0D14] p-4">
      <summary className="cursor-pointer text-sm font-black font-serif text-[#8A6A12] dark:text-[#D4AF37]">
        📚 Données de référence de Raphaël (pharmacies, démarches, tarifs…)
      </summary>
      <div className="mt-4 space-y-3 text-xs">
        <p className="text-gray-600 dark:text-gray-400">
          Ces informations servent aux compétences de Raphaël. Raphaël ne répond qu’avec ce que tu enregistres ici : n’y mets que des informations vérifiées et indique la source.
        </p>
        <select
          value={docId}
          onChange={(e) => {
            setDocId(e.target.value);
            setText('');
            setStatus(null);
          }}
          className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2.5"
        >
          {DOCS.map((d) => (
            <option key={d.id} value={d.id}>{d.title}</option>
          ))}
        </select>
        <p className="text-[11px] text-gray-500 dark:text-gray-400">{current.help}</p>
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => load(docId)} className="px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-700 font-bold cursor-pointer">
            Charger l’existant
          </button>
          <button type="button" disabled={busy} onClick={() => setText(JSON.stringify(current.template, null, 2))} className="px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-700 font-bold cursor-pointer">
            Insérer le modèle
          </button>
        </div>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={12}
          spellCheck={false}
          className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-transparent p-3 font-mono text-[11px]"
          placeholder="Colle ici les données au format du modèle…"
        />
        <input
          value={source}
          onChange={(e) => setSource(e.target.value)}
          placeholder="Source (ex : site officiel, date de consultation)"
          className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-transparent px-3 py-2.5"
        />
        <button type="button" disabled={busy || !text.trim()} onClick={save} className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold cursor-pointer disabled:opacity-50 min-h-[44px]">
          {busy ? 'Patiente…' : 'Enregistrer'}
        </button>
        {status && (
          <p className={status.type === 'ok' ? 'text-emerald-600' : status.type === 'err' ? 'text-rose-600' : 'text-gray-500'}>{status.msg}</p>
        )}
      </div>
    </details>
  );
};
