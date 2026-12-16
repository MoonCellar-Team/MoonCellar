FROM oven/bun:latest
WORKDIR /app
ENV HUSKY=0

COPY package.json bun.lock ./
COPY apps/web/package.json apps/web/
COPY apps/api/package.json apps/api/
COPY apps/game/package.json apps/game/
COPY packages/schemas/package.json packages/schemas/
RUN bun install --frozen-lockfile

ADD https://raw.githubusercontent.com/P3TERX/GeoLite.mmdb/download/GeoLite2-Country.mmdb /app/geo/GeoLite2-Country.mmdb

COPY . .
RUN bun --filter web build

WORKDIR /app/apps/web
EXPOSE 3111
CMD ["bun", "run", "start"]
