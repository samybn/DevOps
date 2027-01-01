# Étape 1 : construire le frontend
FROM node:22-bookworm-slim AS build

WORKDIR /app

# Copier les fichiers npm et le lockfile
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json

# Installer les dépendances verrouillées du frontend
RUN npm ci --workspace=frontend --include-workspace-root=false

# Installer explicitement le module natif Rollup Linux GNU (si absent du lockfile Windows)
RUN if [ ! -d node_modules/@rollup/rollup-linux-x64-gnu ]; then \
      ROLLUP_VERSION="$(node -p "require(require.resolve('rollup/package.json', { paths: ['.', './frontend'] })).version")" \
      && npm install --no-save --package-lock=false "@rollup/rollup-linux-x64-gnu@${ROLLUP_VERSION}"; \
    fi

# Copier le code source du frontend
COPY frontend ./frontend

# Construire l'application React
RUN npm run build --workspace=frontend

# Étape 2 : servir les fichiers avec Nginx
FROM nginx:alpine

COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

COPY --from=build /app/frontend/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]