import React from "react";
import { describe, test, expect, beforeEach, vi, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { 
  isValidSemver, 
  parseSemver, 
  isNewerVersion, 
  AppVersionService,
  getDeployedCodeVersion
} from "../appVersionService";
import { APP_VERSION, BUILD_TIME, APP_COMMIT } from "../../config/appVersion";
import {
  checkForNewDeploy,
  dismissCommitUpdate,
  applyVersionUpdate,
  setWaitingWorkerForTests,
  resetPwaRefreshStateForTests,
  AFRISOS_NOTIFIED_COMMIT_KEY,
} from "../../utils/pwa";
import { VersionUpdateBanner } from "../../components/VersionUpdateBanner";

describe("Gouvernance des Versions AfriSOS & Bandeau de Mise à Jour (Commit)", () => {
  const originalFetch = global.fetch;
  const originalLocation = window.location;
  const originalCaches = (window as any).caches;
  const originalServiceWorker = navigator.serviceWorker;

  beforeEach(() => {
    if (typeof localStorage !== "undefined") {
      localStorage.clear();
    }
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.clear();
    }
    resetPwaRefreshStateForTests();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    Object.defineProperty(window, "location", {
      configurable: true,
      value: originalLocation,
    });
    Object.defineProperty(window, "caches", {
      configurable: true,
      value: originalCaches,
    });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: originalServiceWorker,
    });
  });

  test("1. Validation stricte SemVer pour les composants de code", () => {
    expect(isValidSemver("0.9.0")).toBe(true);
    expect(isValidSemver("1.0.0")).toBe(true);
    expect(isValidSemver("1.2.3")).toBe(true);
    expect(isValidSemver("1.0.0-beta.1")).toBe(true);

    expect(isValidSemver("")).toBe(false);
    expect(isValidSemver("v1.0")).toBe(false);
    expect(isValidSemver("1.0")).toBe(false);
    expect(isValidSemver("version-one")).toBe(false);
  });

  test("2. Découpage et comparaison SemVer déterministes (isNewerVersion)", () => {
    expect(parseSemver("0.9.0")).toEqual([0, 9, 0]);
    expect(parseSemver("v1.0.0")).toEqual([1, 0, 0]);
    expect(parseSemver("2.15.4")).toEqual([2, 15, 4]);

    expect(isNewerVersion("1.0.0", "0.9.0")).toBe(true);
    expect(isNewerVersion("v1.0.0", "0.9.0")).toBe(true);
    expect(isNewerVersion("0.9.1", "0.9.0")).toBe(true);

    expect(isNewerVersion("1.0.0", "1.0.0")).toBe(false);
    expect(isNewerVersion("0.8.5", "0.9.0")).toBe(false);
    expect(isNewerVersion("0.9.0", "1.0.0")).toBe(false);
  });

  test("3. Code déployé initial : baseline issue du build package.json (1.0.0)", () => {
    expect(APP_VERSION).toBe("1.0.0");
    expect(getDeployedCodeVersion("APP")).toBe(APP_VERSION);
    expect(BUILD_TIME).toBeDefined();
    expect(APP_COMMIT).toBeDefined();
  });

  test("4. Cache synchrone et persistance locale de publicConfig/appVersion", () => {
    expect(AppVersionService.getCachedPublicAppVersion()).toBeNull();

    const mockConfig = {
      currentVersion: "1.0.0",
      buildTime: new Date().toISOString(),
      notes: "Lancement officiel V1.0.0 de la plateforme AfriSOS.",
      updatedAt: new Date().toISOString(),
      updatedBy: "sylvester@afrisos.org"
    };

    localStorage.setItem("afrisos_cached_app_version", JSON.stringify(mockConfig));

    const retrieved = AppVersionService.getCachedPublicAppVersion();
    expect(retrieved).not.toBeNull();
    expect(retrieved?.currentVersion).toBe("1.0.0");
    expect(retrieved?.notes).toContain("Lancement officiel");
  });

  test("5. (a) Commit serveur == commit app (ou 'dev') → pas de bandeau", async () => {
    // Cas 1 : commit identique
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        version: "1.0.0",
        buildTime: "2026-11-07T00:00:00.000Z",
        commit: "a1b2c3d",
      }),
    } as any);

    const sameCommitResult = await checkForNewDeploy("a1b2c3d");
    expect(sameCommitResult).toBeNull();

    // Cas 2 : APP_COMMIT === 'dev'
    const devAppResult = await checkForNewDeploy("dev");
    expect(devAppResult).toBeNull();

    // Cas 3 : data.commit === 'dev' ou absent
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        version: "1.0.0",
        buildTime: "2026-11-07T00:00:00.000Z",
        commit: "dev",
      }),
    } as any);
    const devServerResult = await checkForNewDeploy("a1b2c3d");
    expect(devServerResult).toBeNull();
  });

  test("6. (b) Commit différent → bandeau reproposé tant qu'il n'est pas fermé via ✕", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        version: "1.0.1",
        buildTime: "2026-11-07T10:00:00.000Z",
        commit: "f9e8d7c",
      }),
    } as any);

    // 1er appel : détecte le nouveau commit et le mémorise en sessionStorage
    const firstDetection = await checkForNewDeploy("a1b2c3d");
    expect(firstDetection).not.toBeNull();
    expect(firstDetection?.commit).toBe("f9e8d7c");
    expect(firstDetection?.version).toBe("1.0.1");
    // Pas encore fermé : rien n'est mémorisé
    expect(sessionStorage.getItem(AFRISOS_NOTIFIED_COMMIT_KEY)).toBeNull();

    // 2e appel pour le même commit (bandeau perdu, retour sur l'appli) : il est de nouveau proposé
    const secondDetection = await checkForNewDeploy("a1b2c3d");
    expect(secondDetection?.commit).toBe("f9e8d7c");

    // Rendu du composant VersionUpdateBanner et clic sur ✕
    const onApplyUpdate = vi.fn();
    const onDismiss = vi.fn(() => dismissCommitUpdate(firstDetection?.commit));

    render(
      React.createElement(VersionUpdateBanner, {
        versionData: firstDetection!,
        onApplyUpdate,
        onDismiss,
      })
    );

    expect(screen.getByText("Une nouvelle version d'AfriSOS est disponible")).toBeTruthy();
    expect(screen.getByText("Mettre à jour")).toBeTruthy();

    const closeBtn = screen.getByRole("button", { name: "Fermer" });
    expect(closeBtn.textContent).toBe("✕");
    fireEvent.click(closeBtn);

    expect(onDismiss).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(AFRISOS_NOTIFIED_COMMIT_KEY)).toBe("f9e8d7c");

    // Même après fermeture, une nouvelle vérification sur ce commit ne réaffiche pas le bandeau
    const thirdDetection = await checkForNewDeploy("a1b2c3d");
    expect(thirdDetection).toBeNull();
  });

  test("7. (c) Cliquer « Publier » côté fondateur ne déclenche jamais le bandeau de mise à jour", async () => {
    // Vérifie que subscribePublicAppVersion ne contient aucun déclencheur de bandeau dans App.tsx
    // et que la mise à jour du registre public met uniquement à jour le cache d'affichage du numéro.
    const fs = await import("fs");
    const path = await import("path");
    const appTsxSource = fs.readFileSync(path.resolve(process.cwd(), "src/App.tsx"), "utf-8");

    // Dans l'effet subscribePublicAppVersion, setUpdateAvailable ne doit plus être appelé
    const subscribeBlockMatch = appTsxSource.match(
      /AppVersionService\.subscribePublicAppVersion\([\s\S]*?\}\);/
    );
    expect(subscribeBlockMatch).not.toBeNull();
    expect(subscribeBlockMatch![0]).not.toContain("setUpdateAvailable");
    expect(subscribeBlockMatch![0]).toBe("AppVersionService.subscribePublicAppVersion(() => {});");
  });

  test("8. (d) applyVersionUpdate ne boucle pas les rechargements (SW waiting + controllerchange et repli caches + reload)", async () => {
    const reloadMock = vi.fn();
    Object.defineProperty(window, "location", {
      configurable: true,
      value: { ...originalLocation, reload: reloadMock },
    });

    // Cas 1 : Service Worker en attente (waitingWorker) -> skipWaiting puis 1 seul reload sur controllerchange
    const listeners: Record<string, Array<() => void>> = {};
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        controller: {},
        addEventListener: vi.fn((event: string, cb: () => void) => {
          listeners[event] = listeners[event] || [];
          listeners[event].push(cb);
        }),
      },
    });

    const postMessageMock = vi.fn();
    setWaitingWorkerForTests({ postMessage: postMessageMock } as unknown as ServiceWorker);

    await applyVersionUpdate();
    expect(postMessageMock).toHaveBeenCalledWith({ action: "skipWaiting" });
    expect(reloadMock).not.toHaveBeenCalled();

    // Déclenchement multiple de controllerchange -> reload appelé 1 seule fois
    expect(listeners["controllerchange"]?.length).toBe(1);
    listeners["controllerchange"][0]();
    listeners["controllerchange"][0]();
    await applyVersionUpdate();
    expect(reloadMock).toHaveBeenCalledTimes(1);

    // Cas 2 : Sans waitingWorker -> vide les caches puis appelle window.location.reload() 1 seule fois
    resetPwaRefreshStateForTests();
    reloadMock.mockClear();

    const deleteCacheMock = vi.fn().mockResolvedValue(true);
    Object.defineProperty(window, "caches", {
      configurable: true,
      value: {
        keys: vi.fn().mockResolvedValue(["afrisos-v0.9.0", "afrisos-v1.0.0"]),
        delete: deleteCacheMock,
      },
    });

    await applyVersionUpdate();
    await applyVersionUpdate(); // Appel concurrent/répété ignoré grâce au verrou isRefreshing

    expect(deleteCacheMock).toHaveBeenCalledTimes(2);
    expect(reloadMock).toHaveBeenCalledTimes(1);
  });

  test("9. Publication refusée si paramètres manquants", async () => {
    const emptyResult = await AppVersionService.publishVersion({
      componentId: "",
      version: "",
      notes: "",
      founderEmail: "founder@afrisos.org"
    });

    expect(emptyResult.success).toBe(false);
    expect(emptyResult.error).toContain("obligatoires");
  });
});

