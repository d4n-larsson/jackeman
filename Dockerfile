# syntax=docker/dockerfile:1
# jackeman as one static executable (`vo build`) in a minimal image, running as a non-root user. The vo
# it is built with is VO_VERSION's release from GitHub, checked against that release's SHA256SUMS, so any
# host with Docker builds the same (x86_64 or aarch64). Raise VO_VERSION with the vo the code is checked
# with (`vo version`).
#   docker build -t jackeman .
FROM alpine:3.24 AS build
ARG VO_VERSION=0.39.0
# Each download is tried up to 5 times: GitHub's release files fail now and then.
RUN set -eu; a=vo-linux-$(uname -m); cd /tmp; \
    for f in "$a" SHA256SUMS; do \
        for i in 1 2 3 4 5; do \
            wget -q -O "$f" "https://github.com/d4n-larsson/volang/releases/download/v$VO_VERSION/$f" && break; \
            [ "$i" -lt 5 ] || exit 1; sleep 3; \
        done; \
    done; \
    grep " $a\$" SHA256SUMS | sha256sum -c -s; \
    install "$a" /usr/local/bin/vo
WORKDIR /build
COPY src/ src/
RUN vo build -o /jackeman src/main.vo && mkdir -p /app/data

# distroless/static has the CA certificates vo needs to verify oauth2.googleapis.com, and nothing else.
FROM gcr.io/distroless/static-debian12:nonroot
WORKDIR /app
COPY --from=build --chown=nonroot:nonroot /app/data /app/data
COPY --from=build /jackeman /usr/local/bin/jackeman
VOLUME /app/data
ENTRYPOINT ["jackeman"]
CMD ["serve"]
