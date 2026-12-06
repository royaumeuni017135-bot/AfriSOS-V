import { sanitizeShowcase, safeImageUrl, visibleItems, DEFAULT_SHOWCASE, MAX_SHOWCASE_ITEMS } from "../config/boutiqueShowcase.ts";
import assert from "node:assert";
assert.deepEqual(sanitizeShowcase(null), DEFAULT_SHOWCASE);
assert.deepEqual(sanitizeShowcase("n'importe quoi").items, []);
assert.equal(safeImageUrl("javascript:alert(1)"), "");
assert.equal(safeImageUrl("http://x.com/a.png"), "");
assert.equal(safeImageUrl("data:image/png;base64,AAA"), "");
assert.equal(safeImageUrl("https://x.com/a.png"), "https://x.com/a.png");
const s = sanitizeShowcase({ bannerTitle: "  Soldes  ", items: [
  { id: "a", title: "Avatar Lion", target: "avatars", imageUrl: "javascript:x", tag: "🔥 Tendance" },
  { id: "b", title: "", target: "style" },
  { id: "c", title: "Piège", target: "inconnu" },
  ...Array.from({ length: 20 }, (_, i) => ({ id: "n" + i, title: "N" + i, target: "offers" }))
] });
assert.equal(s.bannerTitle, "Soldes");
assert.equal(s.items[0].imageUrl, "", "image dangereuse retirée");
assert.ok(!s.items.some((i) => i.title === "Piège" || i.title === ""), "destination inconnue ou titre vide refusés");
assert.equal(s.items.length, MAX_SHOWCASE_ITEMS);
assert.deepEqual(visibleItems(s.items, new Set(["offers"])).every((i) => i.target === "offers"), true);
assert.equal(visibleItems(s.items, new Set(["pack"])).length, 0, "destination fermée : article caché");
console.log("ok");
