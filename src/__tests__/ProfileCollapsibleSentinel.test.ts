import { describe, it, expect } from 'vitest';
import fs from 'fs';
const pv = fs.readFileSync('src/components/Views/ProfileView.tsx', 'utf8');
const sc = fs.readFileSync('src/components/sentinel/SentinelSpaceCard.tsx', 'utf8');
const pk = fs.readFileSync('src/components/sentinel/PublicAvatarPicker.tsx', 'utf8');
describe('Profil : conteneurs pliables et avatars Sentinelle réduits', () => {
  it('Identité Publique est pliée par défaut', () => {
    expect(pv).toContain('const [identityOpen, setIdentityOpen] = useState(false)');
  });
  it('Espace Sentinelle pliable et plié par défaut sur le profil', () => {
    expect(pv).toContain('<SentinelSpaceCard collapsible />');
    expect(sc).toContain('useState(!collapsible)');
  });
  it('avatars Sentinelle de même taille que Veilleur (w-8 h-8)', () => {
    expect(pk).toContain('w-8 h-8 rounded-full');
  });
});
