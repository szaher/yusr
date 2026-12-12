#!/usr/bin/env bash
# Yusr Academy: deploy to a shared VPS (Docker + host nginx + Let's Encrypt).
#
#   yusracademy.com      -> static public website, served by host nginx
#   app.yusracademy.com  -> Yusr app container, bound to 127.0.0.1 only
#
# Safe to re-run: secrets, database and uploads are kept; certificates are
# only requested when missing or not covering the names; nginx is reloaded
# only after `nginx -t` passes, and the previous config is restored if not.
# Nothing belonging to other services on the host is modified.
#
# Usage (as root):  ./deploy/deploy.sh --tag 1.4.0 --email ops@example.com
#                   ./deploy/deploy.sh --help
set -Eeuo pipefail
umask 027

# ---------------------------------------------------------------------------
# Defaults (override with flags)
# ---------------------------------------------------------------------------
SITE_DOMAIN="yusracademy.com"
APP_DOMAIN="app.yusracademy.com"
WWW_MODE="auto"                   # auto | yes | no
LE_EMAIL=""
ADMIN_EMAIL_ARG=""
IMAGE_REPO="ghcr.io/szaher/yusr"
IMAGE_TAG=""
IMAGE_REF=""
BUILD_SRC=""
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SITE_SRC="$SCRIPT_DIR/../website/public"
INSTALL_DIR="/opt/yusr"
WEB_ROOT_BASE="/var/www"
ACME_ROOT="/var/www/letsencrypt"
APP_PORT=""
APP_MEMORY="1g"
DB_MEMORY="512m"
LE_STAGING=false
SKIP_CERTS=false
SKIP_SITE=false
CHECK_ONLY=false
BACKUP_CRON=false
ASSUME_YES=false

COMPOSE_FILE="docker-compose.prod.yml"
PROJECT="yusr"
LOCK_FILE="/var/lock/yusr-deploy.lock"

# ---------------------------------------------------------------------------
# Output helpers
# ---------------------------------------------------------------------------
if [[ -t 1 ]]; then B=$'\e[1m'; R=$'\e[31m'; G=$'\e[32m'; Y=$'\e[33m'; N=$'\e[0m'; else B=""; R=""; G=""; Y=""; N=""; fi
step() { printf '\n%s==> %s%s\n' "$B" "$*" "$N"; }
ok()   { printf '  %s✓%s %s\n' "$G" "$N" "$*"; }
warn() { printf '  %s!%s %s\n' "$Y" "$N" "$*" >&2; }
die()  { printf '%sERROR:%s %s\n' "$R" "$N" "$*" >&2; exit 1; }
trap 'die "failed at line $LINENO: $BASH_COMMAND"' ERR

usage() {
  cat <<EOF
Deploy Yusr Academy on this host.

Image (choose one; required on first deploy):
  --tag TAG            Pull the image of release TAG (v1.4.0 or 1.4.0; the
                       registry tag has no "v", e.g. ${IMAGE_REPO}:1.4.0)
  --image REF          Use this image reference (e.g. one loaded with docker load)
  --build DIR          Build the image on this host from a source checkout
                       (needs ~3 GB RAM; prefer building elsewhere + docker load)

Names and certificates:
  --site-domain NAME   Public website domain        (default: $SITE_DOMAIN)
  --app-domain NAME    Application domain           (default: $APP_DOMAIN)
  --www yes|no|auto    Also serve www.SITE as a redirect (auto: if DNS points here)
  --email EMAIL        Let's Encrypt account email (required to issue certificates)
  --staging            Use the Let's Encrypt staging CA (testing; untrusted certs)
  --skip-certs         Do not request certificates (they must already exist)

Application:
  --admin-email EMAIL  First administrator (only used while no admin exists)
  --port N             Loopback port for the app (default: kept, else first free from 3100)
  --app-memory SIZE    Memory limit for the app container  (default: $APP_MEMORY)
  --db-memory SIZE     Memory limit for the database       (default: $DB_MEMORY)
  --install-dir DIR    Compose project directory           (default: $INSTALL_DIR)

Website:
  --site-dir DIR       Static site files                   (default: website/public)
  --skip-site          Do not deploy the static website

Other:
  --backup-cron        Install a daily 03:15 backup cron job
  --check              Run preflight checks only; change nothing
  -y, --yes            Do not ask for confirmation
  -h, --help           Show this help
EOF
}

