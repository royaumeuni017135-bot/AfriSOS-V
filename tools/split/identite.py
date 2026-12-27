"""Compare un bloc de server.ts (version du dernier commit, HEAD) avec le module où il a été déplacé.
Usage : python3 tools/split/identite.py <ligne_debut> <ligne_fin> <fichier_module.ts> [version_git=HEAD]
Ne doit montrer AUCUNE différence, sauf : adminDb -> deps.getAdminDb(), adminAuth -> deps.getAdminAuth(),
chemins d'import dynamique "./src/..." -> "../../src/...", et l'accolade finale de la fonction."""
import re, subprocess, sys, difflib
s, e, mod = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
ref = sys.argv[4] if len(sys.argv) > 4 else 'HEAD'
old = subprocess.run(['git', 'show', ref + ':server.ts'], capture_output=True, text=True).stdout.split('\n')[s-1:e]
def norm(l):
    l = l.strip()
    l = re.sub(r'\badminDb\b', 'deps.getAdminDb()', l)
    l = re.sub(r'\badminAuth\b', 'deps.getAdminAuth()', l)
    l = re.sub(r'(["\'])\./src/', lambda m: m.group(1) + '../../src/', l)
    return l
old = [norm(l) for l in old if l.strip()]
new = [l.strip() for l in open(mod).read().split('\n') if l.strip()]
first = old[0]
start = next(i for i, l in enumerate(new) if l == first)
new = new[start:]
d = [x for x in difflib.unified_diff(old, new, lineterm='', n=0) if not x.startswith(('---', '+++', '@@'))]
print('DIFFERENCES :', len(d))
print('\n'.join(d[:40]))
