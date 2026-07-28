# Multi-stage so the runtime image carries no compiler, no dev dependencies and no source.
FROM node:20-alpine AS build
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci
COPY backend/ ./
RUN npm run build

FROM node:20-alpine AS runtime
WORKDIR /app
# argon2 is a native module; it needs libstdc++ present at runtime even though it was compiled during
# the build stage.
RUN apk add --no-cache libstdc++ && addgroup -S nexus && adduser -S nexus -G nexus
COPY backend/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# Never root. A container escape from a process that handles credentials is bad enough without also
# handing over the host.
USER nexus
EXPOSE 4310
# No shell wrapper: node must be PID 1 so it receives SIGTERM directly and can drain connections.
# Wrapped in `sh -c`, the signal goes to the shell and the app is killed mid-request instead.
CMD ["node", "dist/server.js"]
