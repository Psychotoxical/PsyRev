# PsyRev API server: the upstream server image (Rust server unchanged) with the
# PsyRev basic-folders organizer (per-account folder sharing) and its catalogs.
# Build context = repo root:  docker build -f deploy/docker/psyrev-server.Dockerfile -t psyrev-server .
ARG CLAPSHOT_VERSION=0.12.1
FROM debian:trixie-slim AS catalogs
# Optional apt mirror, e.g. --build-arg DEBIAN_MIRROR=http://ftp.de.debian.org
ARG DEBIAN_MIRROR=
RUN if [ -n "$DEBIAN_MIRROR" ]; then sed -i "s|http://deb.debian.org|$DEBIAN_MIRROR|g" /etc/apt/sources.list.d/debian.sources; fi
RUN apt-get -qy update >/dev/null && apt-get -qy install gettext make >/dev/null
COPY i18n /build/i18n
COPY organizer/basic_folders/organizer /build/organizer/basic_folders/organizer
RUN make -C /build/i18n compile-organizer

FROM ghcr.io/elonen/clapshot-server:${CLAPSHOT_VERSION}
ARG SITE=/opt/venvs/clapshot-organizer-basic-folders/lib/python3.13/site-packages/organizer
# The base image runs as www-data; the venv belongs to root.
USER root
RUN rm -rf "${SITE}"
COPY --from=catalogs /build/organizer/basic_folders/organizer "${SITE}"
RUN /opt/venvs/clapshot-organizer-basic-folders/bin/python -m compileall -q "${SITE}"
USER www-data