# ---------------------------------------------------------------------------
# Argument parsing
# ---------------------------------------------------------------------------
parse_args() {
  while [[ $# -gt 0 ]]; do
    case "$1" in
      --tag) IMAGE_TAG="${2:?}"; shift 2 ;;
      --image) IMAGE_REF="${2:?}"; shift 2 ;;
      --build) BUILD_SRC="${2:?}"; shift 2 ;;
      --site-domain) SITE_DOMAIN="${2:?}"; shift 2 ;;
      --app-domain) APP_DOMAIN="${2:?}"; shift 2 ;;
      --www) WWW_MODE="${2:?}"; shift 2 ;;
      --email) LE_EMAIL="${2:?}"; shift 2 ;;
      --staging) LE_STAGING=true; shift ;;
      --skip-certs) SKIP_CERTS=true; shift ;;
      --admin-email) ADMIN_EMAIL_ARG="${2:?}"; shift 2 ;;
      --port) APP_PORT="${2:?}"; shift 2 ;;
      --app-memory) APP_MEMORY="${2:?}"; shift 2 ;;
      --db-memory) DB_MEMORY="${2:?}"; shift 2 ;;
      --install-dir) INSTALL_DIR="${2:?}"; shift 2 ;;
      --site-dir) SITE_SRC="${2:?}"; shift 2 ;;
      --skip-site) SKIP_SITE=true; shift ;;
      --backup-cron) BACKUP_CRON=true; shift ;;
      --check) CHECK_ONLY=true; shift ;;
      -y|--yes) ASSUME_YES=true; shift ;;
      -h|--help) usage; exit 0 ;;
      *) usage >&2; die "unknown option: $1" ;;
    esac
  done
  local n=0
  [[ -n "$IMAGE_TAG" ]] && n=$((n + 1))
  [[ -n "$IMAGE_REF" ]] && n=$((n + 1))
  [[ -n "$BUILD_SRC" ]] && n=$((n + 1))
  (( n <= 1 )) || die "use only one of --tag, --image, --build"
  [[ "$WWW_MODE" =~ ^(auto|yes|no)$ ]] || die "--www must be yes, no or auto"
  [[ -z "$APP_PORT" || "$APP_PORT" =~ ^[0-9]+$ ]] || die "--port must be a number"
  local d
  for d in "$SITE_DOMAIN" "$APP_DOMAIN"; do
    [[ "$d" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] || die "invalid domain: $d"
  done
  [[ -z "$LE_EMAIL" || "$LE_EMAIL" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || die "invalid --email"
}

# ---------------------------------------------------------------------------
# .env helpers (values written by this script never contain quotes or $)
# ---------------------------------------------------------------------------
ENV_FILE=""
env_get() { [[ -f "$ENV_FILE" ]] && grep -E "^$1=" "$ENV_FILE" | tail -1 | cut -d= -f2- || true; }
env_set() {
  local key="$1" value="$2" tmp
  [[ "$value" != *$'\n'* && "$value" != *'$'* ]] || die "refusing to write unsafe value for $key"
  tmp="$(mktemp "$INSTALL_DIR/.env.XXXXXX")"
  if [[ -f "$ENV_FILE" ]]; then grep -vE "^$key=" "$ENV_FILE" > "$tmp" || true; fi
  printf '%s=%s\n' "$key" "$value" >> "$tmp"
  chmod 600 "$tmp"
  mv "$tmp" "$ENV_FILE"
}

confirm() {
  $ASSUME_YES && return 0
  [[ -t 0 ]] || die "$1 (re-run with --yes to proceed non-interactively)"
  local a; read -r -p "  $1 [y/N] " a; [[ "$a" =~ ^[Yy]$ ]]
}

# ---------------------------------------------------------------------------
# Preflight
# ---------------------------------------------------------------------------
NGINX_SITE_FILE=""; NGINX_ENABLE_LINK=""; HTTP2_STYLE=""; HAVE_IPV6=false; INCLUDE_WWW=false

host_ips() { { hostname -I 2>/dev/null || true; ip -o addr show 2>/dev/null | awk '{print $4}' | cut -d/ -f1; } | tr ' ' '\n' | grep -v '^$' | sort -u; }

resolves_here() {
  local name="$1" addrs ip
  addrs="$(getent ahosts "$name" 2>/dev/null | awk '{print $1}' | sort -u || true)"
  [[ -n "$addrs" ]] || return 2
  for ip in $addrs; do host_ips | grep -qxF "$ip" && return 0; done
  return 1
}

preflight() {
  step "Preflight checks"
  [[ $EUID -eq 0 ]] || die "run as root (sudo $0 ...)"

  local c
  for c in docker nginx curl openssl getent flock ss; do command -v "$c" >/dev/null || die "missing command: $c"; done
  docker compose version >/dev/null 2>&1 || die "docker compose v2 plugin is required"
  docker info >/dev/null 2>&1 || die "docker daemon is not reachable"
  ok "docker $(docker version -f '{{.Server.Version}}'), $(docker compose version --short 2>/dev/null || echo compose)"

  if ! $SKIP_CERTS; then command -v certbot >/dev/null || die "certbot not found (or use --skip-certs)"; fi

  # nginx layout and syntax features
  if [[ -d /etc/nginx/sites-available && -d /etc/nginx/sites-enabled ]] && grep -rqs "sites-enabled" /etc/nginx/nginx.conf; then
    NGINX_SITE_FILE="/etc/nginx/sites-available/${SITE_DOMAIN}.conf"
    NGINX_ENABLE_LINK="/etc/nginx/sites-enabled/${SITE_DOMAIN}.conf"
  elif [[ -d /etc/nginx/http.d ]] && grep -rqs "http.d/" /etc/nginx/nginx.conf; then
    # Alpine: http.d is inside http {}; its conf.d is top-level.
    NGINX_SITE_FILE="/etc/nginx/http.d/${SITE_DOMAIN}.conf"
  elif [[ -d /etc/nginx/conf.d ]] && grep -rqs "conf.d/" /etc/nginx/nginx.conf; then
    NGINX_SITE_FILE="/etc/nginx/conf.d/${SITE_DOMAIN}.conf"
  else
    die "cannot find the nginx include directory (sites-enabled, conf.d or http.d)"
  fi
  local ver; ver="$(nginx -v 2>&1 | sed -n 's|.*nginx/\([0-9.]*\).*|\1|p')"
  if [[ -n "$ver" ]] && printf '%s\n1.25.1\n' "$ver" | sort -V -C; then HTTP2_STYLE="listen"; else HTTP2_STYLE="directive"; fi
  [[ "$ver" == "1.25.1" ]] && HTTP2_STYLE="directive"
  [[ -s /proc/net/if_inet6 ]] && HAVE_IPV6=true
  nginx -t >/dev/null 2>&1 || die "the current nginx configuration does not pass 'nginx -t'; fix it before deploying"
  ok "nginx ${ver:-?} (config: $NGINX_SITE_FILE, IPv6: $HAVE_IPV6)"

  # Other nginx configs already claiming these names would conflict.
  local names="$SITE_DOMAIN www.$SITE_DOMAIN $APP_DOMAIN" n f conflicts=""
  for f in $(grep -rlsE "server_name" /etc/nginx/sites-enabled /etc/nginx/conf.d /etc/nginx/http.d 2>/dev/null || true); do
    [[ "$(readlink -f "$f")" == "$(readlink -f "$NGINX_SITE_FILE")" ]] && continue
    for n in $names; do
      if grep -E "^\s*server_name\s" "$f" | grep -qwF "$n"; then conflicts+="  $f ($n)"$'\n'; fi
    done
  done
  [[ -z "$conflicts" ]] || die "these nginx configs already serve the same names; disable them first:"$'\n'"$conflicts"
  ok "no other nginx site claims $names"

  # DNS
  local rc
  for n in "$SITE_DOMAIN" "$APP_DOMAIN"; do
    rc=0; resolves_here "$n" || rc=$?
    case $rc in
      0) ok "$n resolves to this host" ;;
      1) warn "$n does not resolve to an address of this host (fine behind NAT/CDN; certificates need port 80 reachable)" ;;
      *) die "$n does not resolve" ;;
    esac
  done
  case "$WWW_MODE" in
    yes) INCLUDE_WWW=true ;;
    no) INCLUDE_WWW=false ;;
    auto) rc=0; resolves_here "www.$SITE_DOMAIN" || rc=$?; [[ $rc -eq 0 ]] && INCLUDE_WWW=true ;;
  esac
  ok "www.$SITE_DOMAIN: $($INCLUDE_WWW && echo "included (redirects to $SITE_DOMAIN)" || echo "not included")"

  # Website source
  if ! $SKIP_SITE; then
    [[ -f "$SITE_SRC/index.html" ]] || die "website not found at $SITE_SRC (use --site-dir or --skip-site)"
    SITE_SRC="$(cd "$SITE_SRC" && pwd)"
    ok "website source: $SITE_SRC"
  fi

  # Memory hint for on-host builds
  local mem_kb; mem_kb="$(awk '/MemAvailable/ {print $2}' /proc/meminfo 2>/dev/null || echo 0)"
  if [[ -n "$BUILD_SRC" && "$mem_kb" -lt 3000000 ]]; then
    warn "only $((mem_kb / 1024)) MB available: building here may slow or OOM other services."
    warn "Alternative: build elsewhere, then 'docker save IMAGE | ssh host docker load' and use --image."
  fi
}

