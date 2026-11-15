# ---------- Stage 1: source ----------
FROM node:22-alpine AS base
WORKDIR /app
COPY package.json ./
COPY server.js products.json ./
COPY public ./public
COPY tests ./tests

# ---------- Stage 2: test (run by Jenkins with --target test) ----------
FROM base AS test
RUN npm test

# ---------- Stage 3: runtime image ----------
FROM node:22-alpine AS runtime
LABEL org.opencontainers.image.title="ShopEase" \
      org.opencontainers.image.description="Cloud-based e-commerce app with Jenkins + Docker blue-green CI/CD on AWS"
ENV NODE_ENV=production PORT=3000
WORKDIR /app
COPY --from=base /app/package.json /app/server.js /app/products.json ./
COPY --from=base /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node", "server.js"]
