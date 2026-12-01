# ---- base: production dependencies only ----
FROM node:26-alpine AS base
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---- test image: `docker compose --profile test run --rm backend-tests` ----
FROM base AS test
ENV NODE_ENV=test
RUN npm ci --include=dev
COPY eslint.config.js .prettierrc.json ./
COPY src ./src
COPY tests ./tests
CMD ["npm", "test"]

# ---- runtime image ----
FROM base AS runtime
COPY src ./src
# The official Node image ships an unprivileged "node" user.
USER node
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=3s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:8000/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
# Run node directly (not through npm) so it receives Docker's stop signal and shuts down cleanly.
# The real client IP behind the nginx proxy comes from X-Forwarded-For ("trust proxy" in src/app.js).
CMD ["node", "src/server.js"]
