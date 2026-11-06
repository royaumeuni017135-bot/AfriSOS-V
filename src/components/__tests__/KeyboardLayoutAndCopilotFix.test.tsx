import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { render } from '@testing-library/react';
import fs from 'fs';
import path from 'path';

describe('Chantier A & Chantier B — Keyboard Layout & Raphaël Chat Fixes', () => {
  describe('Chantier A — Chat de Raphaël (CopilotView.tsx)', () => {
    it('ne contient plus de div vide de hauteur keyboardInset après messagesEndRef', () => {
      const copilotFilePath = path.resolve(__dirname, '../Views/CopilotView.tsx');
      const fileContent = fs.readFileSync(copilotFilePath, 'utf-8');

      // Vérifier que le div vide <div style={{ height: `${keyboardInset}px` }} className="shrink-0" /> a été supprimé
      expect(fileContent).not.toContain('style={{ height: `${keyboardInset}px` }}');
    });

    it('utilise scrollIntoView avec block: "end" dans scrollToBottom', () => {
      const copilotFilePath = path.resolve(__dirname, '../Views/CopilotView.tsx');
      const fileContent = fs.readFileSync(copilotFilePath, 'utf-8');

      expect(fileContent).toContain("messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })");
    });
  });

  describe('Chantier B — Règle CSS & Auto-scroll des champs au focus', () => {
    it('index.css contient la règle CSS ciblant html[data-keyboard-open="true"] pour les fenêtres plein écran avec champs', () => {
      const cssFilePath = path.resolve(__dirname, '../../index.css');
      const cssContent = fs.readFileSync(cssFilePath, 'utf-8');

      expect(cssContent).toContain('html[data-keyboard-open="true"]');
      expect(cssContent).toContain(':has(input, textarea)');
      expect(cssContent).toContain('bottom: var(--afrisos-keyboard-h, 0px) !important');
    });

    it('useKeyboardInset.ts déclenche scrollIntoView({ block: "center", behavior: "smooth" }) au focus', () => {
      const hookFilePath = path.resolve(__dirname, '../../hooks/useKeyboardInset.ts');
      const hookContent = fs.readFileSync(hookFilePath, 'utf-8');

      expect(hookContent).toContain("scrollIntoView({ block: 'center', behavior: 'smooth' })");
      expect(hookContent).toContain('setTimeout(scrollToActiveInputCenter, 250)');
      expect(hookContent).toContain('setTimeout(scrollToActiveInputCenter, 500)');
    });
  });
});
