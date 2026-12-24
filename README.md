# Application de gestion des soutenances de doctorat

Portail académique de gestion du cycle de vie des thèses de doctorat destiné aux universités algériennes.

L'application est développée avec React, TypeScript, Node.js, Express et Supabase. Elle est organisée en monorepo npm workspaces et dispose d'une infrastructure Docker permettant de lancer le frontend et le backend.

**Objectif de cette version :** fournir une infrastructure technique fonctionnelle et une base de travail commune aux développeurs. Les fonctionnalités métier du backend, l'authentification et l'intégration complète des pages frontend restent à développer collectivement.

---

## 1. Architecture du projet

```text
DevOps/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   └── supabase.js
│   │   ├── app.js
│   │   └── index.js
│   ├── tests/
│   │   └── health.test.js
│   ├── Dockerfile
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css
│   ├── Dockerfile
│   ├── nginx.conf
│   ├── index.html
│   └── package.json
│
├── docker-compose.yml
├── .dockerignore
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
└── README.md
```

### Technologies utilisées

| Technologie | Utilisation |
|---|---|
| React 19 | Interface utilisateur |
| TypeScript | Typage du frontend |
| Vite | Construction et développement frontend |
| Tailwind CSS | Styles et interface |
| Node.js 22 | Environnement backend |
| Express 5 | Serveur et API REST |
| Supabase | PostgreSQL et Storage |
| Nginx | Serveur frontend et reverse proxy |
| Docker | Conteneurisation |
| Docker Compose | Orchestration des conteneurs |

---

## 2. Architecture Docker

L'application utilise deux conteneurs principaux :

- `frontend` : contient l'application React compilée et servie par Nginx.
- `backend` : contient l'application Node.js et Express.

Supabase reste un service cloud externe. Il n'est pas nécessaire de lancer un conteneur Supabase pour utiliser cette architecture.

### Schéma de communication

```text
Navigateur
    |
    | http://localhost:5173
    v
Frontend React + Nginx
    |
    | /api/*
    v
Backend Node.js + Express
    |
    | Requêtes sécurisées côté serveur
    v
Supabase
    |
    ├── PostgreSQL
    └── Storage
```

### Ports utilisés

| Service | Port local |
|---|---|
| Frontend | 5173 |
| Backend | 3000 |

Adresses :

- Frontend : http://localhost:5173
- Backend : http://localhost:3000
- Healthcheck : http://localhost:3000/health
- Healthcheck via Nginx : http://localhost:5173/health

Nginx transmet les requêtes commençant par `/api/` au backend.

Les futures routes métier devront utiliser le préfixe `/api/`.

**Important :** les routes métier ne sont pas encore implémentées. La route `/health` sert uniquement à vérifier le fonctionnement du serveur.

---

## 3. Prérequis

Installer les outils suivants :

- Git
- Node.js version 22 recommandée
- npm version 10 ou supérieure
- Docker Desktop
- WSL2 sous Windows si nécessaire

Vérifier les installations :

```bash
node -v
npm -v
git --version
docker --version
docker compose version
```

Docker Desktop doit être démarré avant l'utilisation des commandes Docker.

---

## 4. Récupération et installation du projet

Cloner le dépôt :

```bash
git clone https://github.com/samybn/DevOps.git
```

Accéder au projet :

```bash
cd DevOps
```

Récupérer la branche de travail :

```bash
git switch feature/docker-backend
```

Installer les dépendances :

```bash
npm install
```

Le projet utilise npm workspaces. Les dépendances du frontend et du backend sont gérées depuis le fichier `package.json` situé à la racine.

---

## 5. Lancement en développement sans Docker

### Frontend

Depuis la racine du projet :

```bash
npm run dev --workspace=frontend
```

Le frontend est normalement accessible à l'adresse :

```text
http://localhost:5173
```

### Backend

Ouvrir un deuxième terminal :

```bash
npm run dev --workspace=backend
```

Le backend démarre sur :

```text
http://localhost:3000
```

Vérifier son fonctionnement :

```text
http://localhost:3000/health
```

**Remarque :** le proxy Nginx est utilisé dans l'environnement Docker. La configuration du proxy Vite pour le développement local devra être prévue lors de l'intégration des appels API.

