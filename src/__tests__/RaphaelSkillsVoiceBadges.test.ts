import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('Publication photo accueil via la file', () => {
  it('utilise photosToUpload', () => {
    expect(read('src/components/Views/HomeView.tsx')).toContain('photosToUpload');
  });
});
