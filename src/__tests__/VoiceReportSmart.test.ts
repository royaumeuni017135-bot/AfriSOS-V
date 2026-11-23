import { describe, it, expect } from 'vitest';
import fs from 'fs';
import { markVoiceReport, consumeVoiceReport } from '../utils/voiceReportFlag';
const rv = fs.readFileSync('src/components/Views/ReportView.tsx', 'utf8');
const mv = fs.readFileSync('src/components/Views/MapView.tsx', 'utf8');
const vb = fs.readFileSync('src/components/VoiceReportButton.tsx', 'utf8');
describe('Micro intelligent', () => {
  it('le drapeau ne sert qu\'une fois', () => {
    expect(consumeVoiceReport()).toBe(false);
    markVoiceReport();
    expect(consumeVoiceReport()).toBe(true);
    expect(consumeVoiceReport()).toBe(false);
  });
  it('la carte marque le texte du micro et le formulaire analyse une fois', () => {
    expect(mv).toContain('markVoiceReport();');
    expect(rv).toContain('consumeVoiceReport()');
    expect(rv).toContain('handleAnalyzeWithAi();');
  });
  it('messages clairs et compte à rebours', () => {
    expect(vb).toContain('Je vous écoute');
    expect(vb).toContain("Je n'ai rien entendu");
  });
});
