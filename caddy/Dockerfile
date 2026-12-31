# Build only the official Caddy command and its standard modules.
# Official multi-platform image index digests, not third-party images.
FROM caddy:2.11.9-builder-alpine@sha256:9b3b78b3c3217d80a9c3b1ed0bef225f88a08b13b6ab49d2acb9c25236ce2d8b AS builder
ENV GOTOOLCHAIN=go1.27.5 \
    GOSUMDB=sum.golang.org \
    GOPROXY=https://proxy.golang.org \
    CGO_ENABLED=0
WORKDIR /build
# Build Caddy as a dependency to preserve its real version in Go build info.
# Select upstream releases, not forked replacements or additional plugins.
# The Smallstep upgrade attempts to remove unpatched go-jose/v3 from the graph.
RUN set -eux; \
    test "$(go env GOVERSION)" = go1.27.5; \
    go mod init portfolio-caddy-build; \
    go get github.com/caddyserver/caddy/v2/cmd/caddy@v2.11.9 \
        github.com/smallstep/certificates@v0.31.0 \
        github.com/go-jose/go-jose/v4@v4.1.9 \
        github.com/klauspost/compress@v1.20.2 \
        golang.org/x/net@v0.65.0; \
    test "$(go list -m -f '{{.Version}}' github.com/caddyserver/caddy/v2)" = v2.11.9; \
    go mod verify; \
    mkdir -p /out; \
    go build -mod=readonly -trimpath -ldflags="-s -w" -o /out/caddy github.com/caddyserver/caddy/v2/cmd/caddy; \
    go version -m /out/caddy; \
    /out/caddy version | grep -E '^v2[.]11[.]9( |$)'

FROM caddy:2.11.9-alpine@sha256:ba5419d52b77fc3e52d78418342ed27f009d9d36dbae790d12a5dfbbde1b4ab7
# Use the official runtime's config, paths and built-in CA support.
# Pull security updates from the base's existing Alpine release repositories.
RUN apk upgrade --no-cache
COPY --from=builder /out/caddy /usr/bin/caddy
RUN set -eux; \
    chmod 0755 /usr/bin/caddy; \
    setcap cap_net_bind_service=+p /usr/bin/caddy; \
    caddy version | grep -E '^v2[.]11[.]9( |$)'
