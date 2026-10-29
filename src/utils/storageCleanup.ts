/**
 * Utilitaire de nettoyage proactif des données de test stockées localement sur les téléphones/navigateurs.
 */
export function purgeLocalTestItems(): void {
  if (typeof window === 'undefined') return;

  try {
    // 1. Nettoyage de afrisos_publications_v1
    const rawPubs = localStorage.getItem('afrisos_publications_v1');
    if (rawPubs) {
      const parsed = JSON.parse(rawPubs);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter((p: any) => {
          if (!p) return false;
          const id = String(p.id || '').toLowerCase();
          const text = [id, p.caption || '', p.title || '', p.description || ''].join(' ').toLowerCase();
          return !text.includes('test signalement') && !text.includes('test-signalement') && !text.includes('palmerale');
        });
        localStorage.setItem('afrisos_publications_v1', JSON.stringify(cleaned));
      }
    }

    // 2. Nettoyage de afrisos_incidents_v2
    const rawIncs = localStorage.getItem('afrisos_incidents_v2');
    if (rawIncs) {
      const parsed = JSON.parse(rawIncs);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter((i: any) => {
          if (!i) return false;
          const id = String(i.id || '').toLowerCase();
          const text = [id, i.title || '', i.description || '', i.caption || ''].join(' ').toLowerCase();
          return !text.includes('test signalement') && !text.includes('test-signalement') && !text.includes('palmerale');
        });
        localStorage.setItem('afrisos_incidents_v2', JSON.stringify(cleaned));
      }
    }

    // 3. Nettoyage de afrisos_pending_reports_v1
    const rawPending = localStorage.getItem('afrisos_pending_reports_v1');
    if (rawPending) {
      const parsed = JSON.parse(rawPending);
      if (Array.isArray(parsed)) {
        const cleaned = parsed.filter((q: any) => {
          if (!q) return false;
          const id = String(q.reportKey || '').toLowerCase();
          const text = [id, q.title || '', q.description || ''].join(' ').toLowerCase();
          return !text.includes('test signalement') && !text.includes('test-signalement') && !text.includes('palmerale');
        });
        localStorage.setItem('afrisos_pending_reports_v1', JSON.stringify(cleaned));
      }
    }
  } catch (err) {
    console.warn('[StorageCleanup] Warning purging local test items:', err);
  }
}
