// Identifiants Orange SMS : Orange donne un Client ID et un Client Secret, pas une chaîne « Basic … » toute faite.
// Ce fichier fabrique l'en-tête d'autorisation lui-même. Aucune valeur n'est jamais affichée ni écrite dans les journaux.
// Secours : ORANGE_SMS_AUTH (chaîne « Basic … » ou sa partie base64) si le Client ID / Secret ne sont pas renseignés.

export function buildOrangeAuth(env: Record<string, string | undefined> = process.env): string {
  const id = String(env.ORANGE_CLIENT_ID ?? "").trim();
  const secret = String(env.ORANGE_CLIENT_SECRET ?? "").trim();
  if (id && secret) {
    return `Basic ${Buffer.from(`${id}:${secret}`, "utf8").toString("base64")}`;
  }
  return String(env.ORANGE_SMS_AUTH ?? "").trim();
}

/** Vide si rien n'est configuré (le fournisseur Orange n'est alors pas utilisé). */
export function getOrangeAuth(): string {
  return buildOrangeAuth(process.env);
}
