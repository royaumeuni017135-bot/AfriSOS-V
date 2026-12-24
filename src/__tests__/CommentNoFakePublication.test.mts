import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const s = readFileSync('src/repositories/PublicationRepository.ts','utf8');
assert.doesNotMatch(s,/Signalement \/ Publication/);
assert.match(s,/if \(!pub\) return;/);
console.log('ok');
