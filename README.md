# SiteCaisse

SiteCaisse est une application de caisse et gestion des ventes pour artisans, construite avec Vue 3, Vite, Pinia et un backend Express + Supabase. Elle permet de gérer les utilisateurs, enregistrer des ventes, consulter des rapports et administrer des comptes.

## 🚀 Stack

- Frontend
  - Vue 3
  - Vite
  - Pinia
  - Vue Router
  - Axios
  - Chart.js / vue-chartjs
- Backend
  - Express
  - Supabase (PostgreSQL)
  - JSON Web Tokens (JWT)
  - bcryptjs
- Déploiement
  - Vercel

## ✨ Fonctionnalités principales

- Authentification utilisateur via JWT
- Gestion des rôles : `dev`, `admin`, `permanent`, `temporaire`
- Enregistrement des ventes avec ligne d’articles
- Note partagée avec enregistrement automatique dans le résumé des ventes de chaque journée
- Filtrage par date et type de paiement
- Vue synthétique des ventes mensuelles et rapports
- Confirmation par l’artisan de la récupération de sa part sur une vente en espèces, annulable par un Admin ou un Dev
- Interface d’administration accessible aux admins et aux Dev
- Boîte à idées pour tous les utilisateurs connectés, consultation et traitement réservés aux Dev
- Création et réinitialisation des mots de passe depuis l’administration
- Seed initial d’utilisateurs de démonstration
- Journalisation des actions et des erreurs

## 🧩 Architecture

- `src/` : application Vue
  - `main.js` : initialisation de Vue, Pinia et Vue Router
  - `router/` : définition des routes et guard d’authentification
  - `store/` : stores Pinia, notamment `auth.js`
  - `services/api.js` : configuration Axios centralisée
  - `views/` : pages principales (`Login`, `Ventes`, `Rapports`, `Admin`)
  - `components/` : composants réutilisables
- `api/` : backend Express
  - `index.cjs` : point d’entrée serveur
  - `authController.cjs` : login, profil, changement de mot de passe
  - `ventesController.cjs`, `rapportsController.cjs`, `adminController.cjs` : API métier
  - `db.cjs` : connexion Supabase
  - `models.cjs` : logique de données et accès aux tables Supabase
- `supabase-schema.sql` : schéma des tables nécessaires
- `vercel.json` : configuration de déploiement Vercel

## ⚙️ Prérequis

- Node.js 18+ (ou version compatible)
- npm
- Compte Supabase
- Projet Vercel (optionnel pour déploiement)

## 📦 Installation locale

1. Cloner le dépôt

```bash
git clone <repo_url>
cd SiteCaisse
```

2. Installer les dépendances

```bash
npm install
```

3. Configurer les variables d’environnement

Créer un fichier `.env` ou `.env.local` à la racine avec :

```env
VITE_API_URL=http://localhost:3001
VITE_PUBLIC_SUPABASE_URL=https://<votre-projet>.supabase.co
VITE_PUBLIC_SUPABASE_ANON_KEY=<clé-anonyme-supabase>
SUPABASE_SERVICE_ROLE_KEY=<clé-service-role-supabase>
JWT_SECRET=<secret-jwt-personnel>
PORT=3001
```

> Note : `SUPABASE_SERVICE_ROLE_KEY` est obligatoire côté backend. Les comptes et les suggestions
> sont protégés par RLS et ne sont pas accessibles avec la clé publique. Ne partagez jamais la clé serveur.

4. Créer les tables Supabase

- Pour une nouvelle base, exécuter `supabase-schema.sql` depuis l’éditeur SQL du dashboard Supabase.
- Pour une base existante, appliquer les migrations 001 à 011 dans l'ordre, puis
  `supabase-migrations/20261001172633_add_dev_role_and_suggestions.sql`,
  `supabase-migrations/20261001180800_add_suggestions_completed_status_and_author_listing.sql`,
  `supabase-migrations/20261201161259_add_daily_sales_notes.sql` et
  `supabase-migrations/20261202162155_add_cash_recoveries.sql`.
- Vérifier la présence des tables définies dans `supabase-schema.sql`.

### Premier compte Dev

Pour l'activation sur le site existant, suivre le
[guide de mise en service](docs/activation-dev-suggestions.md) : configurer la clé
serveur et publier le nouveau code, appliquer la migration, puis promouvoir le compte.

La migration n'accorde le rôle Dev à aucun compte automatiquement. Dans le SQL Editor Supabase,
identifier un compte administrateur existant, puis le promouvoir en remplaçant `123` par son ID :

```sql
SELECT id, nom, nom_boutique, role FROM public.users WHERE role = 'admin' AND est_actif = true;
UPDATE public.users SET role = 'dev'
WHERE id = 123 AND role = 'admin' AND est_actif = true
RETURNING id, nom_boutique, role;
```

