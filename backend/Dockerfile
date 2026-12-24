FROM node:22-alpine

WORKDIR /app

# Copier les fichiers npm et le lockfile
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json

# Installer les dépendances verrouillées du backend
RUN npm ci --workspace=backend --include-workspace-root=false --omit=dev

# Copier le code source
COPY backend ./backend

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["npm", "run", "start", "--workspace=backend"]