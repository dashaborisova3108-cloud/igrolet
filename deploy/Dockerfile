# syntax=docker/dockerfile:1
FROM node:24-bookworm-slim AS frontend
WORKDIR /src
COPY quest-player/package.json quest-player/package-lock.json ./quest-player/
COPY web/package.json web/package-lock.json ./web/
RUN npm --prefix quest-player ci --include=dev --no-audit --no-fund \
 && npm --prefix web ci --include=dev --no-audit --no-fund
COPY quest-player ./quest-player
COPY web ./web
COPY shared ./shared
ARG IGROLET_TEAM_DICTATION=false
ENV VITE_USE_PROXY=true VITE_TEAM_DICTATION=$IGROLET_TEAM_DICTATION
RUN npm --prefix web run build

FROM node:24-bookworm-slim AS node-runtime
WORKDIR /src
COPY server/package.json server/package-lock.json ./server/
RUN npm --prefix server ci --omit=dev --no-audit --no-fund

FROM caddy:2 AS edge
FROM python:3.13-slim-bookworm
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates libgomp1 tini \
 && rm -rf /var/lib/apt/lists/* \
 && useradd --system --uid 10001 --create-home igrolet \
 && install -d -o 10001 -g 10001 /data /srv/www /opt/igrolet
COPY --from=edge /usr/bin/caddy /usr/bin/caddy
COPY --from=node-runtime /usr/local/bin/node /usr/local/bin/node
COPY --from=node-runtime /src/server/node_modules /opt/igrolet/server/node_modules
COPY --from=frontend /src/web/dist /srv/www
WORKDIR /opt/igrolet
COPY moderation/requirements.txt ./moderation/requirements.txt
RUN python -m pip install --no-cache-dir --index-url https://download.pytorch.org/whl/cpu torch==2.11.0 \
 && python -m pip install --no-cache-dir -r moderation/requirements.txt \
 && python -m pip check
COPY server ./server
COPY shared ./shared
COPY moderation/demo.py moderation/demo.html moderation/model.py moderation/resources.py moderation/head.json ./moderation/
RUN python -u moderation/resources.py
COPY deploy/Caddyfile deploy/start.sh deploy/health.py deploy/dictation-off.caddy deploy/dictation-on.caddy ./deploy/
ENV PYTHONDONTWRITEBYTECODE=1
USER 10001:10001
EXPOSE 8080 8443
ENTRYPOINT ["/usr/bin/tini", "--", "/bin/bash", "/opt/igrolet/deploy/start.sh"]
HEALTHCHECK --interval=30s --timeout=8s --start-period=150s --retries=3 CMD ["python", "/opt/igrolet/deploy/health.py", "8787", "3001"]