---

## 6. Lancement avec Docker

Docker constitue le mode de lancement commun recommandé pour l'équipe.

### Étape 1 : préparer les variables d'environnement

Créer le fichier `.env` à partir du modèle.

Sous PowerShell :

```powershell
Copy-Item .env.example .env
```

Sous Linux ou macOS :

```bash
cp .env.example .env
```

Renseigner les informations de connexion au projet Supabase dans le fichier `.env`.

Ne jamais envoyer ce fichier sur GitHub.

### Étape 2 : construire les images

```bash
docker compose build
```

### Étape 3 : démarrer les conteneurs

```bash
docker compose up -d
```

Pour reconstruire les images et démarrer les services :

```bash
docker compose up -d --build
```

### Étape 4 : vérifier les conteneurs

```bash
docker compose ps
```

Le backend doit afficher l'état `healthy`.

### Étape 5 : consulter les journaux

Tous les services :

```bash
docker compose logs
```

Backend :

```bash
docker compose logs -f backend
```

Frontend :

```bash
docker compose logs -f frontend
```

### Étape 6 : arrêter les services

```bash
docker compose down
```

Cette commande arrête et supprime les conteneurs et le réseau du projet.

---

## 7. Configuration Supabase

Supabase est utilisé comme service externe pour :

- La base de données PostgreSQL.
- Le stockage des manuscrits.
- Le stockage des rapports de jury.
- Le stockage des procès-verbaux.
- Les documents administratifs.
- Les archives.

### Variables d'environnement

Le fichier `.env.example` contient le modèle suivant :

```dotenv
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SECRET_KEY=your_supabase_secret_key

SUPABASE_BUCKET_MANUSCRITS=manuscrits
SUPABASE_BUCKET_RAPPORTS_JURY=rapports-jury
SUPABASE_BUCKET_PROCES_VERBAUX=proces-verbaux
SUPABASE_BUCKET_DOCUMENTS_OFFICIELS=documents-officiels
SUPABASE_BUCKET_ARCHIVES=archives
```

Chaque développeur doit renseigner les variables nécessaires dans son fichier `.env` local.

### Buckets Storage prévus

| Bucket | Fonction |
|---|---|
| `manuscrits` | Stockage des thèses et mémoires |
| `rapports-jury` | Stockage des rapports d'expertise |
| `proces-verbaux` | Stockage des PV signés |
| `documents-officiels` | Convocations et documents administratifs |
| `archives` | Conservation des archives numériques |

Les buckets devront être créés dans le projet Supabase et configurés selon les règles de sécurité définies par l'équipe.

### Sécurité Supabase

- La clé secrète Supabase est réservée au backend.
- Ne jamais placer une clé secrète dans le frontend.
- Ne jamais enregistrer les identifiants dans les fichiers source.
- Le fichier `.env` doit rester local et ignoré par Git.
- Les fichiers privés doivent être accessibles après vérification des autorisations côté backend.
- Les noms des buckets dans les variables d'environnement ne créent pas automatiquement les buckets dans Supabase.

### Base de données

Le client Supabase est déjà configuré dans :

```text
backend/src/config/supabase.js
```

La connexion au projet Supabase a été testée avec succès dans l'environnement initial.

Le schéma SQL et les relations de la base de données pourront évoluer selon les décisions communes de l'équipe.

Avant de développer les fonctionnalités métier, les développeurs doivent se coordonner sur :

- Les noms des tables.
- Les noms et types des colonnes.
- Les relations entre les tables.
- Les contraintes et règles de validation.
- Les règles d'accès aux données.

**Aucune structure de base de données ne doit être modifiée sans coordination avec les autres membres.**

---

## 8. Organisation et développement du backend

Le backend est volontairement laissé dans une structure initiale et neutre.

Les fonctionnalités métier doivent être développées progressivement par les membres de l'équipe.

### Structure recommandée

