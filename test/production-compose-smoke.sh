#!/usr/bin/env bash
# Hosted CI only. Exercise production Compose with loopback-only runner port bindings.
set -euo pipefail
if [[ "${GITHUB_ACTIONS:-}" != "true" || "${RUNNER_ENVIRONMENT:-}" != "github-hosted" ]]; then
  echo "Run only on a disposable GitHub-hosted CI runner; production ports and data must never be touched." >&2
  exit 2
fi
cd "$(dirname "$0")/.."
project="portfolio-prod-ci-${GITHUB_RUN_ID:?}-${GITHUB_RUN_ATTEMPT:?}"
[[ "$project" =~ ^portfolio-prod-ci-[0-9]+-[0-9]+$ ]]
# Do not read the local .env or inherit production credentials.
export POSTGRES_PASSWORD="$(openssl rand -hex 24)"
export PORTFOLIO_ADMIN_USER=ci-admin
export PORTFOLIO_ADMIN_PASSWORD="$(openssl rand -hex 24)"
export PORTFOLIO_IMAGE=portfolio:ci PORTFOLIO_DOMAIN=localhost
export PORTFOLIO_VAULT_ENABLED=false PORTFOLIO_SWAGGER_ENABLED=false
export GOOGLE_CLIENT_ID= GOOGLE_CLIENT_SECRET= GOOGLE_REDIRECT_URI= PORTFOLIO_FROM=
export SPRING_MAIL_HOST= SPRING_MAIL_USERNAME= SPRING_MAIL_PASSWORD= PORTFOLIO_INTEGRATION_KEY=
# Exercise the production defaults themselves, not a test-only network replacement.
unset PORTFOLIO_PROXY_IP PORTFOLIO_APP_PROXY_IP PORTFOLIO_PROXY_SUBNET PORTFOLIO_CADDY_IMAGE
production=(docker compose --env-file /dev/null -p "$project" -f compose.yaml -f compose.prod.yaml)
compose=("${production[@]}" -f test/compose.prod-ci.yaml)
# Check both rendered configurations: production keeps its public 80/443 bindings;
# CI replaces only the host bind address, never port numbers, protocols or services.
python3 - "$project" <<'PY_CONFIG'
import json
import subprocess
import sys

base = ["docker", "compose", "--env-file", "/dev/null", "-p", sys.argv[1],
        "-f", "compose.yaml", "-f", "compose.prod.yaml"]
production = json.loads(subprocess.check_output(base + ["config", "--format", "json"]))
ci = json.loads(subprocess.check_output(base + ["-f", "test/compose.prod-ci.yaml",
                                                "config", "--format", "json"]))
expected = [(80, 80, "tcp"), (443, 443, "tcp"), (443, 443, "udp")]

def check_ports(config, expected_host):
    ports = config["services"]["caddy"]["ports"]
    actual = [(int(p["target"]), int(p["published"]), p.get("protocol", "tcp")) for p in ports]
    assert sorted(actual) == sorted(expected), "Caddy published port set differs"
    for p in ports:
        host = p.pop("host_ip", None) or "0.0.0.0"
        assert host == expected_host, f"Unexpected Caddy host bind: {host}"
    ports.sort(key=lambda p: (int(p["target"]), int(p["published"]), p.get("protocol", "tcp")))

check_ports(production, "0.0.0.0")
check_ports(ci, "127.0.0.1")
assert production == ci, "CI override changed more than Caddy host bindings"
print("PASS: production keeps public 80/443; CI changes only host bind IP to 127.0.0.1")
PY_CONFIG
# CI passes the exact built and scanned image identity, not just a mutable tag.
expected_caddy_id="${CADDY_IMAGE_ID:?Build production Caddy before the smoke test}"
[[ "$expected_caddy_id" =~ ^sha256:[0-9a-f]{64}$ ]]
test "$(docker image inspect --format '{{.Id}}' portfolio-caddy:2.11.9)" = "$expected_caddy_id"
# Never take over an existing project's containers or volumes.
if [[ -n "$(docker ps -aq --filter "label=com.docker.compose.project=$project")" || -n "$(docker volume ls -q --filter "label=com.docker.compose.project=$project")" ]]; then
  echo "Refusing to reuse an existing smoke-test project." >&2
  exit 2
