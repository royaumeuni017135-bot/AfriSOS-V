# Rapport de découpage n°9 — claude-a-decoupage

**Demande** : Sylvester a demandé un découpage rapide supplémentaire après la tâche n°8 ; j'ai proposé ce lot, il l'a validé ("Ok Vas-y").

## Bloc extrait

Lignes réelles de `server.ts` (avant ce lot, après fusion de `origin/main`) : **16082 à 16592** (511 lignes), juste après le bloc des emails d'auth (lot n°8).

Deux routes, contiguës, sous les commentaires numérotés "3c." et "4." :
1. `POST /api/avatars/equip` — équiper/déséquiper un cosmétique d'avatar (cadre, aura, accessoire, avatar).
2. `POST /api/wallet/tokens/buy` — conversion/achat de jetons cosmétiques avec le solde du Wallet (transaction Firestore atomique, idempotence, promo une seule fois par personne).

## Fichier créé

`server/avatars/avatarEquip.ts`, export `registerAvatarEquipRoutes(app, deps)`.

**Deps** : `getAdminDb`, `authenticateFirebaseRequest`, `rejectIfEmailUnverified`, `verifyFounderAuth`, `publicErrorMessage`, `assertModuleOperationalForCitizen`, `getEffectivePrice` (définie dans server.ts, passée via deps), `createReceiptAndSend` (constante top-level de server.ts issue de `createReceiptHelpers(...)`, passée via deps — **non détectée par `tools/split/deps.py`**, ajoutée après vérification manuelle du bloc).

**Import statique redone** : `capBalance` depuis `../wallet/balanceCap` (déjà importé dans server.ts aussi, toujours utilisé ailleurs).

**Chemin d'import dynamique corrigé** : `"./src/config/avatarShop"` → `"../../src/config/avatarShop"` (toléré automatiquement par `identite.py`).

## Point d'attention important

`tools/split/deps.py` n'a **pas** signalé `createReceiptAndSend` comme dépendance externe alors que le bloc l'utilise (`void createReceiptAndSend({...})`). Je l'ai repéré en relisant le bloc ligne par ligne avant d'écrire le module, et je l'ai ajouté manuellement aux deps. À vérifier par le chef : possible angle mort de l'outil sur les appels précédés de `void`.

## Vérifications

- `npx tsc --noEmit` : aucune erreur.
- `python3 tools/split/identite.py 16082 16592 server/avatars/avatarEquip.ts HEAD` : **3 différences**, toutes attendues — l'annotation de type explicite `(transaction: any)` ajoutée pour TypeScript (2 lignes, le callback `runTransaction` n'a plus de contexte de type implicite hors server.ts) + l'accolade finale.
- `bash tools/split/verify.sh` : syntaxe propre, `ROUTES IDENTIQUES (435)`, aucun import manquant.
- `tools/split/scan.py` a signalé :
  - `src/__tests__/AuditFixesDec3.test.ts` (test non interdit) : corrigé en ajoutant `+ fs.readFileSync('server/avatars/avatarEquip.ts', 'utf8')` à la lecture de `server.ts` dans le test "le serveur refuse un 2e achat et marque la promo utilisée" (lignes ~1336-1341).
  - `src/__tests__/PlafondSoldeSecret.test.ts` : faux positif confirmé — les assertions portent sur d'autres usages de `capBalance(` (wheel/saspay), pas sur celui déplacé ; test passe sans modification.
- Comparaison avant/après (`AuditFixesDec3.test.ts` + `ServerSplitSmoke.test.ts` + `PlafondSoldeSecret.test.ts`) : 23 échecs identiques avant/après (baseline connue, fichiers interdits possédés par le chef), aucune régression introduite par ce lot.

## Fichiers interdits

Aucun touché.

## Branche

Reste uniquement sur `claude-a-decoupage`. Jamais poussé sur `main`.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_015tXqWvZkAkdiNER1nUXWvN

> Note (fusion) : la route `/api/wallet/tokens/buy` avait déjà été déplacée par Gemini #2 dans `server/wallet/walletRoutes.ts`. Le module de ce lot ne garde donc que `/api/avatars/equip` (fichier `server/avatars/avatarEquip.ts`).
