# Application de gestion des soutenances de doctorat

Portail académique de gestion du cycle de vie des thèses de doctorat destiné aux universités algériennes (Université Abderrahmane Mira — Béjaïa).

Développé en monorepo **npm workspaces** avec **React 19 / TypeScript / Vite / Tailwind CSS** (frontend), **Node.js 22 / Express 5** (backend) et **Supabase** (PostgreSQL + Storage privé), conteneurisé avec **Docker / Nginx** et vérifié par **GitHub Actions (CI/CD)**.

---

## 1. Architecture

```text
DevOps/
├── .github/workflows/
│   ├── ci.yml                 # Lint + tests backend et build frontend sur PR / push main
│   └── cd.yml                 # Build frontend, publication GHCR, smoke-test Docker, webhook déploiement
├── backend/
│   ├── src/
│   │   ├── config/            # Supabase, schéma exact, constantes auth
│   │   ├── middlewares/       # Auth JWT (cookie HttpOnly), rôles, rate limiting, ownership
│   │   ├── modules/           # auth, public, profil, notifications, doctorant, direction,
│   │   │                      # departement, jury, convocations, supervision, admin, scolarite, these, salle
│   │   ├── services/          # règles jury, storage privé (URL signées 60 s), notifications, audit, e-mail
│   │   ├── utils/             # pdf-lib + QR code, hash scrypt, validate Zod, erreurs HTTP
│   │   ├── validators/        # Schémas Zod (these, soutenance, salle, archive)
│   │   ├── app.js             # Application Express (Helmet, trust proxy, routes API)
│   │   └── index.js           # Entrée serveur + scheduler optionnel
│   ├── tests/                 # Suite node:test (unitaires et intégration HTTP)
│   └── Dockerfile
├── frontend/
│   ├── src/
│   │   ├── components/        # Layout (Sidebar, Header avec ⌘K), Auth, UI design system
│   │   ├── context/           # AuthContext
│   │   ├── pages/             # public, auth, doctorant, directeur, departement, jury, scolarite, admin
│   │   └── lib/               # Client API et helpers
│   ├── Dockerfile
│   ├── nginx.conf             # Reverse proxy /api/ & /health, client_max_body_size 50M
│   └── vite.config.ts         # Proxy local vers 127.0.0.1:3000 + manualChunks
├── scripts/
│   └── dev.mjs                # Démarre le backend puis le frontend (attente /health)
├── docker-compose.yml
├── .env.example
└── package.json
```

### Stack technique

| Couche | Technologies |
|---|---|
| Frontend | React 19, TypeScript 5.7, Vite 6, Tailwind CSS 3, React Router 7, Lucide |
| Backend | Node.js 22+, Express 5, Helmet 9, JWT (cookie `HttpOnly`), Multer, `pdf-lib`, `qrcode`, `jszip`, Zod 4 |
| Base de données & fichiers | Supabase (PostgreSQL + 5 buckets Storage privés avec URL signées 60 s) |
| Infra & CI/CD | Docker, Docker Compose, Nginx, GitHub Actions (`ci.yml` & `cd.yml`), GHCR |

---

## 2. Configuration (`.env`)

Copier `.env.example` vers `.env` à la racine du dépôt et renseigner les valeurs :

```bash
cp .env.example .env
```

Variables principales :

- `SUPABASE_URL`, `SUPABASE_SECRET_KEY` : accès cloud Supabase (ne jamais commiter).
- `SUPABASE_BUCKET_*` : `manuscrits`, `rapports-jury`, `proces-verbaux`, `documents-officiels`, `archives`.
- `JWT_SECRET` : secret aléatoire ≥ 16 caractères (générable avec `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`).
- `APP_URL` : URL du frontend (`http://localhost:5173` en local), utilisée pour les liens d'activation/reset et QR codes.
- `COOKIE_SECURE` : `false` en HTTP local, `true` en HTTPS production.
- `EMAIL_PROVIDER` : `mock` (console) ou `sendio` (avec `SENDIO_API_KEY` et `EMAIL_FROM`, dont le domaine doit être vérifié sur send.io).
- `ENABLE_AUTO_JOBS` : `false` par défaut (`true` pour activer le planificateur automatique des tâches de supervision, intervalle configurable via `AUTO_JOBS_INTERVAL_MINUTES`).

