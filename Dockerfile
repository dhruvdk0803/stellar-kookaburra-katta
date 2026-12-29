# syntax=docker/dockerfile:1
# Builds the website and packs it with the server into one small image.
FROM node:24-bookworm-slim AS web
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html vite.config.ts tailwind.config.ts postcss.config.js tsconfig*.json components.json ./
COPY public public
COPY src src
COPY scripts/compress.mjs scripts/
COPY tests tests
COPY supabase/functions/_shared supabase/functions/_shared
# A mistake stops here, before anything reaches the live site.
RUN npx --no-install tsc --noEmit -p tsconfig.app.json && node --test tests/*.test.mjs
RUN npm run build

FROM node:24-bookworm-slim AS server-packages
WORKDIR /build
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund

FROM node:24-bookworm-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4000 DATA_DIR=/data
WORKDIR /app
# Read-only for the program itself: files belong to root, it runs as "node".
COPY --from=server-packages /build/node_modules server/node_modules
COPY server/package.json server/
COPY server/migrations server/migrations
COPY server/scripts server/scripts
COPY server/src server/src
# The few rules the server shares with the website.
COPY src/lib src/lib
COPY src/content src/content
COPY --from=web /build/dist dist
COPY --from=web /build/dist-server dist-server
# Shown at /api/version, so GitHub can tell when a push is live.
ARG KATTA_COMMIT=""
ENV KATTA_COMMIT=$KATTA_COMMIT
USER node
EXPOSE 4000
HEALTHCHECK --interval=20s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:4000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server/src/main.ts"]
