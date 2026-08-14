FROM node:22-slim

# Python für die Python-Sandbox-Runs
RUN apt-get update && apt-get install -y --no-install-recommends python3 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --legacy-peer-deps
COPY server.js sandbox-runner.js ./

ENV NODE_ENV=production
EXPOSE 4021
CMD ["node", "server.js"]
