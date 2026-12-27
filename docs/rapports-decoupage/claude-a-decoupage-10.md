# Rapport de découpage n°10 — claude-a-decoupage

**Demande** : Sylvester a demandé les 3 « petits paquets simples » proposés après l'inventaire de ce qui restait dans server.ts sur `main` ; validé par "Fait les petits paquets simple là".

## Blocs extraits (3 paquets, 3 fichiers)

1. **Alertes proactives & lieux surveillés** — `server/workers/proactiveAndWatchedAlerts.ts`
   - `POST /api/admin/workers/trigger-proactive-alerts`
   - `POST /api/incidents/notify-watched-places`
   - Deps : `getAdminDb`, `verifyFounderAuth`, `publicErrorMessage`, `authenticateFirebaseRequest`, `rejectIfEmailUnverified`, `getFounderUids`, `getVapidKeys` (⚠️ passé en fonction, pas en valeur directe : `vapidKeys` est déclaré plus bas dans server.ts, une valeur directe provoquait une erreur TypeScript "used before its declaration" — corrigé avec un getter `() => vapidKeys`, comme `getAdminDb`), `notifyWatchedRateLimitStore` (Map partagée, passée par référence).
   - Import statique redone : `evaluateProactiveAlerts`, `notifyWatchedPlacesForIncident` depuis `../workers/proactiveAlertWorker` ; `FieldValue` depuis `firebase-admin/firestore`.

2. **Mot de passe (auth)** — `server/auth/passwordStepRoutes.ts`
   - `POST /api/auth/password-step`, `GET /api/auth/password-prefs`, `POST /api/auth/password-prefs`
   - ⚠️ **Point d'attention important** : ces routes partagent des caches (`passwordStepCache`, `passwordProviderCache`, `passwordPrefsCache`) et des fonctions (`getPasswordPrefs`, `googleSessionPasswordStepOk`) avec `authenticateFirebaseRequest` — la fonction centrale d'authentification utilisée par TOUTE l'application. Ces caches/fonctions restent dans `server.ts` (ils ne bougent pas) et sont passés au module via `deps`, comme d'habitude pour les dépendances partagées.
   - Première version avait des `const adminAuth = deps.getAdminAuth();` hoistés en tête de chaque route (pattern interdit, déjà appris à la tâche n°1) — repéré par `identite.py` (36 diffs au lieu de l'attendu), corrigé en inlinant `deps.getAdminAuth()`/`deps.getAdminDb()` partout. Diff final : 7 (attendu).

3. **SMS Fondateur (statut, interrupteur citoyens, plan de secours)** — `server/founder/founderSmsStatusAndPlan.ts`
   - `GET /api/founder/sms-status`, `POST /api/founder/sms-server-enabled`, `POST /api/founder/sms-plan`
   - ⚠️ Ces 3 routes n'étaient **pas contiguës** dans server.ts : les appels `registerFounderSettingsRoutes(...)` et `registerFounderDeviceRoutes(...)` (déjà des modules à part, non touchés) étaient intercalés entre `sms-server-enabled` et `sms-plan`. J'ai donc coupé en 2 morceaux séparés dans server.ts mais regroupés dans un seul fichier/une seule fonction d'enregistrement, et laissé les deux appels `registerFounderSettingsRoutes`/`registerFounderDeviceRoutes` exactement à leur place.
   - `smsPlanCache` est un `let` module-scope (pas une Map) : passé via un setter dédié `invalidateSmsPlanCache: () => { smsPlanCache = null; }` plutôt que par référence directe (impossible pour un `let` primitif).

## Vérifications

- `npx tsc --noEmit` : propre après corrections (1 erreur TDZ sur `vapidKeys` corrigée en cours de route, voir ci-dessus).
- `bash tools/split/verify.sh` : `ROUTES IDENTIQUES (435)`, aucune erreur de syntaxe/résolution de noms, aucun import manquant.
- `identite.py` sur chacun des 3 blocs : diffs tous expliqués (vois détails ci-dessus pour le mot de passe ; pour les alertes proactives et le SMS, les diffs restants sont uniquement le préfixe `deps.` sur les Maps partagées + les accolades finales).
- `scan.py` a signalé `src/__tests__/FounderSmsCitizensSwitch.test.ts` (test non interdit) : corrigé en ajoutant `+ fs.readFileSync('server/founder/founderSmsStatusAndPlan.ts', 'utf8')` à sa lecture de `server.ts`.
- Comparaison avant/après (`AuditFixesDec3.test.ts` + `ServerSplitSmoke.test.ts`, via `git stash`) : **23 échecs identiques avant/après**, aucune régression introduite par ces 3 lots. `FounderSmsCitizensSwitch.test.ts` passe intégralement après correction.

## Fichiers interdits

Aucun touché.

## Branche

Tout reste uniquement sur `claude-a-decoupage`. Jamais poussé sur `main`.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_015tXqWvZkAkdiNER1nUXWvN
