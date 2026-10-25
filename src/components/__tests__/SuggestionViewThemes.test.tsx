import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SuggestionView } from '../Views/SuggestionView';
import { BugReportView } from '../Views/BugReportView';
import { CommunicationsView } from '../Views/CommunicationsView';

// Mock AuthContext
const mockTriggerAuthRequiredModal = vi.fn();
let mockUser: any = {
  id: 'test_user_id',
  name: 'Citoyen Testeur',
  email: 'citoyen@afrisos.org'
};
let mockIsGuest = false;

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    isGuest: mockIsGuest,
    triggerAuthRequiredModal: mockTriggerAuthRequiredModal,
  })
}));

// Mock repositories
vi.mock('../../repositories/UserFeedbackRepository', () => ({
  UserFeedbackRepository: {
    createSuggestion: vi.fn().mockResolvedValue({ id: 'SUGG-12345' }),
    createBugReport: vi.fn().mockResolvedValue({ id: 'BUG-12345' }),
  }
}));

// Mock Contact Config Service
vi.mock('../../services/contactConfigService', () => ({
  subscribeToContactSettings: (cb: any) => {
    cb({
      whatsapp: '+2250102030405',
      supportHours: '8h - 20h',
      availabilityMode: 'ONLINE'
    });
    return () => {};
  }
}));

describe('SuggestionView & Communications & Alertes - Theme & Layout Fixes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser = {
      id: 'test_user_id',
      name: 'Citoyen Testeur',
      email: 'citoyen@afrisos.org'
    };
    mockIsGuest = false;
  });

  it('renders SuggestionView with PageHeader, correct title, and consistent container classes', () => {
    const onBack = vi.fn();
    const { container } = render(<SuggestionView onBack={onBack} />);

    // Header has the title
    expect(screen.getByText('Faire une suggestion')).toBeDefined();
    expect(screen.getByText('Partagez vos idées pour améliorer le réseau AfriSOS')).toBeDefined();

    // Container has unified AfriSOS dual-theme classes (dark-first, light modifier)
    const rootDiv = container.firstElementChild as HTMLElement;
    expect(rootDiv.className).toContain('bg-[#050505]');
    expect(rootDiv.className).toContain('light:bg-[#FBF9F4]');
    expect(rootDiv.className).toContain('text-white');
    expect(rootDiv.className).toContain('light:text-[#171513]');

    // Back button in PageHeader is functional
    const backBtn = screen.getByRole('button', { name: /retour/i });
    expect(backBtn).toBeDefined();
    fireEvent.click(backBtn);
    expect(onBack).toHaveBeenCalled();
  });

  it('renders form controls with visible dual-theme background, borders, and text', () => {
    render(<SuggestionView onBack={vi.fn()} />);

    // Category select
    const select = screen.getByRole('combobox');
    expect(select).toBeDefined();
    expect(select.className).toContain('bg-[#111114]');
    expect(select.className).toContain('light:bg-[#FFFFFF]');
    expect(select.className).toContain('text-white');
    expect(select.className).toContain('light:text-[#171513]');

    // Priority buttons
    expect(screen.getByText('Confort')).toBeDefined();
    expect(screen.getByText('Utile')).toBeDefined();
    expect(screen.getByText('Prioritaire')).toBeDefined();

    // Textarea for description
    const textarea = screen.getByPlaceholderText(/ajouter un filtre/i);
    expect(textarea).toBeDefined();
    expect(textarea.className).toContain('bg-[#111114]');
    expect(textarea.className).toContain('light:bg-[#FFFFFF]');
    expect(textarea.className).toContain('text-white');
    expect(textarea.className).toContain('light:text-[#171513]');

    // Submit button
    const submitBtn = screen.getByRole('button', { name: /transmettre la suggestion/i });
    expect(submitBtn).toBeDefined();
    expect(submitBtn.className).toContain('bg-[#D4AF37]');
  });

  it('handles unauthenticated state cleanly with login CTA', () => {
    mockUser = null;
    mockIsGuest = true;

    render(<SuggestionView onBack={vi.fn()} />);

    expect(screen.getByText(/connectez-vous pour envoyer votre retour/i)).toBeDefined();
    const loginBtn = screen.getByRole('button', { name: /se connecter/i });
    expect(loginBtn).toBeDefined();
    fireEvent.click(loginBtn);
    expect(mockTriggerAuthRequiredModal).toHaveBeenCalled();
  });

  it('verifies BugReportView is also harmonized with PageHeader and dual-theme tokens', () => {
    const onBack = vi.fn();
    const { container } = render(<BugReportView onBack={onBack} />);

    expect(screen.getByText('Signaler un bug')).toBeDefined();
    expect(screen.getByText('Aidez-nous à corriger les anomalies techniques')).toBeDefined();

    const rootDiv = container.firstElementChild as HTMLElement;
    expect(rootDiv.className).toContain('bg-[#050505]');
    expect(rootDiv.className).toContain('light:bg-[#FBF9F4]');
    expect(rootDiv.className).toContain('text-white');
    expect(rootDiv.className).toContain('light:text-[#171513]');
  });

  it('verifies CommunicationsView quick action buttons trigger navigation callbacks', () => {
    const onBack = vi.fn();
    const onOpenBugReport = vi.fn();
    const onOpenSuggestion = vi.fn();

    render(
      <CommunicationsView 
        onBack={onBack}
        onOpenBugReport={onOpenBugReport}
        onOpenSuggestion={onOpenSuggestion}
      />
    );

    // Header exists
    expect(screen.getByText('Communication & Alertes')).toBeDefined();

    // Suggestion button is clickable
    const suggestionBtn = screen.getByRole('button', { name: /suggestion/i });
    fireEvent.click(suggestionBtn);
    expect(onOpenSuggestion).toHaveBeenCalledTimes(1);

    // Bug report button is clickable
    const bugBtn = screen.getByRole('button', { name: /signaler un bug/i });
    fireEvent.click(bugBtn);
    expect(onOpenBugReport).toHaveBeenCalledTimes(1);
  });
});
