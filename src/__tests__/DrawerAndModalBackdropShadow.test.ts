import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Effet InDesign : floutage doux et voile sombre léger sur menu latéral et pop-ups', () => {
  it('applique un déversement d’ombre légère et un floutage doux sur le fond du menu latéral et des pop-ups', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../index.css'), 'utf8');
    const drawer = fs.readFileSync(path.resolve(__dirname, '../components/Navigation/LeftDrawer.tsx'), 'utf8');

    expect(drawer).toContain('drawer-backdrop fixed inset-0 bg-black/45');
    expect(drawer).toContain('shadow-[14px_0_44px_rgba(0,0,0,0.48)]');

    expect(css).not.toContain('rgba(0, 0, 0, 0.9)');
    expect(css).toContain('.fixed.inset-0.drawer-backdrop');
    expect(css).toContain('backdrop-filter: blur(5px) !important;');
    expect(css).toContain('rgba(0, 0, 0, 0.44)');
    expect(css).toContain('rgba(15, 14, 12, 0.34)');
  });
});