# ---------------------------------------------------------------------------
# Install directory, secrets and port
# ---------------------------------------------------------------------------
port_free() { [[ -z "$(ss -Hltn "sport = :$1" 2>/dev/null)" ]]; }

prepare_env() {
  step "Configuration ($INSTALL_DIR)"
  install -d -m 750 "$INSTALL_DIR"
  ENV_FILE="$INSTALL_DIR/.env"
  local new=false; [[ -f "$ENV_FILE" ]] || new=true

  # Database credentials: keep existing ones (also from the older installer's DATABASE_URL).
  local old_url pg_user pg_db pg_pass
  old_url="$(env_get DATABASE_URL)"
  pg_user="$(env_get POSTGRES_USER)"; pg_db="$(env_get POSTGRES_DB)"; pg_pass="$(env_get POSTGRES_PASSWORD)"
  if [[ -z "$pg_pass" && "$old_url" =~ ^postgresql://([^:]+):([^@]+)@[^/]+/([^?]+) ]]; then
    pg_user="${BASH_REMATCH[1]}"; pg_pass="${BASH_REMATCH[2]}"; pg_db="${BASH_REMATCH[3]}"
    ok "reusing database credentials from the existing installation"
  fi
  if [[ -z "$pg_pass" ]] && docker volume inspect "${PROJECT}_pgdata" >/dev/null 2>&1; then
    die "volume ${PROJECT}_pgdata exists but no database password was found in $ENV_FILE; restore the .env from backup"
  fi
  [[ -n "$pg_user" ]] || pg_user="yusr"
  [[ -n "$pg_db" ]] || pg_db="yusr"
  [[ -n "$pg_pass" ]] || pg_pass="$(openssl rand -hex 24)"
  env_set POSTGRES_USER "$pg_user"; env_set POSTGRES_DB "$pg_db"; env_set POSTGRES_PASSWORD "$pg_pass"
  if [[ -n "$old_url" ]]; then
    grep -vE '^DATABASE_URL=' "$ENV_FILE" > "$ENV_FILE.tmp" || true
    chmod 600 "$ENV_FILE.tmp"; mv "$ENV_FILE.tmp" "$ENV_FILE"
  fi

  [[ -n "$(env_get AUTH_SECRET)" ]] || env_set AUTH_SECRET "$(openssl rand -hex 32)"
  env_set AUTH_URL "https://$APP_DOMAIN"

  # First administrator: only meaningful on a fresh database.
  GENERATED_ADMIN_PASSWORD=""
  if [[ -n "$ADMIN_EMAIL_ARG" ]]; then env_set ADMIN_EMAIL "${ADMIN_EMAIL_ARG,,}"; fi
  if ! docker volume inspect "${PROJECT}_pgdata" >/dev/null 2>&1; then
    if [[ -z "$(env_get ADMIN_EMAIL)" ]]; then
      [[ -t 0 ]] || die "first deploy needs --admin-email"
      local a; read -r -p "  First administrator email: " a
      [[ "$a" =~ ^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$ ]] || die "invalid email"
      env_set ADMIN_EMAIL "${a,,}"
    fi
    if [[ -z "$(env_get ADMIN_PASSWORD)" ]]; then
      GENERATED_ADMIN_PASSWORD="$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-20)"
      env_set ADMIN_PASSWORD "$GENERATED_ADMIN_PASSWORD"
    fi
  fi

  # Loopback port: keep, else the requested one, else the first free from 3100.
  local current; current="$(env_get YUSR_APP_PORT)"
  if [[ -n "$APP_PORT" ]]; then
    [[ "$APP_PORT" == "$current" ]] || port_free "$APP_PORT" || die "port $APP_PORT is in use"
  elif [[ -n "$current" ]]; then
    APP_PORT="$current"
  else
    APP_PORT=3100
    while ! port_free "$APP_PORT"; do APP_PORT=$((APP_PORT + 1)); done
  fi
  env_set YUSR_APP_PORT "$APP_PORT"
  env_set YUSR_APP_MEMORY "$APP_MEMORY"
  env_set YUSR_DB_MEMORY "$DB_MEMORY"

  # Older installs stored the tag only.
  if [[ -z "$(env_get YUSR_IMAGE)" && -n "$(env_get YUSR_IMAGE_TAG)" ]]; then
    env_set YUSR_IMAGE "$IMAGE_REPO:$(env_get YUSR_IMAGE_TAG)"
  fi
  $new && ok "created $ENV_FILE (mode 600)" || ok "updated $ENV_FILE (existing secrets kept)"
  ok "app will listen on 127.0.0.1:$APP_PORT"
}

write_compose() {
  local f="$INSTALL_DIR/$COMPOSE_FILE"
  [[ -f "$f" ]] && cp -p "$f" "$f.bak"
  cat > "$f.tmp" <<'EOF'
# Generated by deploy/deploy.sh. Values come from .env in this directory.
name: yusr

x-logging: &logging
  driver: json-file
  options: { max-size: "10m", max-file: "3" }

services:
  db:
    image: postgres:16-alpine
    container_name: yusr-db
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD}
      POSTGRES_DB: ${POSTGRES_DB}
    command: ["postgres", "-c", "shared_buffers=128MB", "-c", "max_connections=40"]
    volumes:
      - pgdata:/var/lib/postgresql/data
    networks: [yusr-network]
    mem_limit: ${YUSR_DB_MEMORY:-512m}
    logging: *logging
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 10s
      timeout: 5s
      retries: 10

  app:
    image: ${YUSR_IMAGE:?set YUSR_IMAGE in .env}
    container_name: yusr-app
    restart: unless-stopped
    environment:
      NODE_ENV: production
      DATABASE_URL: postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@db:5432/${POSTGRES_DB}
      DATABASE_POOL_SIZE: ${DATABASE_POOL_SIZE:-10}
      AUTH_SECRET: ${AUTH_SECRET}
      AUTH_URL: ${AUTH_URL}
      AUTH_TRUST_HOST: "true"
      TRUSTED_PROXY_HOPS: "1"
      ADMIN_EMAIL: ${ADMIN_EMAIL:-}
      ADMIN_PASSWORD: ${ADMIN_PASSWORD:-}
      VAPID_PUBLIC_KEY: ${VAPID_PUBLIC_KEY:-}
      VAPID_PRIVATE_KEY: ${VAPID_PRIVATE_KEY:-}
      VAPID_SUBJECT: ${VAPID_SUBJECT:-}
      LOG_LEVEL: ${LOG_LEVEL:-info}
    ports:
      - "127.0.0.1:${YUSR_APP_PORT}:3000"
    volumes:
      - uploads:/app/uploads
    depends_on:
      db: { condition: service_healthy }
    networks: [yusr-network]
    mem_limit: ${YUSR_APP_MEMORY:-1g}
    logging: *logging
    healthcheck:
      test: ["CMD-SHELL", "wget -qO- http://127.0.0.1:3000/api/health >/dev/null || exit 1"]
      interval: 15s
      timeout: 5s
      retries: 5
      start_period: 180s

volumes:
  pgdata:
  uploads:

networks:
  yusr-network:
EOF
  # The image is chosen later; validate with a placeholder on a first deploy.
  local img; img="$(env_get YUSR_IMAGE)"
  (cd "$INSTALL_DIR" && YUSR_IMAGE="${img:-validate:only}" docker compose -f "$f.tmp" --env-file .env config -q) \
    || die "generated compose file is invalid"
  mv "$f.tmp" "$f"
  chmod 640 "$f"
  ok "wrote $f"
}

write_backup_script() {
  cat > "$INSTALL_DIR/backup.sh" <<'EOF'
#!/usr/bin/env bash
# Backs up the database, uploaded audio and configuration into one archive.
# It contains student records, recordings and secrets: keep BACKUP_DIR on
# encrypted, access-restricted storage and copy it off this host.
set -euo pipefail
umask 077
cd "$(dirname "${BASH_SOURCE[0]}")"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/yusr}"
RETENTION_DAYS="${RETENTION_DAYS:-7}"
DATE="$(date +%Y%m%d_%H%M%S)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
env_value() { grep -E "^$1=" .env | tail -1 | cut -d= -f2-; }
COMPOSE=(docker compose -f docker-compose.prod.yml)
mkdir -p "$BACKUP_DIR"

"${COMPOSE[@]}" exec -T db pg_dump -U "$(env_value POSTGRES_USER)" "$(env_value POSTGRES_DB)" | gzip > "$WORK/db.sql.gz"
if [ -n "$("${COMPOSE[@]}" ps -q --status running app)" ]; then
  "${COMPOSE[@]}" exec -T app tar czf - -C /app uploads > "$WORK/uploads.tar.gz"
else
  "${COMPOSE[@]}" run --rm --no-deps -T --entrypoint tar app czf - -C /app uploads > "$WORK/uploads.tar.gz"
fi
cp .env "$WORK/env"
tar czf "$BACKUP_DIR/yusr_backup_${DATE}.tar.gz" -C "$WORK" db.sql.gz uploads.tar.gz env
echo "$BACKUP_DIR/yusr_backup_${DATE}.tar.gz"
find "$BACKUP_DIR" -name 'yusr_backup_*.tar.gz' -mtime +"$RETENTION_DAYS" -delete
EOF
  chmod 750 "$INSTALL_DIR/backup.sh"
  if $BACKUP_CRON; then
    printf '%s\n' "15 3 * * * root $INSTALL_DIR/backup.sh >> /var/log/yusr-backup.log 2>&1" > /etc/cron.d/yusr-backup
    chmod 644 /etc/cron.d/yusr-backup
    ok "daily backup cron installed (/etc/cron.d/yusr-backup)"
  fi
}

