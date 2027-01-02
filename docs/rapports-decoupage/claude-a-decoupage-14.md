# Rapport — Traduction en anglais de l'Espace Pro (`/espace-pro`)

Branche : `claude-a-decoupage`, mise à jour sur `origin/main` au commit `1551ded5` avant toute modification (fast-forward, aucune divergence).

## Demande

« Petite précision » du Fondateur : l'Espace Pro (celui déjà séparé en PWA à part sur `main`, à l'adresse `/espace-pro`, c'est-à-dire `ProApp.tsx` / `ProDashboardView.tsx`) doit pouvoir être traduit en anglais, avec un réglage totalement dédié à l'Espace Pro. Rien d'autre dans l'application ne doit être concerné.

## Mise à jour (même jour) : réglage rendu commun aux deux espaces

Entre-temps, `main` a évolué : l'Espace Pro et l'Espace Prestataire/Partenaire ont été réunis dans **une seule** PWA séparée (`/espace-pro`), avec un écran de choix (`SpaceChooser`) au départ et une page de connexion commune (`ProLoginScreen`). La branche a été remise à jour sur ce nouveau `main` (fusion, un seul petit conflit résolu dans `src/ProApp.tsx` : mon ancien écran de connexion `ProLogin` a été supprimé car remplacé par `ProLoginScreen`).

Le réglage FR/EN est maintenant **un seul réglage commun** à tout `/espace-pro` :
- Le bouton FR/EN apparaît dès l'écran de connexion (`ProLoginScreen`), avant même le choix Entreprise/Prestataire.
- Il reste affiché après connexion, au-dessus de l'écran de choix (`SpaceChooser`) et de l'espace choisi.
- Un seul réglage (`localStorage: afrisos_pro_lang`), pas de réglage séparé par sous-espace.
- Traduit en plus de ce qui était déjà fait : l'écran de connexion complet (`ProLoginScreen.tsx` : Google/Apple/e-mail/téléphone, erreurs, conditions d'utilisation) et l'écran de choix d'espace (`SpaceChooser`).

**Ce qui reste en français** : le contenu propre à l'espace **Prestataire/Partenaire** (`PartnerSpaceView.tsx`, ~1350 lignes, fichier séparé) n'a pas encore été traduit — seule son ouverture/fermeture passe par le réglage commun, pas son contenu interne. Comme pour les onglets profonds de l'Espace Entreprise déjà listés plus bas, l'infrastructure (`useProLanguage()`) est prête pour l'étendre.

## Mise à jour 2 : le Fondateur demande une traduction complète, mot à mot

Demande explicite : traduire « tout, jusqu'au mot le plus insignifiant », sans traducteur automatique (aucun service payant n'est autorisé par la mission), donc traduction manuelle fichier par fichier.

