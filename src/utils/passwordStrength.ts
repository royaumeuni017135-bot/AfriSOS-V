/**
 * Règle de mot de passe pour la CRÉATION de compte (la connexion n'est jamais bloquée :
 * les anciens comptes gardent leur mot de passe). Simple, rapide, sans symbole obligatoire.
 */
const COMMON = ['12345678', '123456789', '1234567890', '00000000', '11111111', 'password', 'password1', 'motdepasse', 'azertyuiop', 'azerty123', 'qwertyuiop', 'abcd1234', 'afrisos123', 'abidjan225', 'cotedivoire'];

export interface PasswordCheck {
  ok: boolean;
  /** 0 = trop faible, 1 = faible, 2 = bon, 3 = solide */
  level: 0 | 1 | 2 | 3;
  message: string;
}

export function checkNewPassword(pw: string, email = ''): PasswordCheck {
  const p = String(pw || '');
  const lower = p.toLowerCase();
  const local = email.split('@')[0].toLowerCase();
  if (p.length < 8) return { ok: false, level: 0, message: 'Au moins 8 caractères.' };
  if (COMMON.includes(lower) || /^(.)\1+$/.test(p)) return { ok: false, level: 0, message: 'Mot de passe trop courant. Choisis-en un moins évident.' };
  if (local.length >= 4 && lower.includes(local)) return { ok: false, level: 0, message: "Ne mets pas ton e-mail dans le mot de passe." };
  const hasLetter = /[a-zA-Z]/.test(p);
  const hasDigit = /\d/.test(p);
  if (!hasLetter || !hasDigit) return { ok: false, level: 1, message: 'Mélange des lettres et des chiffres.' };
  const bonus = (p.length >= 12 ? 1 : 0) + (/[A-Z]/.test(p) && /[a-z]/.test(p) ? 1 : 0) + (/[^a-zA-Z0-9]/.test(p) ? 1 : 0);
  const level = (bonus >= 2 ? 3 : bonus === 1 ? 2 : 2) as 2 | 3;
  return { ok: true, level, message: level === 3 ? 'Mot de passe solide 👍' : 'Mot de passe correct.' };
}
