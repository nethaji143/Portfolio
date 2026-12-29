# Third-party components and dependencies

Declared versions verified from the current `backend/pom.xml`, `flutter/pubspec.yaml`, Compose files, Dockerfile and scripts. Transitive resolved versions and vulnerabilities must be checked in the actual target build; no claim of current CVE-free versions or complete license review is made. See [Development-Standards.md](Development-Standards.md), [Security.md](Security.md) and [CI-README.md](CI-README.md).

| Component | Declared version | Use | License / official source |
|---|---|---|---|
| Java | 17 target; eclipse-temurin:17-jre-noble | Backend runtime (Ubuntu 24.04 LTS, patched packages) | OpenJDK GPLv2 + Classpath Exception; https://adoptium.net/ |
| Maven | 3.9 image | Build | Apache-2.0; https://maven.apache.org/ |
| Spring Boot parent | 4.2.1 | dependency management, web, JDBC, test | Apache-2.0; https://spring.io/projects/spring-boot |
| Spring Framework/Tomcat/Jackson/Hikari | Boot BOM | web, JSON, connection pool | see BOM and resolved licenses |
| Ubuntu runtime OS | 24.04 LTS; minimum glibc 2.39-0ubuntu8.13 and shadow 1:4.13+dfsg1-4ubuntu3.4 | JRE system packages and CA certificates; see CI-README.md | https://ubuntu.com/security |
| PostgreSQL | 17 image; JDBC 42.7.15 | persistence | PostgreSQL License; https://www.postgresql.org/ |
| springdoc-openapi-starter-webmvc-ui | 3.3.1 | OpenAPI and Swagger UI | Apache-2.0; https://springdoc.org/ |
| Apache POI poi-ooxml | 5.5.1 | XLSX parsing/export | Apache-2.0; https://poi.apache.org/ |
| Inter, Newsreader, Noto Sans Tamil, Noto Serif Tamil (Fontsource packages) | WOFF2 files in `static/fonts/` | Self-hosted web fonts | SIL OFL 1.1 (`static/fonts/LICENSE-*.txt`); https://fontsource.org/ |
| Flutter / Dart | Flutter >=3.47.0 (CI: 3.50.4); Dart >=3.3.0 <4.0.0 | native UI | BSD-3-Clause; https://flutter.dev/ |
| material_ui | 1.0.0 | Flutter Material widgets | https://pub.dev/packages/material_ui/versions/1.0.0 |
| http | ^1.3.0 | Flutter HTTP requests | BSD-3-Clause; https://pub.dev/packages/http |
| url_launcher | ^6.3.1 | Open full web workspace | BSD-3-Clause; https://pub.dev/packages/url_launcher |
| msix | 3.18.0 Windows release script | Store packaging | inspect https://pub.dev/packages/msix/license |
| GnuPG | host-installed | encrypted DB dump | GPL; https://gnupg.org/ |
| Docker/Compose | host-installed | deploy/build | https://docs.docker.com/ |
| Web Crypto | browser-native | AES-GCM/PBKDF2 | https://developer.mozilla.org/en-US/docs/Web/API/Web_Crypto_API |

Generate actual resolved list on a connected host:
```bash
cd backend && mvn dependency:tree -DoutputFile=../dependency-tree.txt
cd ../flutter && flutter pub get && flutter pub deps
```
Keep lockfiles/version pins after validation; review licenses and advisories for the complete dependency graph, base images and platform SDKs. External provider terms are separate from library licenses. Do not commit resolved dependency outputs containing environment-specific paths or secrets; keep generated dependency lists out of source control if they are not required.

## Account integrations

Spring Boot mail sends verification messages. Google API Client verifies native Google ID tokens. Flutter uses google_sign_in. Versions live in backend/pom.xml and flutter/pubspec.lock. See [provider configuration](Deployment-README.md#private-workspace-upgrade).
