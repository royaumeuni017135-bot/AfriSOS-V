export interface ReceiptData { number: string; label: string; at: string; netXof: number; feesXof: number; totalXof: number; test: boolean }

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const money = (n: number) => `${Math.round(n).toLocaleString('fr-FR')} FCFA`;

/** Page HTML autonome d'un reçu de paiement, prête à imprimer ou enregistrer en PDF. Ce n'est pas une facture fiscale. */
export function buildReceiptHtml(r: ReceiptData, customerName: string): string {
  const date = r.at ? new Date(r.at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) : '';
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reçu ${esc(r.number)}</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#F3EFE6;font-family:Arial,Helvetica,sans-serif;color:#171513;font-size:18px;line-height:1.45}
.page{max-width:560px;margin:0 auto;padding:16px}
.card{background:#fff;border-radius:18px;overflow:hidden;box-shadow:0 6px 24px rgba(0,0,0,.12)}
.head{background:#D4AF37;padding:22px 20px;text-align:center}
.brand{font-size:14px;font-weight:900;letter-spacing:.25em;text-transform:uppercase}
.title{font-size:26px;font-weight:900;margin-top:4px}
.body{padding:22px 20px}
.total{text-align:center;margin-bottom:18px}
.total b{display:block;font-size:36px;font-weight:900}
.total span{font-size:15px;color:#57524D}
.test{margin:10px 0 0;color:#B42318;font-weight:bold;font-size:16px;text-align:center}
.info{background:#FAF7F0;border:1px solid #E5E0D5;border-radius:12px;padding:12px 14px;font-size:16px}
.info div{display:flex;justify-content:space-between;gap:12px;padding:4px 0}
.info span{color:#57524D}.info strong{text-align:right;word-break:break-all}
table{width:100%;border-collapse:collapse;margin-top:16px;font-size:17px}
td{padding:11px 0;border-bottom:1px solid #E5E0D5;vertical-align:top}
td:last-child{text-align:right;white-space:nowrap;padding-left:12px}
.t td{font-weight:900;font-size:19px;border-bottom:2px solid #171513}
.n{margin:18px 0 0;font-size:14px;color:#57524D}
.actions{padding:0 20px 22px}
button{width:100%;min-height:52px;border:0;border-radius:12px;background:#D4AF37;color:#171513;font-size:18px;font-weight:900;cursor:pointer}
@media print{body{background:#fff}.card{box-shadow:none}.actions{display:none}.page{padding:0}}
</style></head><body><div class="page"><div class="card">
<div class="head"><div class="brand">AfriSOS</div><div class="title">Reçu de paiement</div></div>
<div class="body">
<div class="total"><b>${esc(money(r.totalXof))}</b><span>Paiement confirmé</span></div>
${r.test ? '<p class="test">Paiement de test : sans valeur.</p>' : ''}
<div class="info"><div><span>Numéro</span><strong>${esc(r.number)}</strong></div>${date ? `<div><span>Date</span><strong>${esc(date)}</strong></div>` : ''}<div><span>Client</span><strong>${esc(customerName || 'Client AfriSOS')}</strong></div></div>
<table><tr><td>${esc(r.label)}</td><td>${esc(money(r.netXof))}</td></tr><tr><td>Frais de paiement Mobile Money</td><td>${esc(money(r.feesXof))}</td></tr><tr class="t"><td>Total payé</td><td>${esc(money(r.totalXof))}</td></tr></table>
<p class="n">Ce reçu confirme ton paiement. Il ne remplace pas une facture fiscale.</p>
</div>
<div class="actions"><button onclick="window.print()">Imprimer / enregistrer en PDF</button></div>
</div></div></body></html>`;
}
