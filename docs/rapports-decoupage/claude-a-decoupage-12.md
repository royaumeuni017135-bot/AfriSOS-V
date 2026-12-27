# Rapport de découpage n°12 — claude-a-decoupage

**Demande** : Sylvester a demandé de couper le dernier gros paquet libre identifié après vérification de `main` ET de la branche `chatgpt-travail` (qui avait déjà coupé indépendamment Badges, Contacts, Confiance, Admin Moteur IA et SOS/SMS) — le seul qui restait libre partout : **Stockage / Upload**.

## Bloc extrait — `server/storage/storageRoutes.ts`

5 routes, non contiguës dans server.ts (entrecoupées de modules déjà branchés : SMS/USSD, Téléphone, Support, Compte, Liens sécurisés) :
- `POST /api/proof/create` (preuve horodatée)
- `POST /api/storage/presigned-url` (URL pré-signée d'upload)
- `POST /api/media/optimize` (finalisation vidéo par service séparé)
- `GET /api/storage/verify-object` (diagnostic HeadObject)
- `GET /api/storage/media` (proxy de lecture média privé)

Déplacés avec les routes (confirmé par `deps.py` + `grep` : utilisés uniquement à l'intérieur de ce cluster) :
- `ALLOWED_R2_FOLDERS`, `ALLOWED_R2_MIME_TYPES` (physiquement très loin du cluster, ~1000 lignes avant — déplacés quand même, aucun autre usage ailleurs).
- `requireAuthForUpload`, `uploadRateLimiter` (middlewares, utilisés seulement par ces 3 routes POST).
- `UPLOAD_DAILY_LIMIT_PER_UID`, `uploadDailyUsageStore`, `uploadCurrentDayKey`, `ensureUploadDayFresh`, `resetUploadDailyUsageStore` (quota quotidien d'upload, partagé seulement entre `proof/create` et `presigned-url`).
- `issuedVideoKeys`, `rememberIssuedVideoKey` (clés vidéo émises, partagées seulement entre `presigned-url` et `media/optimize`).

Restés dans server.ts, passés via `deps` : `getAdminDb` (adminDb), `getR2Client` (utilisé largement ailleurs), `authenticateFirebaseRequest`, `rejectIfEmailUnverified`, `assertModuleOperationalForCitizen`, `verifyFounderAuth`, `publicErrorMessage`.

⚠️ **Erreur commise puis corrigée en cours de route** : en supprimant le bloc 6913-7514 d'un seul coup, j'ai failli supprimer par erreur 5 blocs déjà branchés qui se trouvaient physiquement entre mes 5 routes de stockage (`registerSmsUssdRoutes`, `registerPhoneRoutes`, `registerSupportRoutes` + son export `handleSupportMessage`, `registerAccountRoutes`, `registerSignedUrlRoutes`). Détecté immédiatement par `tsc --noEmit` (erreur sur `handleSupportMessage` non trouvé dans un test), corrigé en les remettant exactement à l'identique (texte comparé au commit précédent), juste à côté de mon nouvel appel `registerStorageRoutes`.

## Vérifications

- `npx tsc --noEmit` : propre.
- `bash tools/split/verify.sh` : `ROUTES IDENTIQUES (435)`.
- Comparaison manuelle ligne à ligne (9 sous-blocs, 565 lignes utiles au total) contre le commit précédent : **2 diffs seulement**, les deux attendues (`export ` retiré car les fonctions sont maintenant internes à `registerStorageRoutes`, exposées différemment).
- `scan.py` a signalé 3 fichiers de test (`AuditFixesDec3.test.ts`, `PublicMediaPathNoUid.test.ts`, `CriticalSecurityFixesF1toF4.test.ts`) qui lisaient `server.ts` en texte brut pour vérifier du contenu maintenant déplacé — corrigés en concaténant `server/storage/storageRoutes.ts` à leur lecture.
- Comparaison avant/après (`git stash`) sur ces 3 fichiers : **22 échecs identiques avant/après** (341 réussis sur 363 dans les deux cas) — aucune régression.

## Fichiers interdits

Aucun touché.

## Branche

Tout reste uniquement sur `claude-a-decoupage`. Jamais poussé sur `main`, jamais touché `chatgpt-travail`.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_015tXqWvZkAkdiNER1nUXWvN
