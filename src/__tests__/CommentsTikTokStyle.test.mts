import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const ui = readFileSync('src/components/publications/CommentsBottomSheet.tsx','utf8');
const rules = readFileSync('firestore.rules','utf8');
const svc = readFileSync('src/services/PublicationService.ts','utf8');
for (const id of ['comment-reply-btn','comment-like-btn','comment-more-btn','comment-pin-btn','comment-delete-btn','comment-reply-banner','comment-pinned-badge','comment-action-menu'])
  assert.ok(ui.includes(id), id);
assert.match(ui, /onTouchStart=\{\(\) => startLongPress/);
assert.match(ui, /if \(!publication \|\| !db \|\| !isFounderUser\) return;/); // épingler = fondateur seulement
assert.match(ui, /replyTo\?\.id \|\| null/);
assert.match(svc, /parentId\?: string \| null/);
assert.match(rules, /hasOnly\(\['likedBy', 'likesCount'\]\)/);
assert.match(rules, /hasAny\(\['pinned', 'pinnedAt', 'likedBy', 'likesCount'\]\)/);
console.log('ok');
