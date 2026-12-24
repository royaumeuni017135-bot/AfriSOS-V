export type ReceiptKind = 'TOPUP' | 'SECURITY_PACK' | 'TOKEN_PACK' | 'MANUAL_CREDIT' | 'FAMILY_PLAN' | 'OFFER';

export interface ReceiptData {
  receiptNumber: string;
  kind: ReceiptKind;
  title: string;
  amountXof: number;
  reference?: string;
  dateIso: string;
  detail?: string;
}

export function escapeReceiptHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatXof(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  return `${n.toLocaleString('fr-FR').replace(/ | /g, ' ')} FCFA`;
}

export function formatReceiptDate(dateIso: string): string {
  const d = new Date(dateIso);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleString('fr-FR', { timeZone: 'Africa/Abidjan', dateStyle: 'long', timeStyle: 'short' });
}

/** Numéro lisible : AFS-AAAAMMJJ-XXXXXX (dérivé de l'identifiant du reçu). */
export function buildReceiptNumber(receiptId: string, dateIso: string): string {
  const day = (dateIso || '').slice(0, 10).replace(/-/g, '') || '00000000';
  const suffix = String(receiptId || '').replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase().padStart(6, '0');
  return `AFS-${day}-${suffix}`;
}

export function buildReceiptEmailContent(data: ReceiptData): { subject: string; html: string; text: string } {
  const amount = formatXof(data.amountXof);
  const date = formatReceiptDate(data.dateIso);
  const subject = `Ton reçu AfriSOS ${data.receiptNumber}`;

  const rows: Array<[string, string]> = [
    ['Reçu n°', data.receiptNumber],
    ['Date', date],
    ['Opération', data.title],
    ['Montant', amount]
  ];
  if (data.detail) rows.push(['Détail', data.detail]);
  if (data.reference) rows.push(['Référence', data.reference]);

  const rowsHtml = rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:8px 0;font-size:14px;color:#4B5563;border-bottom:1px solid #E5E7EB;">${escapeReceiptHtml(k)}</td><td align="right" style="padding:8px 0;font-size:14px;font-weight:700;color:#111827;border-bottom:1px solid #E5E7EB;">${escapeReceiptHtml(v)}</td></tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeReceiptHtml(subject)}</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#F8FAFC;color:#111827;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background-color:#FFFFFF;border:1px solid #E2E8F0;border-radius:16px;padding:32px 24px;box-sizing:border-box;">
        <tr><td align="center" style="padding-bottom:16px;">
          <img src="https://afrisos.online/icons/icon-192.png" width="72" height="72" alt="AfriSOS" style="display:block;width:72px;height:72px;border-radius:16px;border:0;margin:0 auto;" />
          <div style="margin-top:10px;font-size:24px;font-weight:800;letter-spacing:0.04em;color:#111827;">AfriSOS</div>
        </td></tr>
        <tr><td align="center" style="padding-bottom:12px;">
          <h1 style="margin:0;font-size:22px;line-height:1.35;font-weight:800;color:#111827;">Merci, ton paiement est bien reçu</h1>
        </td></tr>
        <tr><td style="padding-bottom:20px;font-size:15px;line-height:1.6;color:#1F2937;">
          Voici le reçu de ton opération. Garde-le comme preuve.
        </td></tr>
        <tr><td>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${rowsHtml}</table>
        </td></tr>
        <tr><td style="padding-top:20px;font-size:13px;line-height:1.55;color:#4B5563;">
          Une question sur cette opération ? Réponds simplement à cet e-mail ou écris-nous depuis l'application.
        </td></tr>
        <tr><td style="padding-top:16px;font-size:14px;font-weight:700;color:#111827;">L'équipe AfriSOS</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const text = [
    'Merci, ton paiement est bien reçu.',
    '',
    ...rows.map(([k, v]) => `${k} : ${v}`),
    '',
    "Garde ce reçu comme preuve. Une question ? Réponds à cet e-mail.",
    "L'équipe AfriSOS"
  ].join('\n');

  return { subject, html, text };
}
