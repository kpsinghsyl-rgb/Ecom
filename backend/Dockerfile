# ─── Build stage ──────────────────────────────────────────────────────────────
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ─── Runtime stage ────────────────────────────────────────────────────────────
FROM node:20-alpine AS runtime
WORKDIR /app

# Create non-root user
RUN addgroup -g 1001 sylcloud && adduser -u 1001 -G sylcloud -s /bin/sh -D sylcloud

# Copy dependencies from builder
COPY --from=builder --chown=sylcloud:sylcloud /app/node_modules ./node_modules
COPY --chown=sylcloud:sylcloud . .

# Create logs dir with correct permissions
RUN mkdir -p logs && chown sylcloud:sylcloud logs

# Drop root
USER sylcloud

EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/api/ready', r => process.exit(r.statusCode===200?0:1)).on('error', ()=>process.exit(1))"

CMD ["node", "src/server.js"]
