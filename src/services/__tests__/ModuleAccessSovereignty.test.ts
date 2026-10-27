import { describe, test, expect } from "vitest";
import { isSupremeFounder, FOUNDER_UID } from "../../config/founder";
import { ModuleStatus } from "../../types/moduleRegistry";

describe("Souveraineté des Modules & Contournement Fondateur Suprême", () => {
  const disabledModuleConfig: { id: string; name: string; status: ModuleStatus; isCitizenVisible: boolean } = {
    id: "wallet",
    name: "Wallet Souverain",
    status: "INACTIVE",
    isCitizenVisible: false
  };

  test("a) Module désactivé + Fondateur Suprême (UID exact) -> Accès autorisé", () => {
    const supremeFounderUser = {
      uid: FOUNDER_UID,
      email: "Jhs.kmj7@gmail.com"
    };

    expect(isSupremeFounder(supremeFounderUser)).toBe(true);

    const canAccessForFounder = (user: any, moduleConfig: typeof disabledModuleConfig) => {
      const isSupreme = isSupremeFounder(user);
      if (isSupreme) return true;
      return moduleConfig.status === "ACTIVE" && moduleConfig.isCitizenVisible !== false;
    };

    expect(canAccessForFounder(supremeFounderUser, disabledModuleConfig)).toBe(true);
  });

  test("a2) Module désactivé + Fondateur Suprême (Verified Claim) -> Accès autorisé", () => {
    const supremeFounderWithClaim = {
      uid: "some_other_uid_with_claim",
      claims: { supremeFounder: true }
    };

    expect(isSupremeFounder(supremeFounderWithClaim)).toBe(true);
  });

  test("b) Module désactivé + Citoyen normal -> Accès strictement refusé", () => {
    const citizenUser = {
      uid: "usr_citizen_999",
      email: "citoyen.abidjan@afrisos.org"
    };

    expect(isSupremeFounder(citizenUser)).toBe(false);

    const canAccessForCitizen = (user: any, moduleConfig: typeof disabledModuleConfig) => {
      const isSupreme = isSupremeFounder(user);
      if (isSupreme) return true;
      return moduleConfig.status === "ACTIVE" && moduleConfig.isCitizenVisible !== false;
    };

    expect(canAccessForCitizen(citizenUser, disabledModuleConfig)).toBe(false);
  });

  test("c) Module désactivé + Faux Fondateur (document Firestore role: FOUNDER sans UID ni Claim) -> Refusé", () => {
    const fakeFounderUser = {
      uid: "usr_imposter_888",
      email: "hacker@fake.org",
      role: "FOUNDER",
      isOfficial: true,
      customRole: "Super Fondateur Hacked"
    };

    expect(isSupremeFounder(fakeFounderUser)).toBe(false);

    const canAccess = (user: any, moduleConfig: typeof disabledModuleConfig) => {
      if (isSupremeFounder(user)) return true;
      return moduleConfig.status === "ACTIVE" && moduleConfig.isCitizenVisible !== false;
    };

    expect(canAccess(fakeFounderUser, disabledModuleConfig)).toBe(false);
  });

  test("d) Module désactivé + Cofondateur / Administrateur -> Refusé", () => {
    const cofounderUser = {
      uid: "usr_cofounder_777",
      email: "cofounder@afrisos.org",
      role: "COFOUNDER"
    };

    const adminUser = {
      uid: "usr_admin_666",
      email: "admin@afrisos.org",
      role: "ADMIN"
    };

    expect(isSupremeFounder(cofounderUser)).toBe(false);
    expect(isSupremeFounder(adminUser)).toBe(false);

    const canAccess = (user: any, moduleConfig: typeof disabledModuleConfig) => {
      if (isSupremeFounder(user)) return true;
      return moduleConfig.status === "ACTIVE" && moduleConfig.isCitizenVisible !== false;
    };

    expect(canAccess(cofounderUser, disabledModuleConfig)).toBe(false);
    expect(canAccess(adminUser, disabledModuleConfig)).toBe(false);
  });

  test("e) Module en MAINTENANCE -> Bloqué pour les citoyens, accessible au Fondateur Suprême pour inspection", () => {
    const maintenanceModule: { id: string; name: string; status: ModuleStatus; isCitizenVisible: boolean } = {
      id: "sos_emergency",
      name: "Bouton SOS d Urgence",
      status: "MAINTENANCE",
      isCitizenVisible: true
    };

    const supremeFounderUser = {
      uid: FOUNDER_UID,
      email: "Jhs.kmj7@gmail.com"
    };

    const citizenUser = {
      uid: "usr_citizen_999",
      email: "citoyen@afrisos.org"
    };

    const canAccess = (user: any, moduleConfig: typeof maintenanceModule) => {
      if (isSupremeFounder(user)) return true;
      return moduleConfig.status === "ACTIVE" && moduleConfig.isCitizenVisible !== false;
    };

    expect(canAccess(supremeFounderUser, maintenanceModule)).toBe(true);
    expect(canAccess(citizenUser, maintenanceModule)).toBe(false);
  });
});
