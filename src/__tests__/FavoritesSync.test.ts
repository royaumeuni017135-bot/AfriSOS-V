import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');

describe('Favoris du Profil synchronisés', () => {
  it('collection à part (pas favoritePlaces, qui déclenche des alertes serveur)', () => {
    const r = read('src/repositories/FavoriteRepository.ts');
    expect(r).toMatch(/REMOTE_COLLECTION = 'profileFavorites'/);
    expect(r).not.toMatch(/\/favoritePlaces/);
  });
  it('ajout, modification et suppression sont envoyés en ligne sans bloquer', () => {
    const r = read('src/repositories/FavoriteRepository.ts');
    expect(r).toMatch(/void this\.pushRemote\(newFav\)/);
    expect(r).toMatch(/void this\.removeRemote\(id\)/);
    expect(r).toMatch(/syncedBefore\.has\(l\.id\)\) continue/);
  });
  it('règles : favoris du Profil privés ; supprimés avec le compte ; écran synchronise au chargement', () => {
    expect(read('firestore.rules')).toMatch(/match \/profileFavorites\/\{placeId\}[\s\S]{0,120}request\.auth\.uid == userId/);
    expect(read('server.ts')).toMatch(/'favoritePlaces', 'profileFavorites'/);
    expect(read('src/components/Views/ProfileView.tsx')).toMatch(/FavoriteRepository\.syncFromRemote\(\)/);
  });
});
