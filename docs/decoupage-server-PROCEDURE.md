# Découpage de server.ts — procédure pour les assistants « employés »

**Chef de chantier : Claude de la branche `claude-travail`.** Lui seul fusionne dans `main`.
Les autres assistants travaillent chacun sur LEUR branche, sur LEUR bloc, et signalent quand c'est fini.

## Règles d'or (jamais d'exception)
1. Ne JAMAIS pousser sur `main` ni sur `Production`, ne JAMAIS créer de PR vers `main`, ne JAMAIS fusionner. Seulement `git push origin <ta branche>`.
2. Ne toucher QUE le bloc qui t'est confié. Pas de « petit nettoyage » à côté.
3. Ne jamais toucher : `src/utils/founderMode.ts`, `src/hooks/useFounderMode.ts`, `src/components/founder/FounderModeSwitch.tsx`, les lignes « Mode Fondateur » de `SettingsView.tsx`, `FounderSettingsPanel`, la branche `lovable-travail`, `firestore.rules`.
4. Le code déplacé doit rester IDENTIQUE (même texte, mêmes messages, mêmes routes, même ordre dans le bloc). Seules transformations permises : voir « Transformations ».
5. Ne jamais demander ni écrire de clé secrète, mot de passe ou token. Aucune promesse ni texte visible nouveau pour les citoyens.
6. Ne commite et ne pousse QUE quand `bash tools/split/verify.sh` est propre. Si tu manques de crédit au milieu d'un bloc : ne pousse rien d'inachevé (`git checkout -- .` pour tout annuler) et recommence ce bloc à la session suivante.
7. Ne modifie PAS `src/__tests__/AuditFixesDec3.test.ts` (liste de garde) ni `src/__tests__/ServerSplitSmoke.test.ts` : le chef de chantier les complète à la fusion à partir de ton rapport.
8. Fin de travail : écris un rapport `docs/rapports-decoupage/<ta-branche>-<numero>.md` (modèle en bas), pousse, puis dis à Sylvester « OK, terminé, rapport prêt ».

## Démarrage
```
git fetch origin
git checkout <ta-branche>            # ou : git checkout -b <ta-branche> origin/main
git merge origin/main                # récupère les outils et le dernier main
```
Il faut le paquet `typescript` (local ou global) pour `verify.sh`. S'il manque et que l'installation est impossible, dis-le : le chef de chantier fera les contrôles.

## Recette (un bloc à la fois)
1. **Repérer le bloc** dans `server.ts` (commentaire de section `// ====`) : première et dernière ligne (la dernière est le `});` de la dernière route).
2. **Dépendances** : `python3 tools/split/deps.py <début> <fin>`. Elle liste les noms externes utilisés (`USED`), les noms définis dans le bloc (`OWN`) et ceux de `OWN` encore utilisés ailleurs (`OWN USED OUTSIDE`). Regarde aussi à la main les noms de fonctions appelées dans le bloc (`const x = ...` définis plus haut dans `startServer`, fonctions de module, imports).
3. **Créer le module** `server/<sujet>/<nom>.ts` sur ce modèle (voir `server/community/referral.ts` ou `server/account/accountTrash.ts` comme exemples réels) :
```ts
import type { Express } from "express";
import type express from "express";          // seulement si le bloc écrit express.Request / express.Response
import crypto from "crypto";                 // seulement si le bloc utilise crypto
export interface MonModuleDeps {
  getAdminDb: () => any;                     // adminDb / adminAuth sont des `let` réassignés : toujours des getters
  getAdminAuth: () => any;                   // seulement si utilisé
  authenticateFirebaseRequest: (req: any) => Promise<any>;
  // ... une ligne par dépendance utilisée
}
export function registerMonModuleRoutes(app: Express, deps: MonModuleDeps) {
  // fonctions hissées de server.ts : wrappers paresseux
  const authenticateFirebaseRequest = (...a: any[]): any => (deps.authenticateFirebaseRequest as any)(...a);
  // ... puis le bloc collé tel quel
}
```
4. **Transformations permises** dans le bloc collé :
   - `adminDb` → `deps.getAdminDb()` ; `adminAuth` → `deps.getAdminAuth()`.
   - chemins d'import dynamique `"./src/..."` → `"../../src/..."` (et `"./server/x"` → `"../x"`).
   - les imports statiques nécessaires (crypto, `capBalance` depuis `../wallet/balanceCap`, `publicErrorMessage` depuis `../security/publicError`…) en tête du module.
   - Si une fonction/valeur définie DANS le bloc est utilisée ailleurs dans `server.ts` : la fonction renvoie `return { nom }` et server.ts fait `const { nom } = registerMonModuleRoutes(...)` (exemples : `registerStyleShopRoutes`, `registerCommunicationsRoutes`).
   - Une valeur directe (non fonction) passée en dépendance doit être définie AVANT l'appel dans `server.ts` (sinon erreur d'initialisation).