Le mot de passe reste celui du compte. Se reconnecter pour afficher la navigation Dev.
Les Dev peuvent ensuite créer d'autres comptes Dev ou admin depuis l'administration.
Les admins peuvent créer uniquement des artisans et ne peuvent modifier les comptes Dev.
Les comptes Dev et leurs mots de passe sont exclus de la liste des utilisateurs,
y compris pour un Dev connecté, et ne sont pas renvoyés par l'API de cette liste.

5. Lancer l’application

- Démarrer le backend :

```bash
npm run start
```

- Démarrer le frontend :

```bash
npm run dev
```

6. Ouvrir le frontend

- Accéder à `http://localhost:5173`

## 🧪 Scripts utiles

- `npm run dev` : démarre Vite en mode développement
- `npm run build` : génère le build de production
- `npm run ci` : lance Biome, les tests unitaires/E2E, puis le build
- `npm run ci:vercel` : lance les vérifications compatibles avec le build Vercel
- `npm test` : lance les tests unitaires puis E2E
- `npm run test:unit` : lance les tests unitaires Vitest
- `npm run test:e2e:setup` : installe Chromium pour Playwright
- `npm run test:e2e:setup:ci` : installe le shell Chromium headless utilisé par Playwright en CI
- `npm run test:e2e` : lance les tests E2E Playwright
- `npm run vercel:prepare` : prépare les fichiers avant le build Vercel
- `npm run preview` : prévisualisation du build
- `npm run start` : démarre le backend Express localement
- `npm run format` : formate le code avec Biome
- `npm run lint` : lance Biome lint
- `npm run check` : vérifie le projet avec Biome
- `npm run check:fix` : corrige les erreurs Biome automatiquement
- `npm run vercel-build` : build utilisé par Vercel

## ✅ Protection des déploiements

- GitHub Actions exécute `npm run ci` sur chaque Pull Request et chaque push vers `dev`, `main` ou `master`.
- Le workflow GitHub met en cache `node_modules` et les navigateurs Playwright pour accélérer les runs suivants.
- Vercel utilise `npm run vercel-build`, qui lance Biome, les tests unitaires et le build. Les E2E navigateur restent dans GitHub Actions, puis Vercel Deployment Checks peut bloquer la promotion production tant que l'action GitHub n'est pas verte.

## Sauvegarde quotidienne

GitHub Actions sauvegarde la base PostgreSQL complète chaque jour à **22 h, heure de Paris**.
Chaque archive est chiffrée et conservée comme artefact pendant **7 jours**.
Configurer `SUPABASE_DB_URL` et `SUPABASE_BACKUP_PASSPHRASE` dans les secrets Actions,
puis suivre le [guide de sauvegarde et restauration](docs/sauvegarde-base.md).

## 🔌 API disponibles

### Authentification

- `POST /api/auth/login`
  - Body : `{ nom_boutique, password }`
  - Retourne : `{ token, user }`
- `GET /api/auth/me`
  - Header : `Authorization: Bearer <token>`
  - Retourne : profil de l’utilisateur
- `POST /api/auth/change-password`
  - Body : `{ newPassword, currentPassword }`
  - Permet de changer le mot de passe

### Ventes

- `POST /api/ventes` : création d’une vente
- `GET /api/ventes` : récupération des ventes
- `PUT /api/ventes/:id` : modification d’une vente
- `DELETE /api/ventes/:id` : suppression d’une vente
- `GET /api/ventes/notes/:date` renvoie la note de la date `YYYY-MM-DD` sous la forme `{ note }`.
- `PUT /api/ventes/notes/:date` enregistre et renvoie `{ note }`. La note est partagée entre les utilisateurs connectés. Elle accepte jusqu’à 2 000 caractères et une chaîne vide permet de l’effacer.

### Rapports

- `GET /api/rapports` : rapports globaux et mensuels
- `GET /api/rapports/mois` : rapports par mois
- `PATCH /api/rapports/ventes/:venteId/artisans/:artisanId/argent-recupere` reçoit et renvoie `{ argent_recupere }`.
  Seul l’artisan concerné peut confirmer sa part (`true`). Les admins et Dev peuvent annuler la confirmation (`false`).

### Administration

- `GET /api/admin/users` : liste des utilisateurs
- `DELETE /api/admin/users/:id` : archivage / désactivation d’un utilisateur
- `PATCH /api/admin/users/:id/reactivate` : désarchivage / réactivation d’un utilisateur
- `PUT /api/admin/users/:id` : mise à jour d’un utilisateur
- `POST /api/admin/users` : création d’un utilisateur

### Suggestions

- `POST /api/suggestions` : envoyer `{ titre, description }`, pour tout utilisateur connecté.
  Titre obligatoire de 1 à 120 caractères, description obligatoire de 1 à 2000 caractères.
  L'auteur et le statut initial `nouvelle` sont déterminés par le serveur.
