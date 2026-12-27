# Rapport claude-a-decoupage n°3

⚠️ Bloc choisi de ma propre initiative (le chef de chantier n'avait pas donné de consigne pour ce lot, il était hors crédit) : j'ai pris un petit bloc simple et autonome pour avancer sans risque. À valider par le chef au retour.

- Bloc déplacé : « SERVER ROUTES FOR INTEGRITY ENFORCEMENT », lignes 17690-17904 de server.ts (avant, sur le commit précédent `b2307bb`)
- Module créé : `server/integrity/integrityRoutes.ts`
- Fonction : `registerIntegrityRoutes(app, deps)` — renvoie : rien (aucun nom de ce bloc n'est utilisé ailleurs dans server.ts, confirmé par `deps.py` + grep manuel, aucune déclaration `OWN` dans ce bloc)
- Routes (méthode + chemin) :
  - `POST /api/publications/:id/report`
  - `POST /api/alerts/:id/acknowledge`
  - `POST /api/alerts/:id/doubt`
- Dépendances passées (`IntegrityRoutesDeps`) :
  - `getAdminDb: () => adminDb`
  - `authenticateFirebaseRequest`
  - `rejectIfEmailUnverified`
  - `assertModuleOperationalForCitizen`
  - Aucun import statique externe nécessaire (pas de crypto, FieldValue, etc. dans ce bloc)
- Ligne d'import ajoutée dans server.ts : `import { registerIntegrityRoutes } from "./server/integrity/integrityRoutes";` juste après `import { registerVerificationRoutes } from "./server/verification/verificationRoutes";` (suite logique des imports de découpage, aucun emplacement imposé n'ayant été donné pour ce lot)
- Imports nettoyés dans server.ts : aucun (ce bloc n'utilisait que des noms encore utilisés largement ailleurs — `adminDb`, `authenticateFirebaseRequest`, etc.)
- Tests modifiés : aucun. `python3 tools/split/scan.py` ne signale rien (« scan fin »)
- Résultat verify.sh : syntaxe OK / noms OK (aucun avertissement hors les 2 `setImmediate` attendus) / routes identiques (435) / imports OK
- Résultat identite.py : `DIFFERENCES : 1` (uniquement l'accolade finale `}`, conforme au précédent)
- Tests exécutés (`npx vitest run`) : `AuditFixesDec3.test.ts` + `ServerSplitSmoke.test.ts` (fichiers non modifiés) → 24 échecs identiques avant/après, 352 tests passent dans les deux cas — aucun nouvel échec introduit.
- Points d'attention :
  - J'ai volontairement choisi un bloc petit et à très faible risque (3 routes, zéro dépendance complexe, zéro nom partagé) plutôt qu'un bloc plus gros (ex: « COMMUNAUTÉ DE CONFIANCE » ligne ~18102, beaucoup plus volumineux et avec des fonctions `gate*` partagées — pas touché) ou le bloc « SERVER ROUTES FOR ACCOUNT TRASH & DELETION » (ligne ~17906, qui ne contient en fait que des fonctions utilitaires déjà consommées comme deps par le module déjà existant `registerAccountTrashRoutes` — pas de routes propres, donc pas un bon candidat d'extraction isolée).
  - Fichiers interdits (`founderMode.ts`, `useFounderMode.ts`, `FounderModeSwitch.tsx`) et tests interdits (`AuditFixesDec3.test.ts`, `ServerSplitSmoke.test.ts`) non touchés.
  - Aucun push vers `main`, aucune PR, aucune fusion — uniquement `git push origin claude-a-decoupage`.
