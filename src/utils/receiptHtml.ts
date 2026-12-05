export interface ReceiptData { number: string; label: string; at: string; netXof: number; feesXof: number; totalXof: number; test: boolean }

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const money = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

/** Page HTML autonome d'un reçu de paiement, prête à imprimer ou enregistrer en PDF. Ce n'est pas une facture fiscale. */
export function buildReceiptHtml(r: ReceiptData, customerName: string): string {
  const date = r.at ? new Date(r.at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) : '';
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reçu ${esc(r.number)}</title>
<style>body{font-family:Arial,sans-serif;color:#171513;max-width:520px;margin:24px auto;padding:0 16px}h1{font-size:20px;margin:0 0 4px}.m{color:#57524D;font-size:14px}table{width:100%;border-collapse:collapse;margin-top:16px;font-size:15px}td{padding:8px 0;border-bottom:1px solid #E5E0D5}td:last-child{text-align:right}.t td{font-weight:bold;border-bottom:2px solid #171513}.n{margin-top:20px;font-size:13px;color:#57524D}button{margin-top:20px;min-height:44px;padding:0 20px;font-size:16px}@media print{button{display:none}}</style></head><body>
<h1>AfriSOS : reçu de paiement</h1><p class="m">N° ${esc(r.number)} · ${esc(date)}</p>
${r.test ? '<p class="m"><strong>Paiement de test : sans valeur.</strong></p>' : ''}
<p class="m">Client : ${esc(customerName || 'Client AfriSOS')}</p>
<table><tr><td>${esc(r.label)}</td><td>${esc(money(r.netXof))}</td></tr><tr><td>Frais de paiement Mobile Money</td><td>${esc(money(r.feesXof))}</td></tr><tr class="t"><td>Total payé</td><td>${esc(money(r.totalXof))}</td></tr></table>
<p class="n">Ce reçu confirme ton paiement. Il ne remplace pas une facture fiscale.</p>
<button onclick="window.print()">Imprimer / enregistrer en PDF</button></body></html>`;
}
