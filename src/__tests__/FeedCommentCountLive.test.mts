import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const s = readFileSync('src/components/shared/FeedCard.tsx','utf8');
assert.match(s,/import \{ useCommentCount \}/);
assert.match(s,/const commentsCount = useCommentCount\(pub\.id/);
console.log('ok');
