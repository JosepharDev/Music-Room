FROM node:22.22.3-bookworm-slim

ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH

RUN apt-get update \
  && apt-get install --no-install-recommends -y openssl \
  && corepack enable \
  && corepack prepare pnpm@12.10.1 --activate \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package.json pnpm-lock.yaml prisma7.config.ts ./
COPY prisma ./prisma

RUN pnpm install --frozen-lockfile \
  --allow-build=@prisma/engines \
  --allow-build=bcrypt \
  --allow-build=prisma

COPY . .

RUN pnpm exec prisma generate --config ./prisma7.config.ts

EXPOSE 3000

CMD ["sh", "-c", "pnpm exec prisma generate --config ./prisma7.config.ts && pnpm exec prisma migrate deploy --config ./prisma7.config.ts && pnpm run start:dev"]
