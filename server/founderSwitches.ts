/**
 * « Mes interrupteurs » (Fondateur) : seuls les interrupteurs importants, lus et écrits au même endroit que
 * le reste de l'application (publicConfig/system et systemModules) — donc toujours synchronisés partout.
 * Module pur (sans Firebase) : testable.
 */
export type SwitchDef = {
  key: string;
  label: string;
  help: string;
  store: "config" | "module";
  moduleId?: string;
  /** Valeur quand le champ n'existe pas encore (même défaut que l'application). */
  defaultValue: boolean;
  /** Demande une confirmation avant de changer. */
  sensitive?: boolean;
};

export const FOUNDER_SWITCHES: SwitchDef[] = [
  { key: "smsServerEnabled", label: "SMS pour les citoyens", help: "SOS et invitations des comptes normaux.", store: "config", defaultValue: false },
  { key: "phoneLoginEnabled", label: "Connexion par téléphone", help: "Code reçu par SMS.", store: "config", defaultValue: false, sensitive: true },
  { key: "googleLoginEnabled", label: "Connexion Google", help: "Bouton « Continuer avec Google ».", store: "config", defaultValue: true, sensitive: true },
  { key: "emailLoginEnabled", label: "Connexion e-mail", help: "E-mail et mot de passe.", store: "config", defaultValue: true, sensitive: true },
  { key: "signupEnabled", label: "Nouvelles inscriptions", help: "Création de nouveaux comptes.", store: "config", defaultValue: true, sensitive: true },
  { key: "topupEnabled", label: "Recharge de la Boutique", help: "Recharger son crédit.", store: "config", defaultValue: true },
  { key: "saspay", label: "Paiement Mobile Money", help: "Bouton de paiement automatique (SasPay).", store: "module", moduleId: "saspay_payments", defaultValue: false },
  { key: "maintenanceMode", label: "Mode maintenance", help: "ACTIVÉ = l'application est fermée aux citoyens.", store: "config", defaultValue: false, sensitive: true },
];

export const LOGIN_SWITCH_KEYS = ["googleLoginEnabled", "emailLoginEnabled", "phoneLoginEnabled"] as const;

export type SwitchValues = Record<string, boolean>;

export function findSwitch(key: string): SwitchDef | undefined {
  return FOUNDER_SWITCHES.find((s) => s.key === key);
}

/** Valeur effective d'un interrupteur de config (champ absent = défaut de l'application). */
export function configValue(def: SwitchDef, cfg: Record<string, any> | null | undefined): boolean {
  const v = cfg ? cfg[def.key] : undefined;
  return typeof v === "boolean" ? v : def.defaultValue;
}

/** Un module est « activé » s'il est ACTIVE et visible des citoyens. */
export function moduleValue(mod: Record<string, any> | null | undefined): boolean {
  if (!mod) return false;
  return String(mod.status || "").toUpperCase() === "ACTIVE" && mod.isCitizenVisible !== false;
}

export type ValidateResult = { ok: true; def: SwitchDef } | { ok: false; error: string };

/**
 * Valide un changement. Garde-fou : on ne coupe jamais la dernière méthode de connexion
 * (Google, e-mail, téléphone) — Apple compte aussi s'il est actif (champ absent = actif).
 */
export function validateSwitchChange(key: unknown, value: unknown, cfg: Record<string, any> | null | undefined): ValidateResult {
  if (typeof key !== "string") return { ok: false, error: "Interrupteur inconnu." };
  const def = findSwitch(key);
  if (!def) return { ok: false, error: "Interrupteur inconnu." };
  if (typeof value !== "boolean") return { ok: false, error: "Valeur invalide." };
  if (value === false && (LOGIN_SWITCH_KEYS as readonly string[]).includes(key)) {
    const c = cfg || {};
    const google = key === "googleLoginEnabled" ? false : c.googleLoginEnabled !== false;
    const email = key === "emailLoginEnabled" ? false : c.emailLoginEnabled !== false;
    const phone = key === "phoneLoginEnabled" ? false : c.phoneLoginEnabled === true;
    const apple = c.appleLoginEnabled !== false;
    if (!google && !email && !phone && !apple) {
      return { ok: false, error: "Impossible : au moins une méthode de connexion doit rester active." };
    }
  }
  return { ok: true, def };
}