fi
work="$(mktemp -d)"
fixture_id=""
cleanup() {
  local result=$?
  trap - EXIT
  if (( result != 0 )); then
    "${compose[@]}" ps -a || true
    "${compose[@]}" logs --no-color --tail=100 caddy || true
  fi
  # Only this uniquely named synthetic CI project is removed.
  "${compose[@]}" down -v --remove-orphans || result=1
  if [[ -n "$fixture_id" ]]; then
    docker rm -f "$fixture_id" >/dev/null || result=1
  fi
  rm -rf "$work"
  exit "$result"
}
trap cleanup EXIT

# Regression: hold TCP 443 on a DIFFERENT loopback address while the real
# stack starts. The runner's observed outbound-proxy uses 127.0.0.2; never
# stop, replace, or bind its address. Use our own named disposable fixture
# and the already-built Caddy image (no additional image or privileges).
fixture_id="$(docker create --name "$project-port-fixture" \
  --label "com.family.portfolio.ci-port-fixture=$project" \
  --publish 127.0.0.3:443:8080/tcp --entrypoint caddy "$expected_caddy_id" \
  file-server --listen :8080 --root /srv)"
docker start "$fixture_id" >/dev/null
check_fixture() {
  test "$(docker inspect --format '{{.State.Running}}' "$fixture_id")" = true
  test "$(docker port "$fixture_id" 8080/tcp)" = "127.0.0.3:443"
}
check_fixture
echo "PASS: controlled regression listener occupies TCP 443 on 127.0.0.3"
"${compose[@]}" up -d --no-build --pull missing --wait --wait-timeout 180
db_id="$("${compose[@]}" ps -q db)"
app_id="$("${compose[@]}" ps -q app)"
proxy_id="$("${compose[@]}" ps -q caddy)"
test -n "$db_id" && test -n "$app_id" && test -n "$proxy_id"
# Confirm the actual running containers, IPs, health statuses and port mappings.
python3 - "$project" "$db_id" "$app_id" "$proxy_id" "$expected_caddy_id" <<'PY'
import json
import subprocess
import sys

project, *ids, expected_caddy_id = sys.argv[1:]
db, app, caddy = json.loads(subprocess.check_output(["docker", "inspect", *ids]))
for name, item in (("db", db), ("app", app), ("caddy", caddy)):
    assert item["State"]["Health"]["Status"] == "healthy", f"{name} not healthy"
for name, item in (("app", app), ("db", db)):
    assert not any((item["NetworkSettings"].get("Ports") or {}).values()), f"{name} has published ports"
network = project + "_proxy"
assert app["NetworkSettings"]["Networks"][network]["IPAddress"] == "172.30.250.3", "app proxy IP mismatch"
assert caddy["NetworkSettings"]["Networks"][network]["IPAddress"] == "172.30.250.2", "Caddy proxy IP mismatch"
assert "PORTFOLIO_TRUSTED_PROXY_IP=172.30.250.2" in app["Config"]["Env"], "untrusted peer config"
assert caddy["Config"]["Image"] == "portfolio-caddy:2.11.9", "Caddy image tag mismatch"
assert caddy["Image"] == expected_caddy_id, "Running Caddy image ID differs from CI scan target"
published = {port: bindings for port, bindings in caddy["NetworkSettings"]["Ports"].items() if bindings}
assert published == {
    "80/tcp": [{"HostIp": "127.0.0.1", "HostPort": "80"}],
    "443/tcp": [{"HostIp": "127.0.0.1", "HostPort": "443"}],
    "443/udp": [{"HostIp": "127.0.0.1", "HostPort": "443"}],
}, "Running CI Caddy does not have exactly the expected loopback ports"
print("PASS: real Caddy publishes HTTP/HTTPS only on 127.0.0.1 at unchanged ports")
print("PASS: Production container uses exact custom Caddy image " + expected_caddy_id)
print("PASS: PostgreSQL, app and Caddy healthy; dedicated addresses and no published app/DB ports")
PY

