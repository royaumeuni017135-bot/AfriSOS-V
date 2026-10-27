import { describe, test, expect, vi } from "vitest";
import { executeRegisteredCopilotAction } from "../copilotActions";

describe("Correspondance des Anciennes Actions Raphaël vers le Registre Fermé Lot A", () => {
  const options = {
    isModuleAvailable: () => true
  };

  test("1. TRIGGER_SOS -> Mappé sur OPEN_SOS_MODAL (ouvre la fenêtre SOS, aucun envoi automatique)", () => {
    const onOpenSOSModal = vi.fn();
    const result = executeRegisteredCopilotAction(
      { actionType: "TRIGGER_SOS" },
      {
        onSelectTheme: vi.fn(),
        onNavigateTab: vi.fn(),
        onNavigateView: vi.fn(),
        onPrefillReportDraft: vi.fn(),
        onOpenSOSModal,
        showToast: vi.fn()
      },
      options
    );

    expect(result.executed).toBe(true);
    expect(result.actionId).toBe("OPEN_SOS_MODAL");
    expect(onOpenSOSModal).toHaveBeenCalledTimes(1);
  });

  test("2. NAVIGATE_MAP -> Mappé sur NAVIGATE_TAB (tab: map)", () => {
    const onNavigateTab = vi.fn();
    const result = executeRegisteredCopilotAction(
      { actionType: "NAVIGATE_MAP" },
      {
        onSelectTheme: vi.fn(),
        onNavigateTab,
        onNavigateView: vi.fn(),
        onPrefillReportDraft: vi.fn(),
        onOpenSOSModal: vi.fn(),
        showToast: vi.fn()
      },
      options
    );

    expect(result.executed).toBe(true);
    expect(result.actionId).toBe("NAVIGATE_TAB");
    expect(onNavigateTab).toHaveBeenCalledWith("map", undefined);
  });

  test("3. NAVIGATE_ALERTS -> Mappé sur NAVIGATE_TAB (tab: alerts)", () => {
    const onNavigateTab = vi.fn();
    const result = executeRegisteredCopilotAction(
      { actionType: "NAVIGATE_ALERTS" },
      {
        onSelectTheme: vi.fn(),
        onNavigateTab,
        onNavigateView: vi.fn(),
        onPrefillReportDraft: vi.fn(),
        onOpenSOSModal: vi.fn(),
        showToast: vi.fn()
      },
      options
    );

    expect(result.executed).toBe(true);
    expect(result.actionId).toBe("NAVIGATE_TAB");
    expect(onNavigateTab).toHaveBeenCalledWith("alerts", undefined);
  });

  test("4. NAVIGATE_REPORT -> Mappé sur NAVIGATE_TAB (tab: report)", () => {
    const onNavigateTab = vi.fn();
    const result = executeRegisteredCopilotAction(
      { actionType: "NAVIGATE_REPORT" },
      {
        onSelectTheme: vi.fn(),
        onNavigateTab,
        onNavigateView: vi.fn(),
        onPrefillReportDraft: vi.fn(),
        onOpenSOSModal: vi.fn(),
        showToast: vi.fn()
      },
      options
    );

    expect(result.executed).toBe(true);
    expect(result.actionId).toBe("NAVIGATE_TAB");
    expect(onNavigateTab).toHaveBeenCalledWith("report", undefined);
  });

  test("5. NAVIGATE_PROFILE -> Mappé sur NAVIGATE_TAB (tab: profile)", () => {
    const onNavigateTab = vi.fn();
    const result = executeRegisteredCopilotAction(
      { actionType: "NAVIGATE_PROFILE" },
      {
        onSelectTheme: vi.fn(),
        onNavigateTab,
        onNavigateView: vi.fn(),
        onPrefillReportDraft: vi.fn(),
        onOpenSOSModal: vi.fn(),
        showToast: vi.fn()
      },
      options
    );

    expect(result.executed).toBe(true);
    expect(result.actionId).toBe("NAVIGATE_TAB");
    expect(onNavigateTab).toHaveBeenCalledWith("profile", undefined);
  });

  test("6. NAVIGATE_INTELLIGENCE -> Mappé sur NAVIGATE_VIEW (view: intelligence)", () => {
    const onNavigateView = vi.fn();
    const result = executeRegisteredCopilotAction(
      { actionType: "NAVIGATE_INTELLIGENCE" },
      {
        onSelectTheme: vi.fn(),
        onNavigateTab: vi.fn(),
        onNavigateView,
        onPrefillReportDraft: vi.fn(),
        onOpenSOSModal: vi.fn(),
        showToast: vi.fn()
      },
      options
    );

    expect(result.executed).toBe(true);
    expect(result.actionId).toBe("NAVIGATE_VIEW");
    expect(onNavigateView).toHaveBeenCalledWith("intelligence");
  });
});
