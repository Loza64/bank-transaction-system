FROM node:22-alpine AS builder

RUN apk add --no-cache python3 make g++ libc6-compat
RUN corepack enable && corepack prepare pnpm@12.14.0 --activate

WORKDIR /app

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml ./

RUN pnpm install --frozen-lockfile

COPY . .

RUN pnpm db:generate

RUN pnpm test

RUN pnpm build

FROM node:22-alpine AS runner

ENV NODE_ENV=production

RUN addgroup -S nodejs && adduser -S bank -G nodejs
WORKDIR /app

COPY --from=builder /app/build ./build
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/prisma.config.ts ./prisma.config.ts
COPY --from=builder /app/src/shared/config/database-url.ts ./src/shared/config/database-url.ts

USER bank
EXPOSE 4500

CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && node build/index"]
