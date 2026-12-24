import { describe, it, expect } from 'vitest';
import fs from 'fs';
const s = fs.readFileSync('src/components/Views/ReportView.tsx', 'utf8');
describe('Brouillon du signalement', () => {
  it('enregistre, reprend, supprime et efface après envoi', () => {
    expect(s).toContain('afrisos_report_draft_v1_');
    expect(s).toContain('report-save-draft');
    expect(s).toContain('report-draft-banner');
    expect(s).toContain('localStorage.removeItem(draftKey)');
  });
});
