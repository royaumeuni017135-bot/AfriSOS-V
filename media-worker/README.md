# Service de finalisation des vidéos (optionnel)

**À quoi ça sert :** après l'envoi d'une vidéo, ce petit service la ré-encode en bonne qualité (H.264, 1080p maximum)
et remplace l'original **seulement si le résultat est au moins 15 % plus léger**. Sinon, l'original est conservé.
Le téléphone continue de réduire la vidéo avant l'envoi (utile sur connexion lente) ; ce service termine le travail.

**Tant que ce service n'est pas branché, l'application fonctionne exactement comme avant.** Il n'y a rien à casser :
pour l'arrêter, il suffit de supprimer la variable `MEDIA_WORKER_URL` du serveur principal.

## Mise en place (à faire une seule fois, sur Render)

1. Render → **New** → **Web Service** → ton dépôt GitHub → **Root Directory : `media-worker`** → Runtime **Docker**.
2. Choisis une machine avec **au moins 1 Go de mémoire** (la compression vidéo en consomme).
3. Dans **Environment** de CE service, ajoute (tu saisis les valeurs toi-même, ne les envoie à personne) :
   - `WORKER_SECRET` : un long mot de passe aléatoire (le même que ci-dessous)
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` : les mêmes clés R2 que le serveur principal
   - `R2_BUCKET` : le nom du dépôt **public** des médias (par défaut `afrisos-media`)
4. Quand le service est « Live », copie son adresse (https://…onrender.com).
5. Dans le serveur **principal** (afrisos-test d'abord !), ajoute :
   - `MEDIA_WORKER_URL` : l'adresse copiée à l'étape 4
   - `MEDIA_WORKER_SECRET` : le même mot de passe que `WORKER_SECRET`
6. Teste sur le site test : publie une vidéo, attends 1 à 3 minutes, puis regarde les logs du service
   (« optimisée … Mo → … Mo » ou « original conservé »).

## Sécurité
- Le service n'accepte que des demandes signées par le serveur principal (clé secrète + heure).
- Il ne télécharge aucune adresse web : seulement des fichiers vidéo de dossiers précis de R2.
- Un seul travail à la fois, 20 en attente au maximum.
