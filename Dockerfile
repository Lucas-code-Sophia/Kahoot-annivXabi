FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY *.ts *.tsx *.js *.css *.html tsconfig.json ./
COPY public public
RUN npm run build && npm prune --offline --omit=dev --no-audit
FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
RUN mkdir /data && chown node /data
COPY --from=build --chown=node:node /app/node_modules node_modules
COPY --from=build --chown=node:node /app/dist dist
COPY --chown=node:node package.json start-container.mjs password.ts media.ts server.ts config.ts model.ts seed.ts 001.sql ./
ENV PORT=3000 DB=/data/party.sqlite SECURE_COOKIE=1
USER node
EXPOSE 3000
CMD ["node","start-container.mjs"]