5. **Dans server.ts** : remplacer le bloc par l'appel `registerMonModuleRoutes(app, { getAdminDb: () => adminDb, getAdminAuth: () => adminAuth, ... });` à la MÊME place, et ajouter UNE ligne d'import (une fonction par ligne, guillemets doubles, point-virgule, ex. `import { registerMonModuleRoutes } from "./server/<sujet>/<nom>";`) à l'emplacement imposé par le chef de chantier (voir ta consigne), pour éviter les conflits.
6. **Identité** : `python3 tools/split/identite.py <début> <fin> server/<sujet>/<nom>.ts` doit afficher `DIFFERENCES : 0` ou seulement l'accolade finale (lancer AVANT de modifier server.ts, ou sur la version du dernier commit : le script lit `HEAD:server.ts`).
7. **Vérification** : `bash tools/split/verify.sh` → syntaxe 0 partout, aucun nom introuvable (hors 2 `setImmediate`), « ROUTES IDENTIQUES (435) », aucun « IMPORT MANQUANT ». Mets à jour `tools/split/routes-baseline.txt` UNIQUEMENT si tu ajoutes un fichier-module contenant des routes déjà comptées ailleurs (en général rien à changer : les routes sont comptées dans server.ts + tous les modules).
8. **Tests** (ils lisent le texte de `server.ts`, qui a changé) : `python3 tools/split/scan.py` liste les textes présents dans l'ancien server.ts, absents du nouveau, et cherchés par un test. Pour chaque test listé : remplace `read('server.ts')` par `read('server.ts') + read('server/<sujet>/<nom>.ts')` (adapter à la façon dont le test lit le fichier), vérifie que les repères `indexOf/slice` restent dans le bon ordre, et que les `not.toMatch` lisent aussi le module. Ne cherche pas à « corriger » d'autres tests.
9. **Relecture** : relis ton diff en entier (`git diff`) comme si c'était quelqu'un d'autre. Cherche : un import oublié, une ligne restée dans server.ts ou partie ailleurs, un nom utilisé mais jamais défini, un ordre de routes changé.
10. **Commit + push sur ta branche** (message clair, ex. « Découpage server.ts : <nom du bloc> »). Les tests ne peuvent généralement pas être lancés ici (pas de node_modules) : dis-le dans le rapport.

## Modèle de rapport (`docs/rapports-decoupage/<ta-branche>-<numero>.md`)
```
# Rapport <branche> n°<numero>
- Bloc déplacé : <titre du commentaire de section>, lignes <début>-<fin> de server.ts (avant)
- Module créé : server/<sujet>/<nom>.ts
- Fonction : registerMonModuleRoutes(app, deps) — renvoie : <rien | { noms }>
- Routes (méthode + chemin) : ...
- Dépendances passées : ...
- Ligne d'import ajoutée dans server.ts : ...
- Tests modifiés : <liste> (ce que tu as changé)
- Résultat verify.sh : syntaxe OK / noms OK / routes identiques (435) / imports OK
- Résultat identite.py : DIFFERENCES : <n>
- Points d'attention : ...
```