---

## 3. Lancement en développement local

### Prérequis
- Node.js 22+ et npm 10+
- Git

### Installation et démarrage

```bash
npm install
npm run dev
```

`npm run dev` lance automatiquement :
1. Le **backend** (`http://localhost:3000`, healthcheck `/health`).
2. Le **frontend** (`http://localhost:5173`), **après** que le backend réponde `200` sur `/health`.

Commandes individuelles disponibles :

```bash
npm run dev:backend
npm run dev:frontend
```

---

## 4. Lancement avec Docker Compose

```bash
docker compose config
docker compose up -d --build
docker compose ps
```

- Application via Nginx : `http://localhost:5173` (proxy `/api/` et `/health` vers `backend:3000`, upload PDF jusqu'à `50M`).
- Arrêt : `docker compose down`.

---

## 5. Principales routes API

| Préfixe | Rôle / usage |
|---|---|
| `/health` | Santé du serveur |
| `/api/public` | Agenda public (`vue_agenda_public`) et vérification QR d'attestation |
| `/api/auth` | Connexion, déconnexion (avec révocation serveur), demande de compte, activation 48 h, reset 30 min (avec rate limiting) |
| `/api/profil`, `/api/notifications` | Profil multi-rôles et cloche de notifications |
| `/api/doctorant` | Tableau de bord, thèse, dépôt manuscrit PDF (≤ 50 Mo, SHA-256, embargo), jury, décision, attestation QR/PDF |
| `/api/direction` | Tableau de bord directeur, prérequis, avis, composition/évaluation/soumission du jury |
| `/api/departement` | Consultation, validation et refus motivé des jurys |
| `/api/jury` | Commissions affectées, lecture manuscrit (URL signée 60 s), dépôt rapport PDF (`multipart/form-data`), séance |
| `/api/scolarite/convocations` | Génération PDF (`pdf-lib` avec accents), envoi unitaire ou groupé, synchronisation des statuts |
| `/api/scolarite/{planification,decisions,archives}` | Planification, décisions/attestations, archivage ZIP scellé |
| `/api/admin/{utilisateurs,regles-jury,supervision}` | Gestion des comptes, versions des règles de jury, supervision et exécution manuelle/auto des jobs |
| `/api/theses`, `/api/salles` | CRUD thèses et salles |

---

## 6. Sécurité intégrée

- Mots de passe hachés en **`scrypt` salé** (migration transparente des anciens hash SHA-256).
- Sessions JWT en **cookie `HttpOnly`**, contrôle de rôle par route (`requireAuth`, `requireRole`), révocation serveur au `logout`.
- **Rate limiting** sur `/api/auth/*` (`429`) et `trust proxy = 1` derrière Nginx.
- En-têtes sécurisés via **Helmet**, fichiers dans des **buckets privés** accessibles uniquement par URL signée temporaire (60 s).
- Validation stricte des PDF (MIME, signature `%PDF-`, intégrité, taille, SHA-256) et des paramètres (`Zod` / UUID).

---

## 7. Tests, lint et CI/CD

### Vérifications locales

```bash
npm run lint -w backend
npm test -w backend
npm run typecheck -w frontend
npm run build -w frontend
```

### Pipelines GitHub Actions

- **CI (`.github/workflows/ci.yml`)** : à chaque PR ou push sur `main`, lance en parallèle `backend` (ESLint + `node --test`) et `frontend` (`tsc -b && vite build`).
- **CD (`.github/workflows/cd.yml`)** : après succès de la CI sur `main`, vérifie le build frontend, construit et publie les images Docker sur **GHCR**, lance un **smoke-test** complet (`backend` + `frontend` Nginx + proxy `/health` & `/api/test`), puis déclenche les webhooks de déploiement si `DEPLOY_WEBHOOK_BACKEND` / `DEPLOY_WEBHOOK_FRONTEND` sont configurés.
