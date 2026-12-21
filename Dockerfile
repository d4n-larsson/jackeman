# syntax=docker/dockerfile:1
# jackeman as one static executable (`vo build`) in a minimal image, running as a non-root user.
# The vo toolchain comes from a build context named "vo": a directory holding the `vo` binary.
#   docker build --build-context vo="$(dirname "$(readlink -f "$(which vo)")")" -t jackeman .
FROM busybox:1.37 AS build
COPY --from=vo vo /usr/local/bin/vo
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
