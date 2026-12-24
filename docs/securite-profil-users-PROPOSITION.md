# Règles du profil `users/{uid}` : passer d'une liste d'interdits à une liste d'autorisés

**Statut : PROPOSITION. Rien n'est publié.** À ne publier qu'avec (1) le contrôle automatique des règles au vert, (2) un test au simulateur Firebase, (3) l'accord écrit du Fondateur.
Les règles sont communes au site test ET à la Production (même projet Firebase).

## 1. Champs que le code web (src/) écrit sur son PROPRE profil

Relevé le 19/12/2026 (lecture du code ; à re-vérifier avant publication) :

| Champ | Où | Quand |
|---|---|---|
| `preferences` | utils/storage.ts:186, :329 | synchronisation des préférences |
| `votedIncidents` | utils/storage.ts:48 | vote sur un incident |
| `avatarPrivate` | AuthContext.tsx:617, 621, 847, 850 | nettoyage / restauration de la photo privée |
| `displayName`, `pseudo`, `bio`, `city`, `district`, `locationExplicitlySet`, `updatedAt` | AuthContext.tsx (updateProfile ~1936-1966) | modification du profil |
| `publicAvatar` | AuthContext.tsx (création ~659, updateProfile) | avatar public (déjà limité à dicebear par les règles) |
| `anonymousAvatar`, `photoURL` | AuthContext.tsx (updateProfile, comptes « officiels » seulement) | à confirmer |
| `email`, `createdAt` | AuthContext.tsx:655-663 | création du profil (setDoc merge) |

Écritures vers des champs interdits : aucune pour un citoyen. (`trustScore` n'est écrit que pour le Fondateur ; `SentinelService.ts:517` écrit `role/status` sur le profil d'un AUTRE utilisateur, depuis l'espace Fondateur.)

## 2. Ce qu'on ne sait PAS (risques)

- L'ancien dépôt Android `AfriSOS` (Kotlin) est **abandonné** (confirmé par le Fondateur le 19/12/2026) : seule la PWA `AfriSOS-V` est utilisée. Ce point n'est donc plus un risque.
- Le serveur (Admin SDK) n'est pas concerné par les règles.
- Il faut relancer l'inventaire juste avant publication (le code évolue).

## 3. Règle proposée (à AJOUTER aux règles actuelles, sans retirer la liste d'interdits : double protection)

```
// dans match /users/{userId}, règle update, pour le propriétaire non Fondateur :
&& request.resource.data.diff(resource.data).affectedKeys().hasOnly([
  'preferences','votedIncidents','avatarPrivate','displayName','pseudo','bio','city','district',
  'locationExplicitlySet','updatedAt','publicAvatar','anonymousAvatar','photoURL','email','createdAt'
])
// dans la règle create, pour le propriétaire non Fondateur :
&& request.resource.data.keys().hasOnly([
  'preferences','votedIncidents','avatarPrivate','displayName','pseudo','bio','city','district',
  'locationExplicitlySet','updatedAt','publicAvatar','anonymousAvatar','photoURL','email','createdAt'
])
```

## 4. Tests à passer au simulateur AVANT toute publication

Doivent être AUTORISÉS (propriétaire) : mise à jour de `displayName`, `bio`, `city`, `preferences`, `votedIncidents`, `avatarPrivate`, `publicAvatar` (dicebear) ; création avec `displayName`, `email`, `pseudo`, `createdAt`, `updatedAt`, `publicAvatar` dicebear.
Doivent être REFUSÉS : `role`, `points`, `xp`, `badges`, `trustScore`, `publicId`, `phoneHash`, `isFounder`, et tout champ inventé (ex. `nouveauChampSensible`).
Le Fondateur reste autorisé partout.

## 5. Plan de publication

1. Contrôle automatique des règles disponible (quota GitHub rétabli ou budget).
2. (Android : abandonné, rien à vérifier.)
3. Test au simulateur de la console Firebase avec les cas du §4.
4. Publication par le Fondateur, un moment calme ; point de retour : conserver le texte actuel des règles.
5. Surveiller 24 h : profil, avatar, préférences, vote.
