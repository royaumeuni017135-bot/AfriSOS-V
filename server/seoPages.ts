// Référencement (SEO) : pages publiques statiques, robots.txt, sitemap.xml et règles d'adresses.
// Fichier volontairement sans import : testable seul. Il ne contient JAMAIS le chemin de la page fondateur
// (robots.txt et sitemap.xml sont publics) : ce chemin est passé en paramètre par server.ts.

export const SITE_ORIGIN = "https://afrisos.online";
export const SITE_NAME = "AfriSOS";
export const SITE_DESCRIPTION = "AfriSOS : alerte SOS, partage de position et signalements de quartier en Côte d'Ivoire.";

export interface PublicPage {
  path: string;
  title: string;
  description: string;
  heading: string;
  body: string; // HTML déjà sûr (écrit ici, aucune donnée utilisateur)
}

const BETA_NOTICE = `<p class="note"><strong>Important :</strong> AfriSOS est en phase bêta. L'application ne remplace jamais les secours officiels. En cas de danger immédiat, appelez d'abord les services d'urgence (police, pompiers, SAMU).</p>`;

export const PUBLIC_PAGES: PublicPage[] = [
  {
    path: "/a-propos",
    title: "À propos d'AfriSOS | Sécurité citoyenne en Côte d'Ivoire",
    description: "AfriSOS est une application de sécurité citoyenne : alerte SOS, partage de position avec ses proches et signalements de quartier en Côte d'Ivoire.",
    heading: "À propos d'AfriSOS",
    body: `
<p>AfriSOS est une application de sécurité citoyenne pensée pour la Côte d'Ivoire. Elle aide chacun à prévenir ses proches en cas de danger, à partager sa position et à signaler ce qui se passe dans son quartier.</p>
<h2>Notre idée</h2>
<p>Quand un problème survient, les premières personnes qui peuvent aider sont souvent les proches et les voisins. AfriSOS leur donne un moyen simple et rapide d'être prévenus.</p>
<h2>Ce que fait l'application</h2>
<ul>
<li>Envoyer une alerte SOS à ses contacts de confiance.</li>
<li>Partager sa position pendant un trajet, avec un lien temporaire.</li>
<li>Signaler un incident dans son quartier et voir les signalements récents autour de soi.</li>
<li>Publier de façon citoyenne : les autres utilisateurs ne voient jamais ton vrai nom.</li>
</ul>
<h2>Ce qu'AfriSOS n'est pas</h2>
${BETA_NOTICE}
<p>AfriSOS n'est ni la police, ni les pompiers, ni un service médical. C'est un outil d'entraide entre citoyens. Un signalement n'est pas une preuve : il doit toujours être fait de bonne foi et ne vise jamais une personne en particulier.</p>
<h2>Nous contacter</h2>
<p>Ouvre l'application, puis le menu « Aide et support » ou la page « Qui est derrière AfriSOS » : tu y trouves nos coordonnées à jour.</p>`
  },
  {
    path: "/comment-ca-marche",
    title: "Comment ça marche ? | AfriSOS",
    description: "Découvre en quelques étapes comment utiliser AfriSOS : créer un compte, choisir ses contacts de confiance, lancer une alerte SOS et partager sa position.",
    heading: "Comment ça marche ?",
    body: `
<ol>
<li><strong>Crée ton compte.</strong> Avec ton adresse e-mail, en quelques instants. Tu confirmes ton adresse pour protéger ton compte.</li>
<li><strong>Choisis tes contacts de confiance.</strong> Ce sont les personnes que tu veux prévenir en priorité si tu as un problème.</li>
<li><strong>Lance une alerte SOS si tu es en danger.</strong> Tes contacts reçoivent ton alerte et ta position.</li>
<li><strong>Partage ta position pendant un trajet.</strong> Tu envoies un lien temporaire. Tu peux l'arrêter à tout moment.</li>
<li><strong>Signale et consulte ton quartier.</strong> Tu peux signaler un incident et voir ce que les autres ont signalé près de toi.</li>
</ol>
${BETA_NOTICE}
<p>Les alertes dépendent de ta connexion et de ton téléphone. Garde ton téléphone chargé et ta localisation activée pour que l'application fonctionne au mieux.</p>
<p><a href="/faq">Voir les questions fréquentes</a></p>`
  },
  {
    path: "/faq",
    title: "Questions fréquentes | AfriSOS",
    description: "Réponses aux questions fréquentes sur AfriSOS : gratuité, données personnelles, position partagée, signalements et limites de l'application en bêta.",
    heading: "Questions fréquentes",
    body: `
<h2>AfriSOS remplace-t-il la police ou les secours ?</h2>
<p>Non. AfriSOS est un outil d'entraide en phase bêta. En cas de danger immédiat, appelle d'abord les services d'urgence.</p>
<h2>Qui voit ma position ?</h2>
<p>Seulement les personnes à qui tu envoies un lien de partage ou que tu as choisies comme contacts de confiance. Tu peux arrêter le partage à tout moment.</p>
<h2>Mon vrai nom est-il visible quand je publie ?</h2>
<p>Non. Pour les publications citoyennes, les autres utilisateurs ne voient jamais ton vrai nom.</p>
<h2>Puis-je faire un faux signalement ?</h2>
<p>Non. Un faux signalement peut mettre des personnes en difficulté et fait perdre du temps aux autres. Signale uniquement ce que tu as vu ou vécu, de bonne foi.</p>
<h2>L'application est-elle disponible partout ?</h2>
<p>AfriSOS est pensée pour la Côte d'Ivoire. Certaines fonctions peuvent évoluer pendant la bêta.</p>
<h2>Comment contacter l'équipe ?</h2>
<p>Depuis l'application, ouvre « Aide et support ». Tu y trouves nos coordonnées à jour.</p>
${BETA_NOTICE}`
  },
  {
    path: "/politique-de-confidentialite",
    title: "Confidentialité et données personnelles | AfriSOS",
    description: "Comment AfriSOS protège tes données personnelles : ce que nous collectons, pourquoi, qui peut le voir et comment garder le contrôle.",
    heading: "Confidentialité et données personnelles",
    body: `
<p>Ta vie privée compte. Voici l'essentiel, en mots simples. Le texte légal complet est consultable dans l'application, à l'adresse <a href="/confidentialite">afrisos.online/confidentialite</a>.</p>
<h2>Ce que nous utilisons</h2>
<ul>
<li>Les informations de ton compte (adresse e-mail, nom d'affichage).</li>
<li>Ta position, uniquement quand tu lances une alerte, partages ton trajet ou fais un signalement.</li>
<li>Tes contacts de confiance, pour pouvoir les prévenir.</li>
</ul>
<h2>Pourquoi</h2>
<p>Uniquement pour faire fonctionner les alertes, le partage de position et les signalements.</p>
<h2>Qui peut voir quoi</h2>
<ul>
<li>Ta position partagée n'est visible que par les personnes qui reçoivent ton lien.</li>
<li>Tes publications citoyennes ne montrent jamais ton vrai nom.</li>
<li>Nous ne vendons pas tes données.</li>
</ul>
<h2>Tes choix</h2>
<p>Tu peux arrêter un partage de position à tout moment et demander des précisions ou la suppression de tes données via « Aide et support » dans l'application.</p>
${BETA_NOTICE}`
  }
];

