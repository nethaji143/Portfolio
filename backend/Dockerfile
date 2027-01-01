FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml .
COPY src src
RUN mvn -B package

# Select the maintained Ubuntu 24.04 LTS variant explicitly. The unqualified
# 17-jre tag moved to Ubuntu 26.04, whose base includes an unused Pebble binary.
FROM eclipse-temurin:17-jre-noble
USER root
# Build with --pull --no-cache to refresh both the image and archive packages.
# Keep the installed OS packages up to date and fail closed if the fixes
# documented by Ubuntu for CVE-2026-136270 and CVE-2026-150246 are missing.
RUN set -eux; \
    . /etc/os-release; \
    test "$VERSION_ID" = "24.04"; \
    apt-get update; \
    DEBIAN_FRONTEND=noninteractive apt-get -y --with-new-pkgs upgrade; \
    check_version() { \
        installed="$(dpkg-query -W -f='${Version}' "$1")"; \
        dpkg --compare-versions "$installed" ge "$2"; \
    }; \
    check_version libc6 2.39-0ubuntu8.13; \
    check_version libc-bin 2.39-0ubuntu8.13; \
    check_version passwd '1:4.13+dfsg1-4ubuntu3.4'; \
    for pkg in locales libc-gconv-modules-extra; do \
        if [ "$(dpkg-query -W -f='${db:Status-Status}' "$pkg" 2>/dev/null || true)" = installed ]; then \
            check_version "$pkg" 2.39-0ubuntu8.13; \
        fi; \
    done; \
    for pkg in login login.defs; do \
        if [ "$(dpkg-query -W -f='${db:Status-Status}' "$pkg" 2>/dev/null || true)" = installed ]; then \
            check_version "$pkg" '1:4.13+dfsg1-4ubuntu3.4'; \
        fi; \
    done; \
    test ! -e /usr/bin/pebble; \
    test ! -L /usr/bin/pebble; \
    rm -rf /var/lib/apt/lists/*
RUN mkdir -p /deletion-journal && chown 10001:10001 /deletion-journal && chmod 0700 /deletion-journal
WORKDIR /app
COPY --from=build /app/target/portfolio-*.jar app.jar
USER 10001
EXPOSE 8080
ENTRYPOINT ["java","-jar","app.jar"]