- `GET /api/suggestions` : liste privée Dev, avec `page`, `limit` (20 par défaut, 100 maximum),
  `statut`, `date_debut`, `date_fin` (jours inclusifs en heure de Paris) et `ordre` (`asc` ou `desc`).
- `GET /api/suggestions/mes` : mêmes filtres et pagination, pour les suggestions de l'utilisateur
  connecté uniquement. L'auteur provient de la session ; un auteur fourni dans la requête est ignoré.
- `PATCH /api/suggestions/:id/statut` : traitement Dev avec `{ statut }` ; valeurs acceptées :
  `nouvelle`, `en_cours`, `acceptee`, `refusee`, `terminee`.

Le formulaire et la section « Mes suggestions » sont accessibles sur `/suggestions`. Chaque auteur
peut consulter l'état de ses propositions et actualiser sa liste, en lecture seule.
La liste complète et les filtres se trouvent sur
`/dev/suggestions`, réservé aux Dev. Le détail s'ouvre dans la liste ; un changement de statut
n'est enregistré qu'après clic sur « Appliquer ». Le contenu d'une suggestion n'est pas copié
dans les logs accessibles aux administrateurs.

## 🧾 Schéma de base de données

Le fichier `supabase-schema.sql` déclare :

- `users` : comptes, rôles, état actif, mot de passe, date de fin pour accès temporaire
- `ventes` : en-têtes de vente avec paiement, vendeur et date
- `vente_articles` : lignes d’articles vendus, avec quantité, prix et artisan attribué par ligne
- `vente_notes_journalieres` contient la note partagée de chaque journée.
- `vente_recuperations_especes` contient une confirmation par vente et par artisan.
- `parametres` : paramètres système, notamment les taux de commission
- `action_logs` : journalisation des actions utilisateur et erreurs
- `suggestions` : titre, description, auteur, dates et statut de traitement

## 🔐 Rôles et autorisations

- `dev` : tous les droits admin, création de comptes privilégiés et traitement privé des suggestions
- `admin` : accès à la page Admin et gestion des artisans, sans accès à la liste des suggestions
- `permanent` : accès complet à la caisse et aux rapports
- `temporaire` : accès limité avec date d’expiration possible

La hiérarchie est `dev > admin > permanent/temporaire`. Le backend relit le rôle et l'état
actuels du compte à chaque requête ; un ancien token ne conserve pas des privilèges retirés.
Tous ces rôles peuvent envoyer une suggestion. Les comptes admin/dev ne sont pas des artisans
commissionnés et restent protégés de l'archivage depuis l'interface.

Les commissions des invités (`temporaire`) s'appliquent à tous les moyens de paiement :
carte bancaire, espèces et chèques. Celles des permanents s'appliquent uniquement aux
paiements par carte bancaire. Cette assiette reste identique avec un taux général ou personnalisé.

Chaque feuille artisan des exports Excel comprend une partie « À facturer » :

- Permanent : ventes CB moins frais CB.
- Invité sans taux personnalisé : ventes CB moins frais de fonctionnement calculés uniquement
  sur ces ventes CB, au taux général des invités.
- Invité avec taux personnalisé, même à 0 % : toutes les ventes moins les frais de fonctionnement
  (toutes les commissions).

La ligne « TOTAL À FACTURER » additionne les ventes retenues et les frais déduits, arrondis au
centime. Sans ventes CB, les frais et le total à facturer d'un invité sans taux personnalisé
sont nuls. Cette règle de facturation est distincte du calcul des commissions des rapports.

## 📄 Notes importantes

- Le frontend stocke le `token` JWT et les données utilisateur dans `localStorage`
- Le backend vérifie le token pour chaque route protégée
- Les utilisateurs temporaires dont `date_fin` est dépassée ne peuvent plus se connecter
- La clé `JWT_SECRET` doit être sécurisée en environnement de production

## 📍 Déploiement Vercel

La configuration `vercel.json` expose :

- `api/*` vers `api/index.cjs`
- toutes les autres routes vers `index.html`

Sur Vercel, le build front-end est généré par `npm run vercel-build`.

## 🧰 Fichiers importants

- `src/main.js`
- `src/router/index.js`
- `src/store/auth.js`
- `src/services/api.js`
- `api/index.cjs`
- `api/authController.cjs`
- `api/models.cjs`
- `supabase-schema.sql`
- `vercel.json`

## 📌 Exemple de comptes de démonstration

Le seed initial crée plusieurs utilisateurs avec le mot de passe `password123` :

- `Administration` (admin)
- `Atelier Marcel` (permanent)
- `Boutique Sophie` (permanent)
- `Creation Jean` (permanent)
- `Echoppe Lucas` (temporaire)
- `Atelier Emma` (temporaire)

---

Pour toute question liée au projet ou pour ajouter des améliorations, consultez le code des contrôleurs dans `api/` et des vues dans `src/views/`.
