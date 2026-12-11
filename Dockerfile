# Один образ: сервер отдаёт API и собранный web на одном origin, порт — из PORT.
# Без внешних зависимостей: данные в памяти процесса.

# Версия Node — та же, что в mise.toml.
FROM node:26.13.0-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY contract/package.json contract/
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci --ignore-scripts && npm rebuild esbuild
COPY server server
COPY web web
RUN npm run build

FROM node:26.13.0-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY contract/package.json contract/
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci --omit=dev --ignore-scripts --workspace server && npm cache clean --force
COPY --from=build /app/server/dist server/dist
COPY --from=build /app/web/dist web/dist
ENV PORT=8080 WEB_DIR=/app/web/dist
EXPOSE 8080
USER node
CMD ["node", "server/dist/index.js"]
