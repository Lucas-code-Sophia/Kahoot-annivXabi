FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; npm ci --no-audit --no-fund
COPY *.ts *.tsx *.js *.css *.html tsconfig.json ./
COPY public public
RUN npm run build && npm prune --offline --omit=dev --no-audit
FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir /data && chown node /data
COPY --from=build --chown=node:node /app/node_modules node_modules
COPY --from=build --chown=node:node /app/dist dist
COPY --chown=node:node package.json server.ts config.ts model.ts seed.ts 001.sql ./
ENV PORT=3000 DB=/data/party.sqlite SECURE_COOKIE=1
USER node
EXPOSE 3000
CMD ["node","server.ts"]
