# Rapport de découpage n°11 — claude-a-decoupage

**Demande** : Sylvester a choisi les items n°1 et n°2 de la liste triée (du plus petit au plus grand) proposée après vérification croisée avec `main` et la branche du chef — validé par "Fais le 1 et le 2 si tu peux comme tu dis c'est rapide".

## Blocs extraits (2 paquets, 2 fichiers)

1. **`.well-known/assetlinks.json`** — `server/routes/assetLinksRoutes.ts`
   - `GET /.well-known/assetlinks.json`
   - Fonction autonome (`handleAssetLinksJson`), aucune dépendance applicative (juste `fs`, `path`, les types `express`).
   - ⚠️ **Point d'attention** : cette route est enregistrée **deux fois** dans server.ts — une fois au chargement du module (avant `startServer()`), une fois juste avant la mise en place du middleware Vite dans `startServer()`, pour garantir qu'elle intercepte la requête avant le catch-all de Vite. Seul le **corps de la fonction** a été déplacé dans le nouveau fichier ; les deux lignes `app.get("/.well-known/assetlinks.json", handleAssetLinksJson);` restent exactement à leur place dans server.ts, elles référencent juste la fonction importée. Aucun changement d'ordre d'exécution.
   - `handleAssetLinksJson` est aussi ré-exporté depuis server.ts (`export { handleAssetLinksJson };`) car un test (`PwaTwaReadiness.test.tsx`) l'importe directement.

2. **Cercle Familial** — `server/family/familyRoutes.ts`
   - 9 routes : `/api/admin/family/trial-settings`, `/api/family/my-permissions`, `/api/family/trial-info`, `/api/family/trial/start`, `/api/family/invite`, `/api/family/my-invitations`, `/api/family/join`, `/api/family/downgrade-free`, `/api/family/sos-broadcast`.
   - Déplacés avec les 9 handlers : les constantes `FAMILY_*`, et les fonctions `familyIsoNow`, `isFamilyPlanExpired`, `syncFamilyCircleExpiry`, `familyEntry`, `familyAddLog`, `familyInvitedEmails` (confirmé via `deps.py` + `grep` : utilisées uniquement à l'intérieur du bloc 3093-3767, nulle part ailleurs dans server.ts).
   - ⚠️ **Points d'attention importants** — 3 fonctions physiquement voisines du bloc mais **restées dans server.ts**, passées via `deps` (ou pas du tout) :
     - `resolveFamilyPlan` : utilisée en dehors du bloc (lignes 634, 2649, 15252 avant découpage) → reste dans server.ts, passée via `deps`.
     - `secureRandomCode` : repéré par `deps.py` comme « OWN USED OUTSIDE » — utilisée ailleurs (ligne 2912) mais **pas du tout** par les handlers Famille → reste dans server.ts, **pas** passée en deps (inutile).
     - `readLaunchSold` : repéré de la même façon (ligne 622 + export final) — tarification d'avatars, sans rapport avec la Famille, qui se trouvait juste physiquement au milieu du bloc → reste dans server.ts, pas passée en deps.
     - `cleanFamilyText` : utilisée massivement par les handlers Famille **et** par `resolveFamilyPlan` (qui reste dans server.ts) → reste définie dans server.ts, passée via `deps` au module (une seule définition, partagée, pas de duplication).
   - ⚠️ **Test avec import direct des handlers** : `src/__tests__/FamilyCircle.test.ts` importe les 9 fonctions directement depuis `"../../server"` (pas via l'app Express). Comme les handlers sont maintenant des fonctions internes à `registerFamilyRoutes(app, deps)`, j'ai fait retourner cet objet par la fonction, et server.ts fait `export const { handleFamilyXxx, ... } = registerFamilyRoutes(app, {...deps...});` pour que l'import direct du test continue de fonctionner à l'identique.

## Vérifications

- `npx tsc --noEmit` : propre.
- `bash tools/split/verify.sh` : `ROUTES IDENTIQUES (435)`, aucune erreur de syntaxe/résolution de noms, aucun import manquant.
- `identite.py` :
  - assetlinks.json : comparaison manuelle ligne à ligne (fonction complète, 32 lignes) : **0 diff**.
  - Famille — aides (constantes, `familyIsoNow`, `isFamilyPlanExpired`, `syncFamilyCircleExpiry`, `familyEntry`, `familyAddLog`, `familyInvitedEmails`) : comparaison manuelle par sous-bloc contigu (contournant la limite de l'outil sur un bloc non contigu après exclusion de `secureRandomCode`/`cleanFamilyText`/`readLaunchSold`/`resolveFamilyPlan`) : **0 diff** partout.
  - Famille — 9 handlers (corps complet, 500 lignes utiles) : **0 diff**, hormis le retrait attendu du mot `export ` devant `async function` (les handlers sont maintenant des fonctions internes à `registerFamilyRoutes`, exposées via le retour de la fonction plutôt que par `export` direct) et l'ajout du petit bloc de retour `return { handleFamilyXxx, ... }` en fin de fonction.
- `scan.py` a signalé `src/__tests__/AuditFixesDec3.test.ts` (déjà concerné par des concaténations précédentes) sur une chaîne `.userId !== uid` : **faux positif confirmé** — l'assertion concerne un autre fichier (`server/admin/userDossier.ts`, fiche Assistance du Fondateur), sans rapport avec la Famille.
- Comparaison avant/après (`git stash`) sur `FamilyCircle.test.ts` + `AuditFixesDec3.test.ts` : **25 échecs identiques avant/après** (328 réussis sur 353 dans les deux cas) — aucune régression introduite. Les échecs de `FamilyCircle.test.ts` sont dus à l'environnement de test (pas de connexion Firestore/Google Cloud disponible ici), déjà présents avant mon changement.
- Comparaison avant/après sur `PwaTwaReadiness.test.tsx` (test qui importe `handleAssetLinksJson`) : **2 échecs / 2 réussis identiques avant/après**, aucune régression.
- La suite de tests complète (`npx vitest run` sans filtre) dépasse le temps imparti dans cet environnement (connexions réseau vers Firestore refusées) : vérification faite via les fichiers de tests ciblés plutôt que la suite entière, comme pour les lots précédents.

## Fichiers interdits

Aucun touché.

## Branche

Tout reste uniquement sur `claude-a-decoupage`. Jamais poussé sur `main`.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_015tXqWvZkAkdiNER1nUXWvN
