# Rapport claude-a-decoupage n°6

⚠️ Bloc choisi de ma propre initiative, à la demande explicite de Sylvester (« une autre petit découpage rapidement ») en l'absence du chef de chantier. À valider par le chef au retour.

- Bloc déplacé : « 2. Admin / Founder: Octroyer des jetons d'avatars à un utilisateur (uid) », lignes 15606-15717 de server.ts (avant, sur le commit `bb96f5d`) — directement à la suite du bloc du lot n°5 (catalogue d'avatars), c'est le prochain item numéroté de la même grande liste.
- Module créé : `server/avatars/avatarTokenGrant.ts`
- Fonction : `registerAvatarTokenGrantRoutes(app, deps)` — renvoie : rien (le handler `handleGrantAvatarTokens` n'est utilisé que dans ce bloc, pour ses 2 alias de route)
- Routes (méthode + chemin) :
  - `POST /api/admin/avatars/grant-tokens` (handler `handleGrantAvatarTokens`)
  - `POST /api/admin/tokens/credit` (même handler, second alias)
- Dépendances passées (`AvatarTokenGrantRoutesDeps`) :
  - `getAdminDb: () => adminDb`
  - `verifyFounderAuth` (fonction définie dans server.ts même → deps)
  - `publicErrorMessage` (idem)
  - Import statique refait directement dans le module : `capBalance` depuis `../wallet/balanceCap` (toujours utilisé ailleurs dans server.ts à un autre endroit, donc conservé aussi dans l'import de server.ts)
- Ligne d'import ajoutée dans server.ts : `import { registerAvatarTokenGrantRoutes } from "./server/avatars/avatarTokenGrant";` juste après `import { registerAvatarCatalogRoutes } from "./server/avatars/avatarCatalog";` (suite logique)
- Imports nettoyés dans server.ts : aucun (`capBalance`, `verifyFounderAuth`, `publicErrorMessage` tous encore utilisés largement ailleurs)
- Tests modifiés : aucun. `scan.py` → « scan fin »
- Résultat verify.sh : syntaxe OK / noms OK / routes identiques (435) / imports OK
- Résultat identite.py : `DIFFERENCES : 1` (accolade finale attendue)
- Tests exécutés : `AuditFixesDec3.test.ts` + `ServerSplitSmoke.test.ts` → 26 échecs identiques avant/après (24 préexistants + les 2 déjà documentés au rapport n°5), 354 passent dans les deux cas — aucune nouvelle régression.
- Points d'attention :
  - Ce bloc fait partie d'une grande séquence numérotée (items 2, 3, 4, 11...) qui continue après le lot n°5 et avant « SERVER ROUTES FOR INTEGRITY ENFORCEMENT ». Les items suivants (3 : achat d'avatar premium/boutique Raphaël, pseudonyme public souverain, backfill founder public-ids, emails d'auth, équipement avatar ; 4 : conversion jetons cosmétiques wallet) forment un bloc beaucoup plus gros et hétérogène (~1100 lignes), avec des routes sensibles (founder backfill, emails d'authentification) — je ne l'ai pas touché, trop gros et trop mélangé pour un « petit » lot sans supervision du chef.
  - Fichiers interdits (`founderMode.ts`, `useFounderMode.ts`, `FounderModeSwitch.tsx`, lignes « Mode Fondateur » de `SettingsView.tsx`) non touchés.
  - Aucun push vers `main`, aucune PR, aucune fusion — uniquement `git push origin claude-a-decoupage`.
