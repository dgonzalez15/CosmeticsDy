# ---- Build Next.js ----
FROM node:20-bookworm-slim AS next_builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY next.config.js tsconfig.json next-env.d.ts ./
COPY app ./app
COPY components ./components
COPY lib ./lib
COPY styles ./styles
COPY public ./public
COPY scripts ./scripts
COPY db ./db

RUN npm run build

# ---- Runtime (Next + FastAPI) ----
FROM python:3.11-slim AS runner

RUN apt-get update \
    && apt-get install -y --no-install-recommends curl ca-certificates \
    && curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY --from=next_builder /app/.next ./.next
COPY --from=next_builder /app/public ./public
COPY --from=next_builder /app/next.config.js ./

# Python backend
COPY main.py ./

# Script de inicio
COPY docker-start.sh ./
RUN chmod +x docker-start.sh

# Railway expone sólo $PORT al exterior; FastAPI corre interno.
EXPOSE 3000 5000

ENV NODE_ENV=production

CMD ["./docker-start.sh"]