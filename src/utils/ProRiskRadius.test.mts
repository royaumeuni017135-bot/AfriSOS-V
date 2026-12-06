import assert from 'node:assert/strict';
import { distanceKm, withinRadiusOfAny } from './proRiskRadius.ts';
const abidjan = { lat: 5.3484, lng: -4.0197 };
const near = { lat: 5.36, lng: -4.01 };      // ~1,6 km
const bouake = { lat: 7.69, lng: -5.03 };    // ~280 km
assert.ok(distanceKm(abidjan, near) < 3);
assert.ok(distanceKm(abidjan, bouake) > 250);
const items = [{ id: 'a', location: near }, { id: 'b', location: bouake }, { id: 'c', location: null }];
assert.deepEqual(withinRadiusOfAny(items, [abidjan], 10).map((i) => i.id), ['a']);
assert.deepEqual(withinRadiusOfAny(items, [abidjan], 500).map((i) => i.id), ['a', 'b']);
assert.deepEqual(withinRadiusOfAny(items, [], 500), []);
assert.deepEqual(withinRadiusOfAny(items, [abidjan], 0), []);
console.log('ok');