**État réel à ce stade (honnête, pas de fausse promesse de complétude)** — petits composants traduits intégralement :
- `ProButton.tsx` (bouton supprimer)
- `ProRoleSwitcher.tsx` (outil de simulation de rôle, visible Fondateur/mode test uniquement)
- `ProStats.tsx` (4 tuiles : Membres, Véhicules, Flottes, Zone)
- `ProTeamMessage.tsx` (message à l'équipe)
- `ProMonthlyReport.tsx` (rapport mensuel + export CSV)
- `ProHeader.tsx` (badges de vérification, bouton modifier, badge de forfait, bouton « Demander la vérification »)
- `ProTestModeBar.tsx` (bandeau Fondateur « Mode Test », 7 états simulés, boutons de navigation du parcours)
- `ProInvoices.tsx` (liste des factures, dates et montants formatés en FR/EN)
- `ProSubscriptionCard.tsx` (statut d'abonnement, alertes d'expiration, détail de renouvellement, boutons de changement de forfait)
- `ProTeam.tsx` (onglet Équipe : badges de rôle, code d'invitation, bannière de limite atteinte, liste des membres, statut GPS/service)
- `ProFleet.tsx` (onglet Véhicules : en-tête, liste, statut actif/inactif, assignation de chauffeur) — le vocabulaire de secteur (`getSectorVocab`, ex. « véhicules », « flotte ») reste volontairement en français : c'est une infrastructure partagée avec le reste de l'application, hors du périmètre Espace Pro.
- `ProDashboardSkeleton.tsx` : vérifié, aucun texte (uniquement des blocs de chargement visuels) — rien à traduire.
- `ProMapTab.tsx` (onglet Carte : carte Leaflet et ses popups, filtre des signalements citoyens en direct, légende des zones à risque, liste des positions en service, bandeau d'alertes flotte) — dates/heures formatées en `en-GB` quand la langue est anglaise.
- `ProAlertsTab.tsx` (onglet Alertes : centre d'alertes, formulaire de déclenchement (types SOS/ACCIDENT/PANNE→BREAKDOWN/DANGER), badges de statut, historique, prise en charge et clôture, export CSV).
- `ProSettings.tsx` (onglet Réglages : informations de l'équipe, abonnement, membres et rôles, vérification, export de données, zone sensible — quitter/supprimer l'équipe, avec tous les `confirm`/`alert`/`prompt` natifs traduits).
- `ProModals.tsx` (les 5 modales : création de compte pro, demande de vérification, ajout de véhicule, invitation de membre, confirmation de suppression) + les 2 appels à `ConfirmDeleteModal` dans `ProDashboardView.tsx` (titres/messages de suppression véhicule/membre).
- `ProVerificationModal.tsx` (flux complet de vérification officielle : statuts en cours/approuvé/complément demandé, formulaire de complément de dossier, étapes 1-3 — niveau, documents d'identité/entreprise, paiement — messages d'erreur).

- `PartnerSpaceView.tsx` (~1380 lignes, dernier et plus gros fichier) : tout l'espace Prestataire/Partenaire traduit intégralement —
  - `api()` (helper de module, sans accès au hook React) : lecture directe de `localStorage afrisos_pro_lang` via `apiLangIsEn()` pour traduire ses messages d'erreur génériques.
  - Composant principal `PartnerSpaceView` : titres/sous-titres, onglets, bandeau de candidature en cours d'examen (délai modifiable, bouton « Modifier mon dossier »).
  - `Intro` : bannière de refus, présentation des offres, bouton « Déposer ma candidature ».
  - `ApplyForm` (le plus long, ~300 lignes) : les 7 sections complètes (activité, identité, statut légal/RCCM, contacts, localisation incl. GPS/langues/moyens de paiement, références, documents), le bloc des règles du prestataire (`PARTNER_RULES`/`PARTNER_RULES_TITLE`, dupliqué en anglais localement car utilisé uniquement dans ce fichier), la case d'acceptation des règles, le bouton d'envoi.
  - `PartnerHeaderCard` (disponibilité), `JobsTab` (le plus gros sous-composant : demandes en cours, nouvelles demandes, historique, messagerie, appel/WhatsApp, libellés de statut et de commission via `STATUS_LABELS_EN`/`COMMISSION_LABELS_EN`), `JobHead`, `PlanTab` (abonnement, confirmation de paiement), `StatsTab` (tuiles de chiffres, notes par critère, avis clients), `ProfileTab` (fiche prestataire, aperçu client, tarifs, portfolio), `PartnerSummary` (rappel de complétion de profil), `TOUR_STEPS`/`PartnerTour` (guide de bienvenue en 5 étapes, dupliqué en anglais localement).
  - Reste volontairement en français (infrastructure partagée, hors périmètre Espace Pro, confirmé par `grep -rln` montrant un usage en dehors de ce fichier) : `PARTNER_CATEGORY_LABELS`, `LEGAL_FORMS`, `ID_TYPES`, `LANGUAGES`, `PAYMENT_METHODS`, `DOSSIER_DOCS` (`.label`/`.hint`).

**La mission est maintenant terminée** : l'intégralité des textes visibles de l'Espace Pro (Entreprise + Prestataire/Partenaire), jusqu'au mot le plus insignifiant, est traduisible via le réglage commun FR/EN, à l'exception assumée et documentée des quelques constantes d'infrastructure partagées avec le reste de l'application (hors périmètre de la mission).

## Ce qui a été fait

### 1. Réglage de langue dédié (nouveau, isolé)
- `src/context/ProLanguageContext.tsx` : contexte React `ProLanguageProvider` + hook `useProLanguage()` exposant `{ lang, setLang, t }`.
  - `t(texteFrançais, texteAnglais)` renvoie l'anglais seulement si la langue Pro est `'en'`, sinon le français.
  - Préférence stockée séparément dans `localStorage` sous la clé `afrisos_pro_lang` (jamais la langue générale de l'app).
  - **Isolation garantie** : ce contexte n'est monté que dans `src/ProApp.tsx`. Un composant qui utilise `useProLanguage()` sans ce provider (c'est le cas de `ProDashboardView` quand il est ouvert depuis le tiroir de l'appli citoyenne, usage `standalone={false}`) reçoit une valeur par défaut figée en français — donc **aucun effet sur le reste de l'application**, y compris sur l'usage intégré (non séparé) du même composant.
- `src/components/pro/ProLanguageToggle.tsx` : petit bouton FR / EN, visible uniquement dans l'Espace Pro séparé (écran de connexion + bandeau principal).

### 2. Textes traduits
- `src/ProApp.tsx` (entièrement) : écran de connexion (titre, message, boutons Google/e-mail, champs, lien « Pas encore de compte »), bandeau d'installation PWA, écran de chargement.
- `src/components/Views/ProDashboardView.tsx` (partiellement, la structure principale et l'onglet par défaut) :
  - En-tête (« Espace Pro » / « Pro Space »), écran « Connectez-vous », bouton réglages.
  - Barre des 6 onglets (Accueil, Équipe, Véhicules, Carte, Alertes, Réglages).
  - Bandeau hors-ligne, bandeau d'erreur réseau + bouton « Réessayer ».
  - État « pas encore d'équipe » : abonnement Pro, bloc de présentation, formulaire « Rejoindre une flotte ».
  - Onglet **Accueil** (celui affiché par défaut) : bloc « Mon service » / SOS Flotte, cartes par rôle (chauffeur, agent, lecteur, chef de terrain), bouton « Actions rapides ».

### 3. Ce qui reste en français pour l'instant
Les écrans suivants (fichiers séparés, plusieurs milliers de lignes au total) n'ont pas encore été traduits, faute de temps dans cette itération : les onglets Équipe, Véhicules, Carte, Alertes et Réglages (composants `ProTeam`, `ProFleet`, `ProMapTab`, `ProAlertsTab`, `ProSettings`), ainsi que les fenêtres modales (`ProModals`, `ProVerificationModal`, `ProInvoices`, `ProSubscriptionCard`), `ProHeader`, `ProStats` et `ProMonthlyReport`.

L'infrastructure (`useProLanguage()` / `t(fr, en)`) est en place et prête : pour continuer, il suffit d'ajouter `const { t } = useProLanguage();` dans chacun de ces fichiers et d'entourer les textes français de `t('...', '...')`, exactement comme dans ce rapport.

## Contrôles effectués

Ces 4 contrôles ont été répétés après **chaque** fichier/lot traduit, y compris le dernier (`PartnerSpaceView.tsx`) :

1. `bash tools/split/verify.sh` → **ROUTES IDENTIQUES (472)**. Aucune route ajoutée ou retirée, à chaque étape.
2. `tsc --noEmit`, comparaison avant/après (`git stash` / `git stash pop`), filtrée sur les erreurs non ignorées (TS1xxx, TS2304, TS2552, TS2322, TS2339, TS2345) : **zéro nouvelle erreur** introduite, à chaque étape (y compris le dernier lot : 159 erreurs avant, 159 après, diff identique).
3. Vérifié qu'aucun fichier interdit n'a été touché : `src/utils/founderMode.ts`, `src/hooks/useFounderMode.ts`, `src/components/founder/FounderModeSwitch.tsx`, lignes « Mode Fondateur » de `SettingsView.tsx` — aucun n'apparaît dans aucun des commits.
4. Aucun service payant ni dépendance nouvelle ajoutée. Aucun secret dans le code. Chaque lot a été commité et poussé séparément sur `claude-a-decoupage` (jamais vers `main`/`Production`).

## Liste complète des fichiers traduits

`ProButton.tsx`, `ProRoleSwitcher.tsx`, `ProStats.tsx`, `ProTeamMessage.tsx`, `ProMonthlyReport.tsx`, `ProHeader.tsx`, `ProTestModeBar.tsx`, `ProInvoices.tsx`, `ProSubscriptionCard.tsx`, `ProTeam.tsx`, `ProFleet.tsx`, `ProMapTab.tsx`, `ProAlertsTab.tsx`, `ProSettings.tsx`, `ProModals.tsx`, `ProVerificationModal.tsx`, `ProApp.tsx`, `ProDashboardView.tsx`, `ProLoginScreen.tsx`, `SpaceChooser`, et enfin `PartnerSpaceView.tsx`.

## À tester sur le téléphone

1. Ouvrir `/espace-pro` (ou l'app installée « AfriSOS Pro »).
2. Sur l'écran de connexion : vérifier le bouton FR / EN en haut, et que les textes changent bien de langue au clic.
3. Se connecter, vérifier que le bouton de langue reste visible sous la barre d'installation, et que l'onglet Accueil (tabs, boutons, bloc « Mon service ») change de langue.
4. Changer de langue, recharger la page : la préférence doit être conservée (stockage local).
5. Vérifier que le reste de l'application (appli citoyenne, tiroir « Espace Pro » / `ProDashboardView` ouvert depuis l'appli normale) reste intégralement en français, sans aucun bouton de langue visible.
6. Vérifier que l'adresse Fondateur fonctionne toujours exactement comme avant (non touchée).

## Commande de retour en arrière

```
git checkout claude-a-decoupage -- src/ProApp.tsx src/components/Views/ProDashboardView.tsx
git rm src/components/pro/ProLanguageToggle.tsx src/context/ProLanguageContext.tsx
```
ou, plus simplement, revenir au commit `origin/main` (`1551ded5`) sur cette branche.

---
terminé, prêt à vérifier
