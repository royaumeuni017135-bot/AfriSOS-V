import { getAuth } from 'firebase/auth';

const esc = (v: unknown): string =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const fmtDate = (v: unknown): string => {
  if (!v) return '—';
  const d = new Date(String(v));
  if (isNaN(d.getTime())) return esc(v);
  return d.toLocaleString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const SEVERITY_LABELS: Record<string, string> = { faible: 'Faible', modere: 'Modérée', eleve: 'Élevée', critique: 'Critique' };

const row = (label: string, value: unknown): string => {
  const text = value === undefined || value === null || value === '' ? '' : String(value);
  return text ? `<tr><th>${esc(label)}</th><td>${esc(text)}</td></tr>` : '';
};

/** Transforme les données exportées en un document lisible (type fiche / CV), prêt à lire ou à imprimer en PDF. */
export function buildReadableExportHtml(data: any): string {
  const p = data?.profile || {};
  const pubs: any[] = Array.isArray(data?.publications) ? data.publications : [];
  const incs: any[] = Array.isArray(data?.incidents) ? data.incidents : [];
  const badges: any[] = (Array.isArray(p.badges) ? p.badges : []).filter((b: any) => b && b.unlocked);
  const name = p.name || p.displayName || p.publicPseudo || p.pseudo || 'Citoyen AfriSOS';

  const identity = [
    row('Nom', p.name || p.displayName),
    row('Pseudonyme public', p.publicPseudo || p.pseudo),
    row('Adresse e-mail', p.email),
    row('Ville', p.city),
    row('Quartier', p.district),
    row('Rôle', p.displayRole || p.role),
    row('Membre depuis', p.createdAt ? fmtDate(p.createdAt) : ''),
    row('Présentation', p.bio)
  ].join('');

  const stats = [
    row('Niveau', p.level),
    row('Titre', p.badgeTitle),
    row("Points d'expérience", p.points ?? p.xp),
    row('Score de confiance', p.trustScore !== undefined ? `${p.trustScore} / 100` : ''),
    row('Signalements effectués', p.totalReports),
    row('Confirmations apportées', p.totalConfirmations)
  ].join('');

  const badgeHtml = badges.length
    ? `<ul class="chips">${badges.map((b: any) => `<li>${esc(b.icon || '🏅')} ${esc(b.name || b.title || b.id)}</li>`).join('')}</ul>`
    : '<p class="muted">Aucun badge débloqué pour le moment.</p>';

  const pubHtml = pubs.length
    ? pubs
        .map((x: any) => {
          const where = [x.location?.district, x.location?.city].filter(Boolean).join(', ');
          return `<div class="card"><div class="date">${fmtDate(x.createdAt)}${where ? ' · ' + esc(where) : ''}</div><p>${esc(x.caption || x.title || x.description || '(sans texte)')}</p><div class="muted">${esc(x.mediaType === 'VIDEO' ? 'Vidéo' : x.mediaType === 'PHOTO' ? 'Photo' : 'Texte')} · ${Number(x.likesCount || 0)} soutien(s)</div></div>`;
        })
        .join('')
    : '<p class="muted">Aucune publication.</p>';

  const incHtml = incs.length
    ? incs
        .map((x: any) => {
          const where = x.location?.addressName || [x.district, x.city].filter(Boolean).join(', ');
          return `<div class="card"><div class="date">${fmtDate(x.createdAt)}${where ? ' · ' + esc(where) : ''}</div><strong>${esc(x.title || x.type || 'Signalement')}</strong><p>${esc(x.description || '')}</p><div class="muted">Gravité : ${esc(SEVERITY_LABELS[x.severity] || x.severity || '—')} · ${Number(x.confirmationsCount || 0)} confirmation(s)</div></div>`;
        })
        .join('')
    : '<p class="muted">Aucun signalement.</p>';

  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mes données AfriSOS — ${esc(name)}</title>
<style>
  body{font-family:Georgia,'Times New Roman',serif;background:#faf7f0;color:#1b1814;margin:0;padding:24px;line-height:1.5}
  .page{max-width:720px;margin:0 auto;background:#fff;border:1px solid #e5e0d5;border-radius:16px;padding:28px}
  h1{margin:0;font-size:26px;color:#8a6a12} h2{font-size:15px;text-transform:uppercase;letter-spacing:.08em;color:#8a6a12;border-bottom:2px solid #d4af37;padding-bottom:4px;margin-top:28px}
  .sub{color:#6b6661;font-size:13px;margin-top:4px}
  table{width:100%;border-collapse:collapse;font-size:14px} th{width:38%;text-align:left;color:#6b6661;font-weight:600;padding:6px 8px 6px 0;vertical-align:top} td{padding:6px 0}
  .chips{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:8px} .chips li{background:#fbf3d6;border:1px solid #d4af37;border-radius:999px;padding:4px 12px;font-size:13px}
  .card{border:1px solid #e5e0d5;border-radius:12px;padding:12px 14px;margin:10px 0;font-size:14px} .card p{margin:6px 0}
  .date{font-size:12px;color:#8a6a12;font-weight:700} .muted{color:#6b6661;font-size:12px}
  footer{margin-top:28px;font-size:11px;color:#6b6661;text-align:center}
  @media print{body{background:#fff;padding:0}.page{border:none}}
</style></head><body><div class="page">
  <h1>${esc(name)}</h1>
  <div class="sub">Mes données personnelles AfriSOS · exportées le ${fmtDate(data?.exportedAt || new Date().toISOString())}</div>
  <h2>Identité</h2><table>${identity || '<tr><td class="muted">Aucune information.</td></tr>'}</table>
  <h2>Activité & réputation</h2><table>${stats || '<tr><td class="muted">Aucune statistique.</td></tr>'}</table>
  <h2>Badges débloqués (${badges.length})</h2>${badgeHtml}
  <h2>Mes publications (${pubs.length})</h2>${pubHtml}
  <h2>Mes signalements (${incs.length})</h2>${incHtml}
  <footer>Document généré par AfriSOS. Les mots de passe, jetons et informations de sécurité n'y figurent jamais. Pour l'enregistrer en PDF : ouvre ce fichier puis « Imprimer » → « Enregistrer au format PDF ».</footer>
</div></body></html>`;
}

/** Télécharge un document lisible (fiche personnelle) avec les données du compte connecté. */
export async function downloadMyData(): Promise<void> {
  const user = getAuth().currentUser;
  if (!user) throw new Error('Connecte-toi pour exporter tes données.');
  const token = await user.getIdToken();
  const res = await fetch('/api/account/export', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.error || 'Export impossible pour le moment.');
  const blob = new Blob([buildReadableExportHtml(data)], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `afrisos-mes-donnees-${new Date().toISOString().slice(0, 10)}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
