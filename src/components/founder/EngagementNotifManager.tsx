import React, { useEffect, useMemo, useState } from 'react';
import { ServiceRequestService } from '../../services/ServiceRequestService';
import {
  ENGAGEMENT_CATEGORIES,
  EngagementCategory,
  EngagementMessage,
  EngagementSettings,
  DEFAULT_ENGAGEMENT_SETTINGS,
} from '../../shared/engagementNotifications';

const EMPTY = { id: '', category: 'securite' as EngagementCategory, title: '', body: '', active: true, order: 0 };
type Form = typeof EMPTY;

const EXAMPLE_MESSAGES: Array<{ category: EngagementCategory; title: string; body: string }> = [
  { category: 'securite', title: 'Reste informé de ta zone', body: "Un coup d'œil sur les alertes de ton quartier avant de sortir, ça ne coûte rien." },
  { category: 'securite', title: 'Ton Cercle familial pense à toi', body: 'As-tu partagé ta position avec tes proches aujourd\'hui ?' },
  { category: 'securite', title: 'La prudence, un réflexe', body: 'Un imprévu arrive vite. Garde AfriSOS à portée de main.' },
  { category: 'securite', title: 'Vigilance partagée', body: 'Ce que tu vois aujourd\'hui peut aider un voisin demain.' },
  { category: 'utile', title: 'Pharmacie de garde', body: 'La liste des pharmacies de garde est à jour près de chez toi.' },
  { category: 'utile', title: "Besoin d'un dépannage ?", body: 'Panne, serrurier, remorquage : tout est à portée de main dans Services & Dépannage.' },
  { category: 'utile', title: 'Un imprévu ?', body: 'Les services utiles de ta ville sont à un clic.' },
  { category: 'utile', title: 'Toujours là pour toi', body: "Ouvre l'application, tout ce qu'il te faut est au même endroit." },
  { category: 'communaute', title: 'Dis bonjour à ton Cercle familial', body: 'Montre à tes proches que tu vas bien aujourd\'hui.' },
  { category: 'communaute', title: 'Ensemble, plus forts', body: 'Découvre ce qui se passe près de chez toi aujourd\'hui.' },
  { category: 'communaute', title: 'Ta ville compte sur toi', body: 'Chaque signalement aide un voisin à rester en sécurité.' },
  { category: 'communaute', title: 'Un petit mot suffit', body: 'Prends 10 secondes pour donner de tes nouvelles à ton Cercle familial.' },
];

const inputCls = 'w-full rounded-lg border border-white/15 bg-transparent px-2.5 py-2 text-xs';

/**
 * Fondateur : réglages et contenu des notifications d'incitation (messages réguliers envoyés
 * aux utilisateurs pour les faire revenir sur l'application).
 */
