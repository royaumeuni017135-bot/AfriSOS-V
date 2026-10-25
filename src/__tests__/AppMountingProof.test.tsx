import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import App from '../App';
import { AndroidPageLayout } from '../components/Navigation/AndroidPageLayout';

describe('Real App & Layout Mount Proof — Proves No ErrorBoundary Crash & No ReferenceError', () => {
  beforeEach(() => {
    cleanup();
  });

  it('1. Mounts App without throwing ReferenceError or crashing into ErrorBoundary', () => {
    render(<App />);
    expect(screen.queryByText(/Oups ! Une erreur est survenue/i)).toBeNull();
    expect(screen.getByLabelText(/Initialisation de la plateforme AfriSOS/i)).toBeDefined();
  });

  it('2. Mounts AndroidPageLayout directly without throwing setCssVarIfChanged ReferenceError', () => {
    render(
      <AndroidPageLayout
        header={<header data-testid="test-header">Header</header>}
        sidebar={<aside data-testid="test-sidebar">Sidebar</aside>}
      >
        <main data-testid="test-main">Main Content</main>
      </AndroidPageLayout>
    );

    expect(screen.getByTestId('android-page-layout')).toBeDefined();
    expect(screen.getByTestId('test-header')).toBeDefined();
    expect(screen.getByTestId('test-sidebar')).toBeDefined();
    expect(screen.getByTestId('test-main')).toBeDefined();
    expect(screen.queryByText(/Oups ! Une erreur est survenue/i)).toBeNull();
  });
});
