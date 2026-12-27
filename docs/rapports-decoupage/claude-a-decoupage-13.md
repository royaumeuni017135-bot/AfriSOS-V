# Rapport de découpage n°13 — claude-a-decoupage

**Demande** : Sylvester a validé les 2 derniers petits paquets restants après le dernier inventaire complet (main + chatgpt-travail) — "Ok Coupe les encore seulement sur ta branche uniquement".

## Blocs extraits

1. **`/api/admin/versions/publish`** — `server/admin/versionsPublishRoutes.ts`
   - Route Fondateur unique (publication de version d'un composant, synchro `publicConfig/appVersion`, historique, audit).
   - Deps : `getAdminDb`, `verifyFounderAuth`, `publicErrorMessage`, `founderEmailFallback` (la constante `FOUNDER_EMAIL`, utilisée largement ailleurs dans server.ts — reste dans server.ts, passée via deps).

2. **`/api/profile/ensure` + `/api/identity/ensure-public-pseudo`** — `server/profile/profileEnsureRoutes.ts`
   - 2 routes + leurs 2 fonctions aides exclusives, déplacées **telles quelles** (fonctions pures, aucune dépendance à server.ts) :
     - `SKELETON_PROFILE_CORE_FIELDS` + `executeEnsureUserProfile`
     - `executeEnsurePublicPseudo` (importe directement `generateStablePublicPseudo`/`generateRandomCitizenPseudo` depuis `src/utils/publicIdentity`, comme le faisait server.ts).
   - `executeEnsurePublicId` **reste dans server.ts** (utilisé ailleurs, notamment par `registerFounderBackfillRoutes`), passé via `deps` au module.
   - ⚠️ Comme `executeEnsureUserProfile` et `executeEnsurePublicPseudo` sont importés directement par des tests (`import { executeEnsureUserProfile, executeEnsurePublicPseudo } from '../../server'`), server.ts les **ré-exporte** (`export { executeEnsureUserProfile, executeEnsurePublicPseudo };`) après les avoir importés du nouveau module, pour que ces imports continuent de fonctionner à l'identique.

## Vérifications

- `npx tsc --noEmit` : propre.
- `bash tools/split/verify.sh` : `ROUTES IDENTIQUES (435)`.
- Comparaison ligne à ligne (`difflib`) contre le commit précédent :
  - `versionsPublishRoutes.ts` : seules différences = l'en-tête/imports ajoutés, le shim `const adminDb = deps.getAdminDb();` (remplace `adminDb` partout, motif déjà toléré dans les lots précédents) et l'accolade finale — **aucune différence de contenu réel**.
  - `profileEnsureRoutes.ts` (fonctions aides) : **0 diff**, copie exacte.
- `scan.py` a signalé `src/__tests__/PublicIdStep1.test.ts` (cherchait `executeEnsurePublicId(adminDb, authUser.uid)` dans server.ts en texte brut) — corrigé en concaténant aussi `server/profile/profileEnsureRoutes.ts` à sa lecture.
- Comparaison avant/après (`git stash`) sur `PublicIdStep1.test.ts`, `ProfileSovereigntyIntegration.test.ts`, `PersonalProfileAvatarPriority.test.tsx` : **1 échec identique avant/après** (21 réussis sur 22 dans les deux cas, échec dû à l'absence de connexion Google Cloud dans cet environnement de test, sans rapport avec ce découpage) — aucune régression.

## Fichiers interdits

Aucun touché.

## Branche

Tout reste uniquement sur `claude-a-decoupage`. Jamais poussé sur `main`.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_015tXqWvZkAkdiNER1nUXWvN
