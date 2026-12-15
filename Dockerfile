FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM build AS migrate
CMD ["pnpm", "prisma:migrate:deploy"]

FROM node:24-bookworm-slim AS runtime
ENV NODE_ENV=production
ENV COREPACK_HOME=/home/app/.cache/node/corepack
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/* \
	&& corepack enable && groupadd --system app && useradd --system --gid app --home-dir /home/app app \
	&& mkdir -p "$COREPACK_HOME" && corepack prepare pnpm@12.3.4 --activate && chown -R app:app /home/app
COPY --from=build --chown=app:app /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml ./
COPY --from=build --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/dist ./dist
COPY --from=build --chown=app:app /app/prisma/schema.prisma ./prisma/schema.prisma
COPY --from=build --chown=app:app /app/prisma/migrations ./prisma/migrations
COPY --from=build --chown=app:app /app/prisma/import-user-products.cjs ./prisma/import-user-products.cjs
RUN pnpm prune --prod && chown -R app:app /app
USER app
EXPOSE 3001
CMD ["sh", "-c", "if [ \"${RUN_MIGRATIONS_ON_START:-true}\" = \"true\" ]; then ./node_modules/.bin/prisma migrate deploy || exit $?; fi; exec node dist/main.js"]