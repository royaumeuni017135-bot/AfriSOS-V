/**
 * Message d'erreur à renvoyer au navigateur dans une réponse 5xx.
 * - Erreur technique (Firestore, Node, réseau, trace…) : jamais exposée, remplacée par `fallback` (le détail reste dans les journaux serveur).
 * - Message métier voulu en français (ex. « Solde insuffisant ») : conservé tel quel.
 */
const TECH_MESSAGE = /(projects\/|firestore|googleapis|firebase|ECONN|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|undefined|\bnull\b|Cannot |is not a function|is not defined|\bat \S+ \(|\.(ts|js|mjs):\d+|INTERNAL|DEADLINE|UNAVAILABLE|PERMISSION_DENIED|FAILED_PRECONDITION|RESOURCE_EXHAUSTED|ABORTED|index|collection|document path|stack|node_modules|SyntaxError|Unexpected token|JSON)/i;

export function isTechnicalError(err: any): boolean {
  if (!err) return true;
  if (err instanceof TypeError || err instanceof RangeError || err instanceof ReferenceError || err instanceof SyntaxError) return true;
  const code = err.code;
  if (typeof code === 'number') return true;
  if (typeof code === 'string' && (code.includes('/') || /^(E[A-Z]+|ERR_[A-Z_]+)$/.test(code))) return true;
  const msg = typeof err === 'string' ? err : String(err.message ?? '');
  if (!msg || msg.length > 200) return true;
  return TECH_MESSAGE.test(msg);
}

export function publicErrorMessage(err: any, fallback: string = 'Erreur serveur.'): string {
  if (isTechnicalError(err)) {
    try { console.error('[Erreur masquée au client]', err?.stack || err); } catch { /* ignore */ }
    return fallback;
  }
  return typeof err === 'string' ? err : String(err.message);
}
