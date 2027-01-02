# The image of the viewer. It is built from the root of the repository:
#   docker build --file packages/viewer/Dockerfile --tag kaducreds-viewer .
ARG NODE=node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33

FROM $NODE AS tools
WORKDIR /app
RUN npm install --global pnpm@12.31.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/kaducreds/package.json packages/kaducreds/
COPY packages/viewer/package.json packages/viewer/

FROM tools AS build
RUN pnpm install --frozen-lockfile --filter @kaducreds/viewer...
COPY tsconfig.base.json ./
COPY packages packages
RUN pnpm --filter @kaducreds/viewer build

FROM tools AS dependencies
RUN pnpm install --frozen-lockfile --prod --filter @kaducreds/viewer...

FROM $NODE
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 XDG_CACHE_HOME=/cache
# The structure of the repository is kept: Node.js does not run the TypeScript of `node_modules`.
COPY --from=dependencies /app ./
COPY LICENSE NOTICE ./
COPY packages/kaducreds packages/kaducreds
COPY packages/viewer packages/viewer
COPY --from=build /app/packages/viewer/dist packages/viewer/dist
# The European lists. With a volume, they are not asked for again when the container is changed.
RUN mkdir /cache && chown node:node /cache
VOLUME /cache
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD ["wget", "--quiet", "--spider", "http://127.0.0.1:8080/healthz"]
CMD ["node", "packages/viewer/src/server/main.ts"]
