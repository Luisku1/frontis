FROM node:24.19.0-bookworm-slim@sha256:a9f5f7c91a432850b2a8a7797adf5eadb6c733ceed61167806cee7ea7fbc29df AS base
WORKDIR /srv/frontis

FROM base AS build
RUN npm install -g npm@11.17.0 --no-audit --no-fund
COPY package.json package-lock.json .npmrc ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --no-audit --no-fund
COPY tsconfig.json ./
COPY apps/api/ apps/api/
COPY apps/web/ apps/web/
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /srv/frontis/node_modules ./node_modules
COPY --from=build /srv/frontis/apps/api/dist ./apps/api/dist
COPY --from=build /srv/frontis/apps/web/dist ./apps/web/dist
COPY apps/api/migrations ./apps/api/migrations
COPY package.json ./
RUN install -d -o node -g node /keys/admin /keys/app
USER node
EXPOSE 4107
CMD ["node","apps/api/dist/deploy.js"]
