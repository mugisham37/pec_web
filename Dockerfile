FROM node:24-alpine AS build
WORKDIR /app
RUN npm install -g pnpm@9.15.9
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
# Baked in at build time (rewrites are resolved by `next build`).
ARG API_ORIGIN
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY
ARG NEXT_PUBLIC_COMPANY_SLUG
ENV API_ORIGIN=$API_ORIGIN NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY NEXT_PUBLIC_COMPANY_SLUG=$NEXT_PUBLIC_COMPANY_SLUG NEXT_TELEMETRY_DISABLED=1
RUN test -n "$API_ORIGIN" || (echo "--build-arg API_ORIGIN is required" && false)
RUN pnpm build

FROM node:24-alpine
WORKDIR /app
ARG API_ORIGIN
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1 API_ORIGIN=$API_ORIGIN
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