export default function EngagementNotifManager() {
  const [messages, setMessages] = useState<EngagementMessage[]>([]);
  const [settings, setSettings] = useState<EngagementSettings>(DEFAULT_ENGAGEMENT_SETTINGS);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY);
  const [msg, setMsg] = useState<string | null>(null);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [testMsg, setTestMsg] = useState<string | null>(null);
  const [filterCat, setFilterCat] = useState<EngagementCategory | ''>('');
  const [seeding, setSeeding] = useState(false);

  const load = async () => {
    const [m, s] = await Promise.all([
      ServiceRequestService.authedCall('/api/admin/engagement/messages'),
      ServiceRequestService.authedCall('/api/admin/engagement/settings'),
    ]);
    if (m?.success) setMessages(m.messages || []);
    if (s?.success) setSettings(s.settings || DEFAULT_ENGAGEMENT_SETTINGS);
    setSettingsLoaded(true);
  };
  useEffect(() => { void load(); }, []);

  const set = (k: keyof Form, v: any) => setForm(f => ({ ...f, [k]: v }));

  const save = async () => {
    setBusy(true); setMsg(null);
    const d = await ServiceRequestService.authedCall('/api/admin/engagement/messages', { method: 'POST', body: { message: form } });
    setBusy(false);
    if (d?.success) { setMsg(form.id ? 'Message modifié.' : 'Message ajouté.'); setForm({ ...EMPTY, category: form.category }); await load(); }
    else setMsg(d?.error || 'Échec.');
  };

  const toggle = async (m: EngagementMessage) => {
    await ServiceRequestService.authedCall('/api/admin/engagement/messages', { method: 'POST', body: { message: { ...m, active: !m.active } } });
    await load();
  };

  const remove = async (m: EngagementMessage) => {
    if (!window.confirm(`Supprimer « ${m.title} » ?`)) return;
    await ServiceRequestService.authedCall(`/api/admin/engagement/messages/${m.id}`, { method: 'DELETE' });
    await load();
  };

  const saveSettings = async (next: EngagementSettings) => {
    setSettingsMsg(null);
    const d = await ServiceRequestService.authedCall('/api/admin/engagement/settings', { method: 'POST', body: { settings: next } });
    if (d?.success) { setSettings(d.settings); setSettingsMsg('Réglages enregistrés.'); setTimeout(() => setSettingsMsg(null), 2500); }
    else setSettingsMsg(d?.error || 'Échec.');
  };

  const sendTest = async () => {
    if (!form.title || !form.body) { setTestMsg('Écris un titre et un message avant de tester.'); return; }
    setTestMsg(null);
    const d = await ServiceRequestService.authedCall('/api/admin/engagement/send-test', { method: 'POST', body: { title: form.title, body: form.body } });
    setTestMsg(d?.success ? '✅ Envoyé sur ton téléphone (si les notifications y sont autorisées).' : (d?.error || 'Échec.'));
  };

  const seedExamples = async () => {
    setSeeding(true); setMsg(null);
    for (const ex of EXAMPLE_MESSAGES) {
      await ServiceRequestService.authedCall('/api/admin/engagement/messages', { method: 'POST', body: { message: { ...ex, active: true, order: 0 } } });
    }
    setSeeding(false);
    setMsg('Exemples ajoutés. Relis-les, modifie ou supprime ce qui ne te convient pas avant d\'activer l\'envoi.');
    await load();
  };

  const shown = useMemo(() => messages.filter(m => !filterCat || m.category === filterCat), [messages, filterCat]);
  const activeCount = messages.filter(m => m.active).length;
  const catLabel = (id: string) => ENGAGEMENT_CATEGORIES.find(c => c.id === id)?.label || id;
  const catIcon = (id: string) => ENGAGEMENT_CATEGORIES.find(c => c.id === id)?.icon || '📍';

  return (
    <div className="space-y-4 text-[11px] text-white/90">
      <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/5 p-4 space-y-1">
        <p className="font-extrabold text-sm">🔔 Notifications d'incitation</p>
        <p className="opacity-80 leading-snug">
          Des messages courts, envoyés tout au long de la journée à chaque utilisateur qui a autorisé les notifications,
          pour lui donner envie de rouvrir l'application. Rien ne part tant que « Activer l'envoi » est désactivé ci-dessous.
        </p>
      </div>

      {/* ------------------- RÉGLAGES D'ENVOI ------------------- */}
      {settingsLoaded && (
        <div className="rounded-2xl border border-white/10 p-4 space-y-3">
          <p className="font-extrabold text-sm">⚙️ Réglages</p>

          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              data-testid="engagement-enabled"
              checked={settings.enabled}
              onChange={(e) => { const next = { ...settings, enabled: e.target.checked }; setSettings(next); void saveSettings(next); }}
            />
            <span className="font-bold">{settings.enabled ? '✅ Envoi activé' : '⏸️ Envoi désactivé (rien ne part)'}</span>
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">Minimum par jour
              <input
                type="number" min={1} max={15} className={inputCls} value={settings.minPerDay}
                onChange={(e) => setSettings(s => ({ ...s, minPerDay: Number(e.target.value) || s.minPerDay }))}
                onBlur={() => void saveSettings(settings)}
              />
            </label>
            <label className="space-y-1">Maximum par jour
              <input
                type="number" min={1} max={20} className={inputCls} value={settings.maxPerDay}
                onChange={(e) => setSettings(s => ({ ...s, maxPerDay: Number(e.target.value) || s.maxPerDay }))}
                onBlur={() => void saveSettings(settings)}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">Silence à partir de
              <input
                type="time" className={inputCls} value={settings.quietStart}
                onChange={(e) => { const next = { ...settings, quietStart: e.target.value }; setSettings(next); void saveSettings(next); }}
              />
            </label>
            <label className="space-y-1">Silence jusqu'à
              <input
                type="time" className={inputCls} value={settings.quietEnd}
                onChange={(e) => { const next = { ...settings, quietEnd: e.target.value }; setSettings(next); void saveSettings(next); }}
              />
            </label>
          </div>

          <label className="block space-y-1">Écart minimum entre 2 notifications (minutes)
            <input
              type="number" min={10} max={360} className={`${inputCls} w-28`} value={settings.minGapMinutes}
              onChange={(e) => setSettings(s => ({ ...s, minGapMinutes: Number(e.target.value) || s.minGapMinutes }))}
              onBlur={() => void saveSettings(settings)}
            />
          </label>

          {settingsMsg && <p className="text-center text-[#D4AF37]">{settingsMsg}</p>}
          <p className="opacity-60 text-[10.5px]">
            Chaque jour, chaque utilisateur reçoit un nombre tiré au sort entre le minimum et le maximum, à des heures
            différentes et espacées d'au moins l'écart choisi, jamais pendant la plage de silence.
            {activeCount === 0 && ' ⚠️ Aucun message actif pour l\'instant : même activé, rien ne sera envoyé tant qu\'il n\'y a pas au moins un message ci-dessous.'}
          </p>
        </div>
      )}

      {/* ------------------- AJOUTER / MODIFIER UN MESSAGE ------------------- */}
      <div className="rounded-2xl border border-white/10 p-4 space-y-3">
        <p className="font-extrabold text-sm">{form.id ? '✏️ Modifier le message' : '➕ Ajouter un message'}</p>
        <label className="block space-y-1">Catégorie
          <select className={inputCls} value={form.category} onChange={(e) => set('category', e.target.value)}>
            {ENGAGEMENT_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}
          </select>
        </label>
        <label className="block space-y-1">Titre (ce qui s'affiche en gras dans la notification)
          <input className={inputCls} value={form.title} maxLength={80} onChange={(e) => set('title', e.target.value)} placeholder="Ex : Une pharmacie de garde près de toi" />
        </label>
        <label className="block space-y-1">Message
          <textarea className={`${inputCls} min-h-[60px]`} value={form.body} maxLength={180} onChange={(e) => set('body', e.target.value)} placeholder="Ex : Regarde vite dans Services & Dépannage." />
        </label>
        <label className="flex items-center gap-1.5"><input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} />Actif (peut être envoyé)</label>
        <div className="flex gap-2">
          {form.id && <button type="button" onClick={() => setForm({ ...EMPTY, category: form.category })} className="flex-1 py-2.5 rounded-xl border border-white/15 font-bold">Annuler</button>}
          <button type="button" disabled={busy} onClick={save} className="flex-1 py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold disabled:opacity-50">{form.id ? 'Enregistrer' : 'Ajouter'}</button>
        </div>
        <button type="button" onClick={sendTest} className="w-full py-2 rounded-xl border border-[#D4AF37]/40 text-[#D4AF37] font-bold">
          📲 M'envoyer ce message pour tester
        </button>
        {testMsg && <p className="text-center">{testMsg}</p>}
        {msg && <p className="text-center">{msg}</p>}
      </div>

      {/* ------------------- LISTE DES MESSAGES ------------------- */}
      <div className="flex items-center justify-between gap-2">
        <p className="font-extrabold">Messages ({shown.length})</p>
        <select className={`${inputCls} w-auto`} value={filterCat} onChange={(e) => setFilterCat(e.target.value as any)}>
          <option value="">Toutes les catégories</option>
          {ENGAGEMENT_CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.icon} {c.label}</option>)}
        </select>
      </div>
      {messages.length === 0 && (
        <div className="rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/5 p-3 space-y-2 text-center">
          <p>Aucun message encore écrit. Tu peux partir d'une liste d'exemples (modifiables et supprimables ensuite).</p>
          <button type="button" disabled={seeding} onClick={seedExamples} className="w-full py-2.5 rounded-xl bg-[#D4AF37] text-black font-extrabold disabled:opacity-50">
            {seeding ? 'Ajout en cours…' : `Partir de ${EXAMPLE_MESSAGES.length} exemples`}
          </button>
        </div>
      )}
      {shown.length === 0 && messages.length > 0 && <p className="opacity-70 text-center py-6">Aucun message dans cette catégorie.</p>}
      <div className="space-y-2">
        {shown.map((m) => (
          <div key={m.id} className={`rounded-xl border border-white/10 p-3 flex items-center gap-3 ${m.active ? '' : 'opacity-50'}`}>
            <span className="text-xl shrink-0">{catIcon(m.category)}</span>
            <div className="min-w-0 flex-1">
              <p className="font-bold truncate">{m.title}</p>
              <p className="text-[10px] opacity-70 truncate">{catLabel(m.category)} · {m.body}</p>
            </div>
            <button type="button" onClick={() => setForm({ ...EMPTY, ...m })} className="px-2 py-1 rounded-lg border border-white/15 shrink-0">Modifier</button>
            <button type="button" onClick={() => toggle(m)} className="px-2 py-1 rounded-lg border border-white/15 shrink-0">{m.active ? 'Désactiver' : 'Activer'}</button>
            <button type="button" onClick={() => remove(m)} className="px-2 py-1 rounded-lg border border-red-500/40 text-red-400 shrink-0">Suppr.</button>
          </div>
        ))}
      </div>
    </div>
  );
}
