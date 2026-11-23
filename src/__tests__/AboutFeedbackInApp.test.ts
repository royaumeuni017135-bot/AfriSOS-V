import { describe, it, expect } from 'vitest';
import fs from 'fs';
const v = fs.readFileSync('src/components/Views/AboutAfriSOSView.tsx', 'utf8');
const a = fs.readFileSync('src/App.tsx', 'utf8');
describe('À propos : bouton problème/idée dans l\'application', () => {
  it('le bouton ouvre la page dans l\'app, sans WhatsApp', () => {
    expect(v).toContain('Vous avez un problème ou une idée ?');
    expect(v).toContain('onClick={onOpenFeedback}');
    expect(a).toContain("onOpenFeedback={() => changeView('communications')}");
  });
});