# ---------------------------------------------------------------------------
# Image
# ---------------------------------------------------------------------------
resolve_image() {
  step "Application image"
  local target current
  current="$(env_get YUSR_IMAGE)"
  if [[ -n "$IMAGE_TAG" ]]; then
    # release.yml publishes git tag vX.Y.Z as image tag X.Y.Z.
    target="$IMAGE_REPO:${IMAGE_TAG#v}"
  elif [[ -n "$IMAGE_REF" ]]; then
    target="$IMAGE_REF"
  elif [[ -n "$BUILD_SRC" ]]; then
    [[ -f "$BUILD_SRC/Dockerfile" ]] || die "no Dockerfile in $BUILD_SRC"
    local rev; rev="$(git -C "$BUILD_SRC" rev-parse --short HEAD 2>/dev/null || date +%Y%m%d%H%M)"
    target="yusr:local-$rev"
  elif [[ -n "$current" ]]; then
    target="$current"
  else
    die "first deploy needs --tag, --image or --build"
  fi
  [[ "$target" != *":latest" && "$target" == *:* ]] || die "use an explicit version, not ':latest' ($target)"

  if [[ -n "$BUILD_SRC" ]]; then
    if docker image inspect "$target" >/dev/null 2>&1; then ok "image $target already built"
    else docker build --pull -t "$target" "$BUILD_SRC"; fi
  elif ! docker image inspect "$target" >/dev/null 2>&1; then
    docker pull "$target" || die "cannot pull $target: check the tag exists and its release build has finished (private registry? docker login ghcr.io)"
  fi

  # Images from before the remediation synced the schema with --accept-data-loss
  # and seeded published passwords. Refuse them.
  docker run --rm --entrypoint test "$target" -x /app/scripts/db-migrate.sh \
    || die "$target predates the safe migration flow (no /app/scripts/db-migrate.sh); deploy a newer release"
  ok "image $target (safe migration flow present)"

  NEW_IMAGE="$target"; OLD_IMAGE="$current"
}

