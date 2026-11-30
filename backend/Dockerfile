# Playwright image already includes Chromium + Linux libs (no root/`su` needed).
# Match the `playwright` version in package.json.
FROM mcr.microsoft.com/playwright:v1.65.1-jammy

WORKDIR /app

# Skip a second browser download — use browsers from this image.
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
ENV NODE_ENV=production

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
COPY prisma.config.ts ./
COPY tsconfig.json ./
COPY src ./src
# PDF letterhead icon (tiv-icon.png) — required by documents/logo.ts
COPY assets ./assets

RUN npx prisma generate && npm run build && npm prune --omit=dev

ENV PORT=8080
EXPOSE 8080

CMD ["node", "dist/index.js"]