/** Pages privées ou techniques : jamais indexées (en-tête X-Robots-Tag). */
export function isPrivatePath(pathname: string, founderPath?: string): boolean {
  const p = pathname || "/";
  const low = p.toLowerCase();
  if (founderPath && p === founderPath) return true;
  return (
    low.startsWith("/api/") ||
    low === "/s" || low.startsWith("/s/") ||
    low.startsWith("/c/") ||
    low.startsWith("/position-partagee") ||
    low.startsWith("/verify-pass") ||
    low.startsWith("/auth/action") ||
    low === "/pwa-diagnostic"
  );
}

/** Adresses que l'application affiche elle-même (page d'accueil + écrans internes). */
export function isKnownSpaPath(pathname: string, founderPath?: string): boolean {
  const p = pathname || "/";
  if (p === "/") return true;
  if (founderPath && p === founderPath) return true;
  const low = p.toLowerCase().replace(/\/+$/, "");
  if (["/privacy", "/terms", "/conditions", "/cgu", "/confidentialite", "/pwa-diagnostic", "/auth/action", "/verify-pass", "/s", "/position-partagee"].includes(low)) return true;
  if (low.startsWith("/verify-pass/") || low.startsWith("/s/") || low.startsWith("/position-partagee/")) return true;
  if (/^\/c\/[A-Za-z0-9_-]{8,128}\/?$/i.test(p)) return true;
  return false;
}