deploy_app() {
  step "Application containers"
  cd "$INSTALL_DIR"
  local compose=(docker compose -f "$COMPOSE_FILE")

  # Back up before changing the image of a running installation.
  if [[ -n "$OLD_IMAGE" && "$OLD_IMAGE" != "$NEW_IMAGE" ]] && [[ -n "$("${compose[@]}" ps -q --status running db 2>/dev/null)" ]]; then
    ok "backing up before upgrading from $OLD_IMAGE"
    ./backup.sh | sed 's/^/    /' || die "pre-upgrade backup failed; nothing was changed"
  fi

  env_set YUSR_IMAGE "$NEW_IMAGE"
  [[ -n "$OLD_IMAGE" && "$OLD_IMAGE" != "$NEW_IMAGE" ]] && env_set YUSR_PREVIOUS_IMAGE "$OLD_IMAGE"

  "${compose[@]}" up -d --remove-orphans
  # Migrations and the reference-data seed run before the server starts.
  local i
  for ((i = 0; i < 84; i++)); do
    curl -fsS -m 4 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null 2>&1 && break
    if [[ "$(docker inspect -f '{{.State.Status}}' yusr-app 2>/dev/null)" =~ ^(exited|dead)$ ]]; then break; fi
    sleep 5
  done
  if ! curl -fsS -m 4 "http://127.0.0.1:$APP_PORT/api/health" >/dev/null 2>&1; then
    "${compose[@]}" ps
    "${compose[@]}" logs --tail=60 app
    die "the app did not become healthy within 7 minutes (see logs above)"
  fi
  ok "app healthy on 127.0.0.1:$APP_PORT"
}

