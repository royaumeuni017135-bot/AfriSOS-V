import { getAuth } from 'firebase/auth';

/** Télécharge un fichier JSON avec les données personnelles du compte connecté. */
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
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `afrisos-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