export function isWwwHost(host: string | undefined): boolean {
  return String(host || "").toLowerCase().split(":")[0] === "www.afrisos.online";
}

/** Le site de test ne doit jamais apparaître sur Google (doublon du site officiel). */
export function isNonProductionHost(host: string | undefined): boolean {
  const h = String(host || "").toLowerCase().split(":")[0];
  if (!h) return false;
  if (h === "afrisos.online") return false;
  return h.endsWith(".onrender.com");
}

export function buildRobotsTxt(nonProduction = false): string {
  if (nonProduction) return "User-agent: *\nDisallow: /\n";
  return [
    "User-agent: *",
    "Allow: /",
    "Disallow: /api/",
    "Disallow: /s/",
    "",
    `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
    ""
  ].join("\n");
}

export function buildSitemapXml(lastmod: string): string {
  const urls = ["/", ...PUBLIC_PAGES.map(p => p.path)];
  const items = urls
    .map(u => `  <url>\n    <loc>${SITE_ORIGIN}${u === "/" ? "/" : u}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</urlset>\n`;
}

function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const PAGE_CSS = `body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0b0b0c;color:#f2f2f2;line-height:1.6}
main{max-width:720px;margin:0 auto;padding:24px 16px 48px}
header{background:#111;border-bottom:2px solid #D4AF37}
header div{max-width:720px;margin:0 auto;padding:14px 16px;display:flex;justify-content:space-between;align-items:center;gap:12px}
header a.brand{color:#D4AF37;font-weight:800;text-decoration:none;font-size:20px}
a{color:#D4AF37}
h1{font-size:26px;margin:8px 0 16px}h2{font-size:18px;margin:24px 0 6px;color:#D4AF37}
.note{background:#2a2410;border:1px solid #D4AF37;border-radius:12px;padding:12px}
.cta{display:inline-block;background:#D4AF37;color:#000;font-weight:800;padding:10px 16px;border-radius:12px;text-decoration:none}
nav.foot{margin-top:32px;padding-top:16px;border-top:1px solid #333;font-size:14px;display:flex;flex-wrap:wrap;gap:14px}`;

export function renderPublicPage(page: PublicPage): string {
  const url = `${SITE_ORIGIN}${page.path}`;
  const nav = PUBLIC_PAGES.map(p => `<a href="${p.path}">${esc(p.heading)}</a>`).join("");
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(page.title)}</title>
<meta name="description" content="${esc(page.description)}">
<link rel="canonical" href="${url}">
<meta name="robots" content="index, follow">
<meta property="og:type" content="website">
<meta property="og:locale" content="fr_FR">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:title" content="${esc(page.title)}">
<meta property="og:description" content="${esc(page.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE_ORIGIN}/icons/icon-512.png">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(page.title)}">
<meta name="twitter:description" content="${esc(page.description)}">
<meta name="twitter:image" content="${SITE_ORIGIN}/icons/icon-512.png">
<meta name="theme-color" content="#D4AF37">
<link rel="icon" type="image/png" sizes="32x32" href="/icons/favicon-32.png">
<style>${PAGE_CSS}</style>
</head>
<body>
<header><div><a class="brand" href="/">AfriSOS</a><a class="cta" href="/">Ouvrir l'application</a></div></header>
<main>
<h1>${esc(page.heading)}</h1>
${page.body}
<nav class="foot" aria-label="Pages d'information">${nav}</nav>
</main>
</body>
</html>`;
}

export function renderNotFoundPage(): string {
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page introuvable | AfriSOS</title>
<meta name="robots" content="noindex">
<style>${PAGE_CSS}</style>
</head>
<body>
<header><div><a class="brand" href="/">AfriSOS</a></div></header>
<main>
<h1>Page introuvable</h1>
<p>Cette adresse n'existe pas ou a changé.</p>
<p><a class="cta" href="/">Retour à l'accueil</a></p>
</main>
</body>
</html>`;
}