# ---------------------------------------------------------------------------
# Static website (atomic release switch, last 3 kept)
# ---------------------------------------------------------------------------
SITE_ROOT=""
deploy_site() {
  SITE_ROOT="$WEB_ROOT_BASE/$SITE_DOMAIN/current"
  $SKIP_SITE && return 0
  step "Static website"
  local base="$WEB_ROOT_BASE/$SITE_DOMAIN" rel
  rel="$base/releases/$(date +%Y%m%d%H%M%S)"
  # Explicit per-level modes: nginx workers must traverse both directories.
  mkdir -p "$base/releases"; chmod 755 "$base" "$base/releases"
  cp -R "$SITE_SRC" "$rel"
  find "$rel" -type d -exec chmod 755 {} + ; find "$rel" -type f -exec chmod 644 {} +
  ln -sfn "$rel" "$base/current.new" && mv -Tf "$base/current.new" "$base/current"
  # shellcheck disable=SC2012
  ls -1dt "$base"/releases/* | tail -n +4 | xargs -r rm -rf
  ok "website published to $base/current -> $(basename "$rel")"
}

# ---------------------------------------------------------------------------
# nginx
# ---------------------------------------------------------------------------
listen_lines() { # $1=port $2=ssl?
  local p="$1" s=""
  [[ "$2" == ssl ]] && s=" ssl"
  [[ "$2" == ssl && "$HTTP2_STYLE" == listen ]] && s+=" http2"
  printf '    listen %s%s;\n' "$p" "$s"
  $HAVE_IPV6 && printf '    listen [::]:%s%s;\n' "$p" "$s"
  [[ "$2" == ssl && "$HTTP2_STYLE" == directive ]] && printf '    http2 on;\n'
  return 0
}

site_names() { printf '%s' "$SITE_DOMAIN"; }
all_names() { printf '%s' "$SITE_DOMAIN $APP_DOMAIN"; $INCLUDE_WWW && printf ' www.%s' "$SITE_DOMAIN"; return 0; }

render_http_only() {
  cat <<EOF
# Generated by deploy/deploy.sh (bootstrap: HTTP only, for certificate issuance)
server {
$(listen_lines 80 plain)
    server_name $(all_names);
    location ^~ /.well-known/acme-challenge/ { root $ACME_ROOT; default_type text/plain; }
    location / { return 404; }
}
EOF
}

render_full() {
  local cert="/etc/letsencrypt/live/$SITE_DOMAIN"
  cat <<EOF
# Generated by deploy/deploy.sh. Re-run the script instead of editing by hand.
limit_req_zone \$binary_remote_addr zone=yusracademy_login:10m rate=10r/m;

upstream yusracademy_app {
    server 127.0.0.1:$APP_PORT;
    keepalive 16;
}

# HTTP: ACME challenges, everything else to HTTPS
server {
$(listen_lines 80 plain)
    server_name $(all_names);
    location ^~ /.well-known/acme-challenge/ { root $ACME_ROOT; default_type text/plain; }
    location / { return 301 https://\$host\$request_uri; }
}
EOF
  if $INCLUDE_WWW; then cat <<EOF

# www -> apex
server {
$(listen_lines 443 ssl)
    server_name www.$SITE_DOMAIN;
    ssl_certificate     $cert/fullchain.pem;
    ssl_certificate_key $cert/privkey.pem;
    return 301 https://$SITE_DOMAIN\$request_uri;
}
EOF
  fi
  cat <<EOF

# Public website (static files, no runtime)
server {
$(listen_lines 443 ssl)
    server_name $(site_names);
    ssl_certificate     $cert/fullchain.pem;
    ssl_certificate_key $cert/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:yusracademy_ssl:5m;
    ssl_session_timeout 1d;

    root $SITE_ROOT;
    index index.html;
    charset utf-8;
    server_tokens off;
    gzip on;
    gzip_types text/css application/javascript image/svg+xml font/ttf;

    add_header Strict-Transport-Security "max-age=31536000" always;
    add_header Content-Security-Policy "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;

    location = / { try_files /index.html =404; add_header Cache-Control "no-cache"; include /etc/nginx/snippets/yusracademy-site-headers.conf; }
    location ~* \.html\$ { try_files \$uri =404; add_header Cache-Control "no-cache"; include /etc/nginx/snippets/yusracademy-site-headers.conf; }
    location ~* \.(css|js|svg|ttf|txt)\$ { try_files \$uri =404; add_header Cache-Control "public, max-age=86400"; include /etc/nginx/snippets/yusracademy-site-headers.conf; }
    location / { try_files \$uri \$uri/ =404; }
}

# Application
server {
$(listen_lines 443 ssl)
    server_name $APP_DOMAIN;
    ssl_certificate     $cert/fullchain.pem;
    ssl_certificate_key $cert/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:yusracademy_ssl:5m;
    ssl_session_timeout 1d;
    server_tokens off;

    # Audio uploads are limited to 50 MB by the app.
    client_max_body_size 55m;
    proxy_read_timeout 120s;

    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host \$host;
    # Overwrite (not append) so the app's trusted hop is always this proxy's view.
    proxy_set_header X-Forwarded-For \$remote_addr;
    proxy_set_header X-Real-IP \$remote_addr;
    proxy_set_header X-Forwarded-Proto \$scheme;
    proxy_set_header X-Forwarded-Host \$host;

    # The app sets its own security headers; nginx does not duplicate them.
    location = /api/auth/callback/credentials {
        limit_req zone=yusracademy_login burst=10 nodelay;
        limit_req_status 429;
        proxy_pass http://yusracademy_app;
    }
    location / {
        proxy_pass http://yusracademy_app;
    }
}
EOF
}

# nginx drops server-level add_header inside a location that sets its own; the
# snippet repeats them for those locations.
write_header_snippet() {
  install -d -m 755 /etc/nginx/snippets
  cat > /etc/nginx/snippets/yusracademy-site-headers.conf <<'EOF'
# Generated by deploy/deploy.sh
add_header Strict-Transport-Security "max-age=31536000" always;
add_header Content-Security-Policy "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "camera=(), microphone=(), geolocation=()" always;
EOF
}

# Install a rendered config; on nginx -t failure restore the previous one.
install_nginx_config() {
  local content="$1" backup=""
  if [[ -f "$NGINX_SITE_FILE" ]]; then backup="$(mktemp)"; cp -p "$NGINX_SITE_FILE" "$backup"; fi
  printf '%s\n' "$content" > "$NGINX_SITE_FILE.tmp" && mv "$NGINX_SITE_FILE.tmp" "$NGINX_SITE_FILE"
  chmod 644 "$NGINX_SITE_FILE"
  [[ -n "$NGINX_ENABLE_LINK" ]] && ln -sfn "$NGINX_SITE_FILE" "$NGINX_ENABLE_LINK"
  if ! nginx -t 2>/tmp/yusr-nginx-test.log; then
    cat /tmp/yusr-nginx-test.log >&2
    if [[ -n "$backup" ]]; then cp -p "$backup" "$NGINX_SITE_FILE"; else rm -f "$NGINX_SITE_FILE"; [[ -n "$NGINX_ENABLE_LINK" ]] && rm -f "$NGINX_ENABLE_LINK"; fi
    rm -f "$backup"
    die "nginx -t failed; previous configuration restored, nginx not reloaded"
  fi
  rm -f "$backup"
  systemctl reload nginx 2>/dev/null || nginx -s reload
}

cert_covers_names() {
  local f="/etc/letsencrypt/live/$SITE_DOMAIN/fullchain.pem" n sans
  [[ -f "$f" ]] || return 1
  openssl x509 -checkend $((14 * 86400)) -noout -in "$f" >/dev/null || return 1
  sans="$(openssl x509 -noout -ext subjectAltName -in "$f" 2>/dev/null || openssl x509 -noout -text -in "$f")"
  for n in $(all_names); do grep -qF "DNS:$n" <<<"$sans" || return 1; done
  if ! $LE_STAGING && openssl x509 -noout -issuer -in "$f" | grep -qi "staging"; then return 1; fi
  return 0
}

# The challenge webroot must be world-traversable for nginx workers. Create and
# chmod each level explicitly: under umask 027 some `install -d` versions give
# parent directories 750 (this happened on Ubuntu), which nginx cannot enter.
ensure_acme_dirs() {
  local d
  for d in "$ACME_ROOT" "$ACME_ROOT/.well-known" "$ACME_ROOT/.well-known/acme-challenge"; do
    mkdir -p "$d"
    chmod 755 "$d"
  done
}

# Explain a 403: which directory on the webroot path the nginx worker cannot enter.
acme_permission_hint() {
  local user path p parts
  user="$(nginx -T 2>/dev/null | awk '$1 == "user" {gsub(";", "", $2); print $2; exit}')"
  user="${user:-www-data}"
  id "$user" >/dev/null 2>&1 || return 0
  # Walk down from / so the first failing directory is the one that blocks.
  path="$ACME_ROOT/.well-known/acme-challenge"
  p=""
  local part
  IFS='/' read -ra parts <<<"${path#/}"
  for part in "${parts[@]}"; do
    p="$p/$part"
    if ! runuser -u "$user" -- test -x "$p" 2>/dev/null; then
      warn "nginx worker '$user' cannot enter $p ($(stat -c '%A %U:%G' "$p" 2>/dev/null))"
      warn "fix: chmod o+x $p   (or give '$user' access by group), then re-run"
      break
    fi
  done
  local log; log="$(nginx -T 2>/dev/null | awk '$1 == "error_log" {gsub(";", "", $2); print $2; exit}')"
  log="${log:-/var/log/nginx/error.log}"
  [[ -r "$log" ]] && grep -F "acme-challenge" "$log" 2>/dev/null | tail -n 2 | sed 's/^/      /' >&2
  return 0
}

# Confirm nginx serves the webroot challenge for every name (waits out the reload)
# before asking Let's Encrypt, so a misconfiguration does not burn rate limits.
acme_self_test() {
  local dir="$ACME_ROOT/.well-known/acme-challenge" token n i body
  token="yusr-selftest-$(openssl rand -hex 8)"
  ensure_acme_dirs
  printf '%s' "$token" > "$dir/$token"; chmod 644 "$dir/$token"
  for n in $(all_names); do
    body=""
    for ((i = 0; i < 15; i++)); do
      body="$(curl -s -m 5 --resolve "$n:80:127.0.0.1" "http://$n/.well-known/acme-challenge/$token" 2>/dev/null || true)"
      [[ "$body" == "$token" ]] && break
      sleep 1
    done
    if [[ "$body" != "$token" ]]; then
      rm -f "${dir:?}/$token"
      warn "http://$n/.well-known/acme-challenge/ via 127.0.0.1 answered:"
      curl -sS -m 5 -o /dev/null -D - --resolve "$n:80:127.0.0.1" "http://$n/.well-known/acme-challenge/$token" 2>&1 \
        | grep -iE '^(HTTP|server|location)' | sed 's/^/      /' >&2 || true
      warn "listeners on port 80: $(ss -Hltnp 'sport = :80' 2>/dev/null | awk '{print $4, $6}' | tr '\n' ' ')"
      warn "servers for this name: $(nginx -T 2>/dev/null | grep -nE "server_name[^;]*\b$n\b" | head -5 | tr '\n' ' ')"
      acme_permission_hint
      die "nginx does not serve the ACME challenge for $n (see the response above)"
    fi
  done
  rm -f "${dir:?}/$token"
  ok "ACME challenge path served for $(all_names)"
}

configure_nginx_and_certs() {
  step "nginx and certificates"
  ensure_acme_dirs
  write_header_snippet

  if $SKIP_CERTS; then
    cert_covers_names || die "--skip-certs given but /etc/letsencrypt/live/$SITE_DOMAIN does not cover: $(all_names)"
  elif cert_covers_names; then
    ok "certificate for $(all_names) is valid; not requesting a new one"
  else
    [[ -n "$LE_EMAIL" ]] || die "a certificate is needed: pass --email for Let's Encrypt"
    # Our full config (if already installed) serves the challenge on port 80.
    # Otherwise install the HTTP-only bootstrap, even when a certificate exists
    # that does not cover every name (e.g. one left from earlier hosting).
    if [[ ! -f "$NGINX_SITE_FILE" ]]; then
      install_nginx_config "$(render_http_only)"
      ok "bootstrap HTTP config active for the ACME challenge"
    fi
    acme_self_test
    local args=(certonly --webroot -w "$ACME_ROOT" --cert-name "$SITE_DOMAIN" --expand
                --non-interactive --agree-tos -m "$LE_EMAIL" --keep-until-expiring)
    $LE_STAGING && args+=(--staging --break-my-certs)
    local n; for n in $(all_names); do args+=(-d "$n"); done
    # Challenge files must be readable by nginx workers.
    (umask 022; certbot "${args[@]}") || die "certbot failed (is port 80 reachable from the internet for: $(all_names)?)"
    ok "certificate issued for $(all_names)"
  fi

  # Reload nginx after renewals (only add our hook; leave others alone).
  local hook=/etc/letsencrypt/renewal-hooks/deploy/yusracademy-reload-nginx.sh
  if [[ -d /etc/letsencrypt/renewal-hooks/deploy && ! -f "$hook" ]]; then
    printf '#!/bin/sh\nnginx -t -q && (systemctl reload nginx 2>/dev/null || nginx -s reload)\n' > "$hook"
    chmod 755 "$hook"
    ok "renewal hook installed"
  fi
  if ! systemctl list-timers 2>/dev/null | grep -q certbot && ! ls /etc/cron.d/certbot >/dev/null 2>&1 && ! snap list certbot >/dev/null 2>&1; then
    warn "no certbot renewal timer or cron found; certificates will not renew automatically"
  fi

  install_nginx_config "$(render_full)"
  ok "nginx configured: $NGINX_SITE_FILE"
}

# ---------------------------------------------------------------------------
# Verification
# ---------------------------------------------------------------------------
# probe NAME URL EXPECTED_CODE: retries briefly while nginx workers reload.
probe() {
  local name="$1" url="$2" want="$3" host port code="" i k=()
  $LE_STAGING && k=(-k)
  host="${url#*://}"; host="${host%%/*}"
  [[ "$url" == https* ]] && port=443 || port=80
  for ((i = 0; i < 10; i++)); do
    code="$(curl "${k[@]}" -sS -o /dev/null -m 10 -w '%{http_code}' --resolve "$host:$port:127.0.0.1" "$url" 2>/dev/null || true)"
    [[ "$code" == "$want" ]] && { ok "$name -> $code"; return 0; }
    sleep 1
  done
  warn "$name -> $code (expected $want)"
}

verify() {
  step "Verification (through nginx on this host)"
  probe "https://$APP_DOMAIN/api/health" "https://$APP_DOMAIN/api/health" 200
  $SKIP_SITE || probe "https://$SITE_DOMAIN/" "https://$SITE_DOMAIN/" 200
  probe "http://$APP_DOMAIN/ (redirect)" "http://$APP_DOMAIN/" 301
  if docker compose -f "$INSTALL_DIR/$COMPOSE_FILE" exec -T app npx --no-install tsx scripts/report-default-accounts.ts >/dev/null 2>&1; then
    ok "no account accepts a published default password"
  else
    warn "accounts with published default passwords exist (or the check could not run): docker exec yusr-app npx tsx scripts/report-default-accounts.ts"
  fi
}

summary() {
  step "Done"
  echo "  Website:  https://$SITE_DOMAIN"
  echo "  App:      https://$APP_DOMAIN   (image $NEW_IMAGE, 127.0.0.1:$APP_PORT)"
  echo "  Files:    $INSTALL_DIR  (.env holds secrets, mode 600)"
  echo "  Backup:   $INSTALL_DIR/backup.sh   $($BACKUP_CRON && echo '(daily cron installed)' || echo '(add --backup-cron for a daily job)')"
  if [[ -n "$GENERATED_ADMIN_PASSWORD" ]]; then
    echo
    echo "  ${B}First administrator${N}: $(env_get ADMIN_EMAIL)"
    echo "  Password: $GENERATED_ADMIN_PASSWORD"
    echo "  Sign in, change it, then remove ADMIN_PASSWORD from $ENV_FILE."
  elif [[ -n "$(env_get ADMIN_PASSWORD)" ]]; then
    warn "ADMIN_PASSWORD is still in $ENV_FILE; remove it once the administrator has signed in."
  fi
  [[ -n "$(env_get YUSR_PREVIOUS_IMAGE)" ]] && echo "  Previous image: $(env_get YUSR_PREVIOUS_IMAGE) (database migrations are forward-only; restore a backup to roll back across them)"
  $LE_STAGING && warn "staging certificates are not trusted by browsers; re-run without --staging"
  return 0
}

main() {
  parse_args "$@"
  [[ $EUID -eq 0 ]] || die "run as root (sudo $0 ...)"
  exec 9>"$LOCK_FILE"
  flock -n 9 || die "another deployment is running"
  preflight
  if $CHECK_ONLY; then ok "preflight passed; nothing changed (--check)"; exit 0; fi
  echo
  echo "  Deploying $SITE_DOMAIN (website) and $APP_DOMAIN (app) into $INSTALL_DIR."
  confirm "Continue?" || die "cancelled"
  prepare_env
  write_compose
  write_backup_script
  resolve_image
  deploy_app
  deploy_site
  configure_nginx_and_certs
  verify
  summary
}

if [[ "${BASH_SOURCE[0]}" == "$0" ]]; then main "$@"; fi
