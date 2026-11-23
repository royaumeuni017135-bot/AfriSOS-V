import { describe, it, expect } from 'vitest';
import { findForbiddenProfileWord } from '../utils/profileTextPolicy';
describe('Bio : mots interdits', () => {
  it('bloque les titres réservés, même déguisés', () => {
    expect(findForbiddenProfileWord('Je suis le Fondateur')).toBe('fondateur');
    expect(findForbiddenProfileWord('F0nd@teur officiel')).not.toBeNull();
    expect(findForbiddenProfileWord('f o n d a t e u r')).not.toBeNull();
    expect(findForbiddenProfileWord('Administrateur de la ville')).not.toBeNull();
    expect(findForbiddenProfileWord('je suis admin')).toBe('admin');
    expect(findForbiddenProfileWord('Équipe AfriSOS')).not.toBeNull();
  });
  it('laisse passer une bio normale', () => {
    expect(findForbiddenProfileWord('Enseignant à Abidjan, je veille sur mon quartier')).toBeNull();
    expect(findForbiddenProfileWord('J’aime le football et la musique')).toBeNull();
    expect(findForbiddenProfileWord('')).toBeNull();
  });
});
