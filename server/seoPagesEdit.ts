// Édition des pages publiques par le Fondateur : texte simple -> HTML sûr (tout est échappé), et retour.
// Fichier volontairement sans import : testable seul.
//
// Écriture simple pour le fondateur :
//   ## Titre de section        -> titre
//   - élément                  -> liste à puces
//   1. étape                   -> liste numérotée
//   **gras**                   -> gras
//   [texte](/faq)              -> lien (adresse interne ou https://)
//   [[AVERTISSEMENT]]          -> encadré « Important : AfriSOS ne remplace jamais les secours »
//   ligne vide                 -> nouveau paragraphe

export const NOTICE_TOKEN = "[[AVERTISSEMENT]]";

export interface PageOverride { title?: string; description?: string; heading?: string; bodyText?: string; updatedAt?: string }
export type OverrideMap = Record<string, PageOverride>;

export const LIMITS = { title: 120, description: 300, heading: 120, bodyText: 12000 };

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function unesc(s: string): string {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

function safeUrl(u: string): string | null {
  const url = u.trim();
  if (/^\/(?!\/)[A-Za-z0-9\-._~/%?=&#]*$/.test(url)) return url;
  if (/^https:\/\/[A-Za-z0-9\-._~:/?#%=&+@!$'()*,;]+$/.test(url)) return url;
  return null;
}

function inline(raw: string): string {
  // 1) liens et gras sont repérés sur le texte brut ; tout le reste est échappé
  const out: string[] = [];
  const re = /\[([^\]\n]{1,200})\]\(([^)\s]{1,300})\)|\*\*([^*\n]{1,300})\*\*/g;
  let last = 0; let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    out.push(esc(raw.slice(last, m.index)));
    if (m[3] !== undefined) out.push(`<strong>${esc(m[3])}</strong>`);
    else {
      const url = safeUrl(m[2]);
      out.push(url ? `<a href="${esc(url)}">${esc(m[1])}</a>` : esc(m[0]));
    }
    last = m.index + m[0].length;
  }
  out.push(esc(raw.slice(last)));
  return out.join("");
}

export function textToHtml(text: string, noticeHtml: string): string {
  const blocks = String(text || "").replace(/\r\n?/g, "\n").split(/\n{2,}/).map(b => b.trim()).filter(Boolean);
  const html: string[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").map(l => l.trim()).filter(Boolean);
    if (lines.length === 1 && lines[0] === NOTICE_TOKEN) { html.push(noticeHtml); continue; }
    if (lines.every(l => /^- /.test(l))) {
      html.push(`<ul>\n${lines.map(l => `<li>${inline(l.slice(2))}</li>`).join("\n")}\n</ul>`);
      continue;
    }
    if (lines.every(l => /^\d+\.\s/.test(l))) {
      html.push(`<ol>\n${lines.map(l => `<li>${inline(l.replace(/^\d+\.\s/, ""))}</li>`).join("\n")}\n</ol>`);
      continue;
    }
    // un bloc peut mélanger titre(s) et texte : on traite ligne par ligne les titres
    let para: string[] = [];
    const flush = () => { if (para.length) { html.push(`<p>${para.map(inline).join("<br>")}</p>`); para = []; } };
    for (const l of lines) {
      if (/^## /.test(l)) { flush(); html.push(`<h2>${inline(l.slice(3))}</h2>`); }
      else if (l === NOTICE_TOKEN) { flush(); html.push(noticeHtml); }
      else para.push(l);
    }
    flush();
  }
  return html.join("\n");
}

export function htmlToText(html: string, noticeHtml: string): string {
  let s = String(html || "").split(noticeHtml).join(`\n\n${NOTICE_TOKEN}\n\n`);
  s = s.replace(/<ol>([\s\S]*?)<\/ol>/g, (_m, inner: string) => {
    let n = 0;
    return "\n\n" + inner.replace(/<li>([\s\S]*?)<\/li>/g, (_x, t: string) => `${++n}. ${t.trim()}\n`) + "\n\n";
  });
  s = s.replace(/<ul>([\s\S]*?)<\/ul>/g, (_m, inner: string) =>
    "\n\n" + inner.replace(/<li>([\s\S]*?)<\/li>/g, (_x, t: string) => `- ${t.trim()}\n`) + "\n\n");
  s = s.replace(/<h2>([\s\S]*?)<\/h2>/g, (_m, t: string) => `\n\n## ${t.trim()}\n\n`);
  s = s.replace(/<p[^>]*>([\s\S]*?)<\/p>/g, (_m, t: string) => `\n\n${t.trim()}\n\n`);
  s = s.replace(/<strong>([\s\S]*?)<\/strong>/g, "**$1**");
  s = s.replace(/<a href="([^"]*)">([\s\S]*?)<\/a>/g, (_m, h: string, t: string) => `[${t}](${unesc(h)})`);
  s = s.replace(/<br\s*\/?>/g, "\n");
  s = s.replace(/<[^>]+>/g, "");
  s = unesc(s);
  return s.split("\n").map(l => l.trimEnd()).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

/** Nettoie ce que le fondateur envoie : texte seulement, longueurs limitées. */
export function sanitizeOverride(input: any): { ok: true; value: PageOverride } | { ok: false; error: string } {
  const clean = (v: any, max: number) => String(v ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "").trim().slice(0, max);
  const title = clean(input?.title, LIMITS.title).replace(/\n/g, " ");
  const description = clean(input?.description, LIMITS.description).replace(/\n/g, " ");
  const heading = clean(input?.heading, LIMITS.heading).replace(/\n/g, " ");
  const bodyText = clean(input?.bodyText, LIMITS.bodyText);
  if (!title || !description || !heading) return { ok: false, error: "Le titre Google, la description et le titre de la page sont obligatoires." };
  if (bodyText.length < 20) return { ok: false, error: "Le texte de la page est trop court." };
  return { ok: true, value: { title, description, heading, bodyText } };
}

export interface BasePage { path: string; title: string; description: string; heading: string; body: string }

export function applyOverrides<T extends BasePage>(pages: T[], overrides: OverrideMap | null | undefined, noticeHtml: string): T[] {
  if (!overrides) return pages;
  return pages.map((p) => {
    const o = overrides[pathKey(p.path)];
    if (!o || !o.bodyText || !o.title || !o.description || !o.heading) return p;
    return { ...p, title: o.title, description: o.description, heading: o.heading, body: textToHtml(o.bodyText, noticeHtml) };
  });
}

/** Clé Firestore d'une page : "/a-propos" -> "a-propos" */
export function pathKey(path: string): string {
  return path.replace(/^\/+/, "").replace(/[^a-z0-9-]/gi, "_");
}
