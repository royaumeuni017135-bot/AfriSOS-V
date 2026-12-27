# Notice : mettre à jour la liste des pharmacies de garde dans AfriSOS

Cette notice s'adresse au Fondateur ou à toute personne de confiance à qui il délègue cette tâche.
Elle explique comment mettre à jour la liste à la main, **au cas où la récupération automatique
n'aurait pas fonctionné** (l'application le signale clairement, voir plus bas).

## 1. Comment savoir si c'est nécessaire

Dans l'application AfriSOS, va dans **Espace Fondateur → Annuaire** (ou « Métropole »).

Tout en haut de l'écran, un bandeau indique l'état de la récupération automatique :
- ✅ **vert** : la mise à jour automatique a réussi aujourd'hui → rien à faire.
- ⚠️ **orange/jaune** : la récupération automatique a échoué ou n'a pas encore eu lieu aujourd'hui
  → suis les étapes ci-dessous.

Un deuxième message ("Rappel Fondateur") peut aussi apparaître si aucune pharmacie de garde
n'est actuellement visible pour les citoyens.

## 2. Où trouver la liste des pharmacies de garde

Consulte l'un de ces sites, qui publient la liste des pharmacies de garde à Abidjan, par commune,
avec les numéros de téléphone :

- **https://annuaireci.com/pharmacies-de-garde/abidjan/**
- **https://business.abidjan.net/pharmacies-de-garde**

Si tu as un contact à l'**Ordre National des Pharmaciens de Côte d'Ivoire**, leur liste est la
référence officielle du roulement des gardes.

## 3. Comment saisir la liste dans AfriSOS (rapide, en un seul écran)

1. Dans **Espace Fondateur → Annuaire**, ouvre le panneau **« 📋 Ajouter plusieurs fiches d'un coup »**
   (clique dessus pour le déplier).
2. Choisis :
   - **Ville / commune** : Abidjan (ou la commune concernée si tu veux saisir plus finement, ex. Cocody,
     Yopougon…).
   - **Catégorie** : Pharmacie.
3. Dans la grande case de texte, colle **une pharmacie par ligne**, sous cette forme exacte, séparée
   par des points-virgules :

   ```
   Nom de la pharmacie ; numéro de téléphone ; adresse
   ```

   Exemple :
   ```
   Pharmacie Belle Cite ; 05 44 29 29 69 ; Abobo, quartier BC, terminus des woro-woro
   Pharmacie Saint Armel du Palais ; 07 12 38 68 31 ; Bingerville, 100m du Palais de Justice
   ```

   Tu peux coller jusqu'à 100 lignes d'un coup. Si une pharmacie existe déjà dans la liste (même
   nom), elle est simplement mise à jour — pas de doublon.

4. Coche **« De garde cette semaine »**, puis indique **jusqu'au** quelle date cette liste reste
   valable (en général : aujourd'hui, ou demain si tu sais que la garde dure jusque-là).
5. Coche **« Retirer la garde des autres de cette liste »** — cela enlève automatiquement le badge
   « de garde » des pharmacies de l'ancienne liste qui n'apparaissent pas dans ta nouvelle liste.
6. Clique sur **« Enregistrer X fiche(s) »**. C'est fait : la liste est immédiatement visible pour
   les citoyens sur la page « Explorer la Métropole ».

## 4. Astuces

- Pas besoin de tout retaper si une seule pharmacie change : tu peux aussi modifier ou ajouter
  une fiche individuellement, plus bas dans le même écran (« ➕ Ajouter un lieu ou un service »).
- Si tu ne connais pas encore la date de fin de garde, mets la date d'aujourd'hui — tu pourras
  prolonger demain si besoin.
- En cas de doute sur un numéro de téléphone trouvé en ligne, un rapide appel permet de vérifier
  qu'il est toujours valide avant de le publier.

## 5. Ce qui se passe automatiquement (pour information)

Chaque nuit vers 4h30, l'application essaie de récupérer elle-même la liste depuis les sites
publics mentionnés ci-dessus. Si elle trouve une liste exploitable (au moins 5 pharmacies
reconnues), elle met à jour l'annuaire toute seule, sans qu'il soit besoin de faire quoi que ce
soit. Si elle échoue (site indisponible, format de page changé…), elle ne modifie rien et
t'envoie une notification pour que tu fasses la mise à jour toi-même, par la méthode ci-dessus.
Un deuxième contrôle a lieu deux fois par jour (7h et 18h) : s'il n'y a toujours aucune pharmacie
de garde affichée aux citoyens, tu reçois un nouveau rappel.
