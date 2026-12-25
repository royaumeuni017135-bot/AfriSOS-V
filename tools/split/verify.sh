#!/bin/bash
# Contrôle de sécurité du découpage de server.ts. À lancer depuis la racine du dépôt : bash tools/split/verify.sh
# Nécessite le paquet "typescript" (local ou global).
cd "$(git rev-parse --show-toplevel)"
export NODE_PATH="$(npm root -g):$(pwd)/node_modules"
MODS=$(grep -rl "app\.\(get\|post\|put\|delete\|patch\|use\)(\|register[A-Z]\|create[A-Z]" server --include=*.ts 2>/dev/null | grep -v "\.test\.ts" | sort | tr '\n' ' ')
echo "== syntaxe (chaque ligne doit finir par 0)"; node tools/split/chk.cjs server.ts $MODS | grep -v " 0$"
echo "== noms introuvables (attendu : 2 avertissements setImmediate, rien d'autre)"; node tools/split/sem.cjs server.ts $MODS | grep -v setImmediate
echo "== globaux Node sans import (crypto : sans import, ce serait le crypto du navigateur, sans createHash)"
for f in $MODS; do if grep -q "\bcrypto\.\(createHash\|randomBytes\|createHmac\|timingSafeEqual\|randomUUID\|randomInt\|createCipheriv\|createDecipheriv\|scrypt\|pbkdf2\)" $f && ! grep -q "import.*\bcrypto\b.*from\|import \* as crypto" $f; then echo "CRYPTO NON IMPORTÉ: $f"; fi; done
echo "== routes avant/après"
(grep -o 'app\.\(get\|post\|put\|delete\|patch\|use\)([^,)]*' server.ts; for m in $MODS; do grep -o 'app\.\(get\|post\|put\|delete\|patch\|use\)([^,)]*' $m; done) | sort > /tmp/routes-now.txt
diff tools/split/routes-baseline.txt /tmp/routes-now.txt && echo "ROUTES IDENTIQUES ($(wc -l < tools/split/routes-baseline.txt))"
echo "== modules branchés importés"
for f in $(grep -o "\b\(register[A-Z][A-Za-z]*\|createReceiptHelpers\)(" server.ts | tr -d '(' | sort -u); do grep -q "import.*\b$f\b\|^  $f,\?$\|^function $f\b\|^async function $f\b" server.ts || echo "IMPORT MANQUANT: $f"; done; echo fin
