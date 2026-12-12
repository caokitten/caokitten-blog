FROM node:24-bookworm-slim
WORKDIR /app
ENV ASTRO_TELEMETRY_DISABLED=1
RUN npm install -g pnpm@12.14.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && mkdir -p data backups && chown node:node data backups
USER node
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4321
CMD ["sh","-c","node src/server/seed.ts && exec node dist/server/entry.mjs"]
