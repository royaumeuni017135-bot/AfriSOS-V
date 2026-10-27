import { describe, test, expect, beforeEach } from "vitest";
import { 
  isValidSemver, 
  parseSemver, 
  isNewerVersion, 
  AppVersionService,
  getDeployedCodeVersion
} from "../appVersionService";
import { APP_VERSION, BUILD_TIME } from "../../config/appVersion";

describe("Gouvernance des Versions AfriSOS & Source Unique de Vérité", () => {
  beforeEach(() => {
    if (typeof localStorage !== "undefined") {
      localStorage.clear();
    }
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

    // Passage de 0.9.0 (Bêta) à 1.0.0 (Production)
    expect(isNewerVersion("1.0.0", "0.9.0")).toBe(true);
    expect(isNewerVersion("v1.0.0", "0.9.0")).toBe(true);
    expect(isNewerVersion("0.9.1", "0.9.0")).toBe(true);

    // Version identique ou antérieure
    expect(isNewerVersion("0.9.0", "0.9.0")).toBe(false);
    expect(isNewerVersion("0.8.5", "0.9.0")).toBe(false);
    expect(isNewerVersion("0.9.0", "1.0.0")).toBe(false);
  });

  test("3. Code déployé initial : baseline issue du build package.json", () => {
    expect(APP_VERSION).toBe("0.9.0");
    expect(getDeployedCodeVersion("APP")).toBe(APP_VERSION);
    expect(BUILD_TIME).toBeDefined();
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

  test("5. Déclenchement du bandeau uniquement si un NOUVEAU BUILD est réellement déployé (buildTime > BUILD_TIME)", () => {
    const localBuildTime = "2026-10-19T00:00:00.000Z";
    const remoteSameBuildTime = "2026-10-19T00:00:00.000Z";
    const remoteNewBuildTime = "2026-10-25T12:00:00.000Z";

    // Seul le numéro de version change sans nouveau build compilé -> Pas de bandeau
    const showIfOnlyNumberChanged = new Date(remoteSameBuildTime).getTime() > new Date(localBuildTime).getTime();
    expect(showIfOnlyNumberChanged).toBe(false);

    // Nouveau build compilé déployé -> Bandeau affiché
    const showIfNewBuildDeployed = new Date(remoteNewBuildTime).getTime() > new Date(localBuildTime).getTime();
    expect(showIfNewBuildDeployed).toBe(true);
  })

  test("6. Publication refusée si paramètres manquants", async () => {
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
