# Etapa de build: compila shared, frontend y backend, y deja solo dependencias de producción.
FROM node:24-slim AS build
WORKDIR /app
COPY . .
RUN npm ci
RUN npm run build
RUN npm prune --omit=dev

# Etapa final: el backend sirve también el build de React (../frontend/dist).
FROM node:24-slim
WORKDIR /app
COPY --from=build /app /app
WORKDIR /app/backend
ENV NODE_ENV=production
CMD ["node", "dist/server.js"]
