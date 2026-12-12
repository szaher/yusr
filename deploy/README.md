# Deploying to a shared VPS

`deploy.sh` deploys two sites:
- **yusracademy.com**: the static website (`website/public`), served directly by host nginx.
- **app.yusracademy.com**: the app container, reachable only through nginx (bound to `127.0.0.1`).

It also obtains Let's Encrypt certificates and configures nginx. It is written for a VPS that runs other services, and it:
- touches only its own files:
  - `/opt/yusr`
  - `/var/www/yusracademy.com`
  - one nginx site file
  - one nginx snippet
  - one certbot renewal hook
  - an optional cron file
- reloads nginx only after `nginx -t` passes, and restores the previous file if the test fails;
- refuses to run if another nginx site already claims these names;
- never publishes the database port; picks the first free loopback port from 3100;
- caps memory (app 1 GB, database 512 MB) and rotates container logs;
- reuses a valid certificate instead of requesting a new one;
- never builds on the VPS unless you pass `--build`.

## Requirements
- Root access.
- Docker with the compose v2 plugin.
- nginx, using `sites-enabled`, `conf.d` or `http.d`.
- certbot.
- Ports 80 and 443 open to the internet.
- DNS A/AAAA records for `yusracademy.com` and `app.yusracademy.com` (optionally `www.`) pointing at the VPS.

## Choosing the image
Images from before the remediation are refused, because they ran `db push --accept-data-loss` and seeded published passwords. `:latest` is refused as well. Use one of these:

1. **A release:** push a git tag `vX.Y.Z`. `release.yml` publishes it to GHCR as `ghcr.io/szaher/yusr:X.Y.Z`, without the `v`. Wait until the "Release Docker Image" workflow has finished, then use `--tag X.Y.Z` (`--tag vX.Y.Z` also works). The package is public, so no `docker login` is needed.
2. **Built on your machine and copied over**: the cheapest option for the VPS.
   ```bash
   docker buildx build --platform linux/amd64 -t yusr:2026-12-12 --load .
   docker save yusr:2026-12-12 | gzip | ssh root@VPS 'gunzip | docker load'
   # then on the VPS: --image yusr:2026-12-12
   ```
3. **Built on the VPS**: `--build /path/to/checkout`. This needs about 3 GB of free RAM and can slow your other services.

## First deploy
```bash
# on the VPS, from a checkout of this repo (website/public must be present)
sudo ./deploy/deploy.sh --check                       # preflight only, changes nothing
sudo ./deploy/deploy.sh --image yusr:2026-12-12 \
     --email you@example.com --admin-email admin@example.com --backup-cron
```
The first administrator's password is printed once. Sign in, change it, then delete the `ADMIN_PASSWORD` line from `/opt/yusr/.env`.

Test against the Let's Encrypt staging CA first if you prefer (`--staging`), then re-run without it.

## Updating
```bash
sudo ./deploy/deploy.sh --tag 1.5.0       # new app version: backs up first, then switches
sudo ./deploy/deploy.sh                   # re-apply config / republish the website only
```
Database migrations only move forward. To go back across a migration, restore a backup; see the restore runbook in `docs/technical/deployment.md`.

## Existing installs from `installer/install.sh`
The script uses the same directory (`/opt/yusr`), container names and volumes, and keeps the existing database credentials. Disable the old nginx site first (`/etc/nginx/sites-enabled/yusr`); the preflight check tells you if it is still active.

## Notes
- **Cloudflare (orange cloud):** nginx would see Cloudflare's addresses, and login throttling would group users by Cloudflare edge. Either use DNS-only records, or configure nginx `real_ip` for Cloudflare before enabling the proxy.
- **Backups:** `/opt/yusr/backup.sh` writes `/var/backups/yusr`. The archives are unencrypted and contain student data; copy them off the host.
- `website/` must be committed or copied to the VPS (pass `--site-dir`).
