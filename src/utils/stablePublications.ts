import type { CitizenPublication } from '../types';

function sameValue(a: any, b: any): boolean {
  if (Object.is(a, b)) return true;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch {
      return false;
    }
  }
  return false;
}

export function isSamePublication(a: CitizenPublication, b: CitizenPublication): boolean {
  if (a === b) return true;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => sameValue((a as any)[k], (b as any)[k]));
}

export function reuseUnchangedPublications(
  prev: CitizenPublication[],
  next: CitizenPublication[]
): CitizenPublication[] {
  const prevMap = new Map(prev.map((p) => [p.id, p]));
  let allSame = prev.length === next.length;
  const result = next.map((n, i) => {
    const old = prevMap.get(n.id);
    if (old && isSamePublication(old, n)) {
      if (prev[i] !== old) allSame = false;
      return old;
    }
    allSame = false;
    return n;
  });
  return allSame ? prev : result;
}
