# Built by GitHub Actions for linux/amd64. The full image has the tools better-sqlite3 may need to compile.
FROM node:22-bookworm AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# The app opens data/redstring.db. Point it at the mounted /data folder so cases survive a redeploy.
RUN npm run build && ln -s /data/redstring.db data/redstring.db

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app ./
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 3000
# Reload the labels first, so a database from an older release gets the current ones.
CMD ["sh", "-c", "node_modules/.bin/tsx scripts/import-labels.ts && exec node_modules/.bin/next start -H 0.0.0.0 -p 3000"]
