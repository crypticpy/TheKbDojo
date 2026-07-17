# --- Stage A: Frontend builder (Next.js) ---
FROM node:20-bookworm-slim AS frontend-builder

WORKDIR /app/frontend
ENV NEXT_TELEMETRY_DISABLED=1 HUSKY=0

# Install dependencies reproducibly
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund

# Build the application
COPY frontend/ ./
RUN npm run build

# Keep only production deps for runtime
RUN npm prune --omit=dev
RUN mkdir -p public

# --- Stage B: Final runtime (Python + Node + Supervisor) ---
FROM python:3.11-slim-bookworm AS runtime

# Base Python and pip settings
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

# Install tini and supervisor; Node runtime is copied from the builder stage
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates tini supervisor \
 && rm -rf /var/lib/apt/lists/*

# Reuse the Node.js distribution from the frontend builder to avoid extra apt repos
COPY --from=frontend-builder /usr/local/bin/node /usr/local/bin/node
COPY --from=frontend-builder /usr/local/lib/node_modules /usr/local/lib/node_modules

# Provide /usr/bin shims for supervisor commands that expect system-level Node
RUN ln -sf /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
 && ln -sf /usr/local/lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx \
 && ln -sf /usr/local/bin/node /usr/bin/node \
 && ln -sf /usr/local/bin/npm /usr/bin/npm \
 && ln -sf /usr/local/bin/npx /usr/bin/npx

# Create non-root user
RUN groupadd -g 10001 appgroup \
 && useradd -r -u 10001 -g appgroup appuser

# ---- Backend: install deps and copy app ----
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app

# ---- Frontend: copy built artifacts and runtime deps ----
WORKDIR /app/frontend
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
COPY --from=frontend-builder /app/frontend/.next ./.next
COPY --from=frontend-builder /app/frontend/public ./public
COPY --from=frontend-builder /app/frontend/package.json ./package.json
COPY --from=frontend-builder /app/frontend/package-lock.json ./package-lock.json
COPY --from=frontend-builder /app/frontend/node_modules ./node_modules
COPY frontend/next.config.mjs ./next.config.mjs

# ---- Supervisor configuration ----
COPY supervisord.conf /etc/supervisor/conf.d/supervisord.conf
RUN chmod 0644 /etc/supervisor/conf.d/supervisord.conf

# ---- Runtime dirs and permissions ----
RUN mkdir -p /app/backend/uploads \
 && chown -R appuser:appgroup /app

USER appuser

EXPOSE 3000

ENTRYPOINT ["/usr/bin/tini","--"]
CMD ["supervisord","-n","-c","/etc/supervisor/conf.d/supervisord.conf"]