```text
backend/src/
├── config/
│   └── supabase.js
│
├── modules/
│   ├── doctorant/
│   │   ├── routes.js
│   │   ├── controller.js
│   │   └── service.js
│   │
│   ├── direction/
│   │   ├── routes.js
│   │   ├── controller.js
│   │   └── service.js
│   │
│   ├── departement/
│   │   ├── routes.js
│   │   ├── controller.js
│   │   └── service.js
│   │
│   ├── jury/
│   │   ├── routes.js
│   │   ├── controller.js
│   │   └── service.js
│   │
│   ├── scolarite/
│   │   ├── routes.js
│   │   ├── controller.js
│   │   └── service.js
│   │
│   └── admin/
│       ├── routes.js
│       ├── controller.js
│       └── service.js
│
├── app.js
└── index.js
```

Cette structure est une organisation recommandée. Les dossiers métier sont à créer progressivement.

### Rôle des fichiers

- `routes.js` : déclaration des routes API.
- `controller.js` : réception des requêtes et construction des réponses HTTP.
- `service.js` : logique métier et accès aux données.
- `config/supabase.js` : configuration du client Supabase.
- `app.js` : configuration Express et enregistrement des routes.
- `index.js` : démarrage du serveur.

### Convention des routes API

| Module | Préfixe |
|---|---|
| Doctorant | `/api/doctorant` |
| Direction | `/api/direction` |
| Département | `/api/departement` |
| Jury | `/api/jury` |
| Scolarité | `/api/scolarite` |
| Administration | `/api/admin` |

Exemples de routes futures :

```text
GET    /api/doctorant/these
GET    /api/doctorant/manuscrits
POST   /api/doctorant/manuscrits

GET    /api/jury/theses
POST   /api/jury/rapports

GET    /api/scolarite/soutenances
POST   /api/scolarite/planification
```

Ces exemples définissent des conventions de travail. Ils ne signifient pas que ces routes sont déjà disponibles.

### Organisation des responsabilités

Chaque module doit rester indépendant autant que possible. Les routes de chaque module seront enregistrées dans `app.js` lors de leur intégration.

Les fonctionnalités transversales, comme l'authentification, les permissions et la gestion des erreurs, devront être définies collectivement afin d'éviter les implémentations contradictoires.

---

## 9. Intégration du frontend avec le backend

Le frontend React doit communiquer avec le backend à travers des requêtes HTTP.

Le principe général est le suivant :

```text
Composant React
      |
      | Requête HTTP
      v
API Express
      |
      | Contrôles et logique métier
      v
Service métier
      |
      | Requête Supabase
      v
Base de données / Storage
```

### Exemple d'appel API futur

```typescript
const response = await fetch('/api/doctorant/these', {
  method: 'GET',
  headers: {
    'Content-Type': 'application/json',
  },
});

if (!response.ok) {
  throw new Error('Erreur lors de la récupération de la thèse');
}

const data = await response.json();
```

Les données statiques et fictives présentes dans les pages devront être remplacées progressivement par les réponses de l'API.

Les composants visuels et le design frontend existant doivent être conservés, sauf modification nécessaire à l'intégration.

**Important :** aucune authentification de compte ni protection métier des routes n'est actuellement implémentée. Ces éléments devront être définis et développés par l'équipe.

---

## 10. Répartition du travail entre les quatre membres

Le développement est organisé en quatre modules fonctionnels.

### Membre 1 — Doctorant

- Tableau de bord.
- Gestion du dossier de thèse.
- Dépôt et historique des manuscrits.
- Consultation du jury.
- Décisions.
- Attestations.
- Notifications.

### Membre 2 — Direction et département

- Gestion des doctorants encadrés.
- Consultation des thèses.
- Proposition et composition des jurys.
- Contrôle d'éligibilité.
- Validation et refus des propositions.

### Membre 3 — Jury

- Consultation des thèses attribuées.
- Lecture des manuscrits.
- Rapports d'expertise.
- Dépôt et remplacement des rapports.
- Consultation des séances.

### Membre 4 — Scolarité et administration

- Planification.
- Gestion des salles.
- Convocations.
- Déroulement des soutenances.
- Décisions et PV.
- Archives.
- Gestion des utilisateurs.
- Règles du jury.
- Statistiques et supervision.

### Règles de collaboration

