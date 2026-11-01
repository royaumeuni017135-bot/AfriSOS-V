// DIAGNOSTIC TEMPORAIRE : affiche les étapes d'un vote en vert en bas de l'écran (à supprimer ensuite)
export function voteDiag(msg: string): void {
  try {
    const line = `${new Date().toLocaleTimeString()} ${msg}`;
    console.log('[VOTE_DIAG]', line);
    let box = document.getElementById('vote-diag-box');
    if (!box) {
      box = document.createElement('div');
      box.id = 'vote-diag-box';
      box.style.cssText =
        'position:fixed;left:0;right:0;bottom:0;z-index:99999;max-height:35vh;overflow:hidden;background:rgba(0,0,0,.88);color:#7CFC00;font:10px/1.3 monospace;padding:6px;white-space:pre-wrap;pointer-events:none;';
      document.body.appendChild(box);
    }
    const lines = ((box.textContent ? box.textContent + '\n' : '') + line).split('\n');
    box.textContent = lines.slice(-14).join('\n');
  } catch {
    /* ignore */
  }
}