# Caddy uses its local CA for localhost. Trust only that freshly created CA, never bypass TLS validation.
for attempt in $(seq 1 30); do
  if "${compose[@]}" exec -T caddy test -s /data/caddy/pki/authorities/local/root.crt; then
    break
  fi
  sleep 1
done
"${compose[@]}" exec -T caddy cat /data/caddy/pki/authorities/local/root.crt > "$work/root.crt"
curl --fail --silent --show-error --retry 8 --retry-connrefused --max-time 8 \
  --cacert "$work/root.crt" --resolve localhost:443:127.0.0.1 https://localhost/api/version >/dev/null

# Use the real API through Caddy with test credentials. Do not log passwords or session tokens.
python3 - "$work/root.crt" <<'PY'
import http.client
import json
import os
import ssl
import sys
import urllib.error
import urllib.request

base = "https://localhost"
opener = urllib.request.build_opener(
    urllib.request.ProxyHandler({}),
    urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=sys.argv[1])),
)

def call(path, method="GET", data=None, token=None, extra=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = "Bearer " + token
    if extra:
        headers.update(extra)
    req = urllib.request.Request(base + path, method=method, headers=headers,
                                 data=json.dumps(data).encode() if data is not None else None)
    try:
        with opener.open(req, timeout=15) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, None

conn = http.client.HTTPConnection("127.0.0.1", 80, timeout=10)
conn.request("GET", "/api/version", headers={"Host": "localhost"})
response = conn.getresponse()
assert response.status == 308 and response.getheader("Location") == base + "/api/version", "Missing HTTP-to-HTTPS redirect"
conn.close()

status, version = call("/api/version")
assert status == 200 and version.get("version"), "Version endpoint failed"
assert call("/api/me")[0] == 401, "Unauthenticated API unexpectedly available"
status, signed_in = call("/api/login", "POST", {
    "username": os.environ["PORTFOLIO_ADMIN_USER"],
    "password": os.environ["PORTFOLIO_ADMIN_PASSWORD"],
})
assert status == 200 and signed_in.get("token"), "HTTPS login failed"
token = signed_in["token"]
status, identity = call("/api/me", token=token)
assert status == 200 and identity["username"] == os.environ["PORTFOLIO_ADMIN_USER"] and identity["admin"] is True, "Unexpected signed-in identity"
assert call("/api/logout", "POST", token=token)[0] == 200, "Logout failed"
assert call("/api/me", token=token)[0] == 401, "Logged-out token remains active"
print("PASS: verified HTTPS, HTTP redirect, version, authenticated login, identity and logout through Caddy")

# One valid login has consumed one IP attempt. Nine failures with distinct
# usernames and forged headers must share the real client's IP bucket.
for i in range(9):
    status, _ = call("/api/login", "POST", {"username": f"qa-missing-{i}", "password": "synthetic-invalid-password"},
                     extra={"X-Portfolio-Client-IP": f"192.0.2.{i + 1}", "X-Forwarded-For": f"198.51.100.{i + 1}"})
    assert status == 401, f"Expected rejected synthetic login {i}, received {status}"
status, _ = call("/api/login", "POST", {"username": "qa-missing-limit", "password": "synthetic-invalid-password"},
                 extra={"X-Portfolio-Client-IP": "192.0.2.99", "X-Forwarded-For": "198.51.100.99"})
assert status == 429, "Forged client IP bypassed login rate limit"
print("PASS: changing caller-supplied forwarded IP headers cannot bypass login rate limit")
PY
# Verify the other listener remained alive throughout all smoke assertions.
check_fixture
echo "PASS: production smoke and another loopback TCP 443 listener coexist"