1. Chaque membre travaille dans son module.
2. Les préfixes des routes API doivent être respectés.
3. Les tables communes ne doivent pas être modifiées sans coordination.
4. Les clés Supabase restent privées.
5. Chaque fonctionnalité doit être testée avant intégration.
6. Les changements dans les fichiers communs doivent être communiqués aux autres membres.
7. Le design frontend existant doit être conservé.
8. Les modules doivent respecter les mêmes conventions de réponses API et de gestion des erreurs.
9. Les décisions concernant l'authentification et les permissions doivent être coordonnées.
10. Toute modification de la configuration Docker ou Nginx doit être communiquée à l'équipe.

---

## 11. Tests et vérifications

### Tests backend

```bash
npm test --workspace=backend
```

### Vérification ESLint

```bash
npm run lint --workspace=backend
```

### Construction frontend

```bash
npm run build --workspace=frontend
```

### Vérification Docker

```bash
docker compose config
docker compose build
docker compose up -d
docker compose ps
```

### Vérification du backend

```bash
curl http://localhost:3000/health
```

### Vérification via Nginx

```bash
curl http://localhost:5173/health
```

La route `/health` doit renvoyer une réponse JSON avec un statut `ok`.

---

## 12. Dépannage

### Le port 3000 ou 5173 est déjà utilisé

Arrêter le programme utilisant le port ou modifier le port publié dans `docker-compose.yml`.

### Le backend n'est pas Healthy

Consulter les journaux :

```bash
docker compose logs backend
```

Vérifier notamment le démarrage du serveur et la route `/health`.

### Le frontend ne s'affiche pas

Consulter :

```bash
docker compose logs frontend
```

Vérifier la construction Vite et la configuration Nginx.

### Reconstruire les images

```bash
docker compose down
docker compose build --no-cache
docker compose up -d
```

### Vérifier l'état des services

```bash
docker compose ps
```

### Vérifier la configuration Docker

```bash
docker compose config
```

---

## 13. État actuel du projet

### Éléments déjà présents et vérifiés

- Interface React et navigation initiale.
- Backend Express initial.
- Configuration du client Supabase.
- Test de connexion Supabase dans l'environnement initial.
- Route `/health`.
- Tests backend de santé de l'API.
- Configuration ESLint.
- Dockerfile backend.
- Dockerfile frontend.
- Configuration Nginx.
- Docker Compose.
- Variables d'environnement modèles.
- Communication entre le frontend et le backend via Nginx.

### Éléments restant à développer

- Authentification personnalisée et gestion des rôles.
- Gestion des utilisateurs.
- Routes métier de chaque module.
- Services et contrôleurs métier.
- Connexion des pages frontend aux API.
- Adaptation des requêtes au schéma définitif de la base de données.
- Gestion fonctionnelle des fichiers Supabase Storage.
- Tests unitaires et d'intégration des fonctionnalités métier.
- Gestion des permissions et de la sécurité applicative.

**L'infrastructure Docker a été construite et testée. Cela ne signifie pas que les fonctionnalités métier, l'authentification ou l'intégration complète de Supabase sont déjà opérationnelles.**

---

## 14. Commandes essentielles à retenir

| Action | Commande |
|---|---|
| Installer les dépendances | `npm install` |
| Lancer frontend local | `npm run dev --workspace=frontend` |
| Lancer backend local | `npm run dev --workspace=backend` |
| Construire Docker | `docker compose build` |
| Démarrer Docker | `docker compose up -d` |
| Reconstruire et démarrer | `docker compose up -d --build` |
| Vérifier les conteneurs | `docker compose ps` |
| Voir les logs | `docker compose logs -f` |
| Arrêter Docker | `docker compose down` |
| Tester backend | `npm test --workspace=backend` |
| Vérifier le code | `npm run lint --workspace=backend` |

---

**Projet :** Application de gestion des soutenances de doctorat.

**Organisation :** développement collaboratif en quatre modules fonctionnels.

**Infrastructure :** Docker Compose, React, Node.js, Express, Nginx et Supabase.

**Objectif :** disposer d'une base technique commune permettant aux développeurs de construire et d'intégrer progressivement les fonctionnalités métier.