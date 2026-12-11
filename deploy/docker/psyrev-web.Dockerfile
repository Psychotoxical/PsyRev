# PsyRev web tier: the upstream web image (nginx, proxy snippets, config entrypoint)
# with the PsyRev client in place of the original one.
# Build context = repo root:  docker build -f deploy/docker/psyrev-web.Dockerfile -t psyrev-web .
ARG CLAPSHOT_VERSION=0.12.1
ARG DEBIAN_VER=trixie
FROM node:24-${DEBIAN_VER}-slim AS build
# Optional apt mirror, e.g. --build-arg DEBIAN_MIRROR=http://ftp.de.debian.org
ARG DEBIAN_MIRROR=
RUN if [ -n "$DEBIAN_MIRROR" ]; then sed -i "s|http://deb.debian.org|$DEBIAN_MIRROR|g" /etc/apt/sources.list.d/debian.sources; fi
RUN apt-get -qy update >/dev/null && apt-get -qy install make protobuf-compiler gettext >/dev/null
WORKDIR /build/client
COPY client/package*.json ./
RUN npm ci
COPY client /build/client
COPY protobuf/proto /build/protobuf/proto
COPY protobuf/libs/typescript /build/protobuf/libs/typescript
COPY i18n /build/i18n
RUN make -C /build/protobuf/libs/typescript
RUN make -C /build/i18n compile-client NODE=node
RUN npm run build

FROM ghcr.io/elonen/clapshot-web:${CLAPSHOT_VERSION}
RUN rm -rf /usr/share/clapshot-client/www && mkdir -p /usr/share/clapshot-client/www
COPY --from=build /build/client/dist/ /usr/share/clapshot-client/www/
RUN ln -sf /etc/clapshot_client.conf /usr/share/clapshot-client/www/clapshot_client.conf.json
