# Home Server

Docker Compose configuration for the home server stack exposed directly over HTTPS via **Caddy** (automatic Let's Encrypt TLS, HTTP/2 & HTTP/3) with automatic dynamic IP updates via **Cloudflare DDNS** (`hs.wegrzyn.dev` + per-service `CNAME` records).

> `cloudflared` is kept commented out in `docker-compose.yaml` as an easy fallback if needed.

## Services

| Service | Public URL | Description | Default Port(s) |
| --- | --- | --- | --- |
| `caddy` | `*.wegrzyn.dev` | Hardened reverse proxy (automatic HTTPS, HTTP→HTTPS redirect, HTTP/3) | `80/tcp`, `443/tcp`, `443/udp` |
| `cloudflare-ddns` | `hs.wegrzyn.dev` | Keeps the Cloudflare `A` record for `hs.wegrzyn.dev` synced with your dynamic IP | — |
| `immich-server` (+ ML, Valkey, Postgres) | `https://fotki.wegrzyn.dev` | Self-hosted photo and video management (hardware acceleration via `/dev/dri`) | `2283` |
| `jellyfin` | `https://kino.wegrzyn.dev` | Media server (reads `/downloads` read-only, hardware transcoding via `/dev/dri`) | `8096`, `7359/udp` |
| `deluge` | `https://deluge.wegrzyn.dev` | BitTorrent client | `8112` (Web UI), `6881` (TCP/UDP) |
| `filebrowser` | `https://dysk.wegrzyn.dev` | FileBrowser Quantum — lightweight web file manager / Google Drive replacement | `8180` |
| `cloudflared` *(commented out)* | — | Legacy Cloudflare Tunnel connector | — |

## DNS Architecture (Cloudflare)

Use a single DDNS anchor subdomain (`hs.wegrzyn.dev`) updated automatically by `cloudflare-ddns`, and point every service subdomain to it via a `CNAME`:

| Type | Name | Target / Content | Proxy Status | Managed By |
| --- | --- | --- | --- | --- |
| `A` | `hs` | *(auto-updated public IPv4)* | **DNS only** (grey cloud) | `cloudflare-ddns` |
| `CNAME` | `fotki` | `hs.wegrzyn.dev` | **DNS only** (grey cloud) | Manual (one-time) |
| `CNAME` | `kino` | `hs.wegrzyn.dev` | **DNS only** (grey cloud) | Manual (one-time) |
| `CNAME` | `deluge` | `hs.wegrzyn.dev` | **DNS only** (grey cloud) | Manual (one-time) |
| `CNAME` | `dysk` | `hs.wegrzyn.dev` | **DNS only** (grey cloud) | Manual (one-time) |

Keep **Proxy status OFF (DNS only / grey cloud)**:
- Avoids Cloudflare's 100 MB free-tier HTTP upload limit (which breaks large Immich/FileBrowser uploads).
- Avoids proxying video streams (Jellyfin) through Cloudflare's CDN and gives full direct ISP line speed.
- Allows Caddy to issue and renew Let's Encrypt certificates automatically over ports 80/443 without giving the internet-facing reverse proxy access to any Cloudflare API token.

To add a new service later: create a `CNAME` pointing to `hs.wegrzyn.dev` (DNS only) and add a site block to `caddy/Caddyfile`.

### Certificate Issuance Lockdown (CAA)

`caddy/Caddyfile` pins `acme_ca` to Let's Encrypt (disabling ZeroSSL fallback) so you can lock certificate issuance for all home-server subdomains to **this Caddy instance's ACME account only** (RFC 8657) without affecting other subdomains hosted elsewhere (e.g. GitHub Pages).

Because every home-server subdomain is a `CNAME` to `hs.wegrzyn.dev`, placing the `CAA` records on **`hs`** (instead of the apex `@`) covers `hs.wegrzyn.dev` and every `CNAME` pointing to it automatically (per RFC 8659, CAs follow the `CNAME` to `hs.wegrzyn.dev` and stop there):

| Type | Name | Flags | Tag | Value |
| --- | --- | --- | --- | --- |
| `CAA` | `hs` | `0` | `issue` | `letsencrypt.org; accounturi=https://acme-v02.api.letsencrypt.org/acme/acct/<ACCOUNT_ID>` |
| `CAA` | `hs` | `0` | `issuewild` | `;` |

- **Other subdomains (e.g. GitHub Pages):** Leave `@` without `accounturi` (either no CAA at `@`, or add a broader CA-only rule like `0 issue "letsencrypt.org"` + `0 issuewild ";"` on `@` if all external sites also use Let's Encrypt — note that adding `issuewild ";"` at `@` without an `issue` record at `@` blocks non-wildcard certs too).
- **Find your `accounturi`** (the `"location"` field):

  ```bash
  docker compose exec caddy cat /data/caddy/acme/acme-v02.api.letsencrypt.org-directory/users/default/default.json
  ```

- **Verify with `dig` (and watch for Cloudflare Universal SSL):**

  ```bash
  dig CAA fotki.wegrzyn.dev +short
  ```

  You should see `hs.wegrzyn.dev.` followed by **only** your two CAA lines. If extra broad CAA records (`letsencrypt.org`, `pki.goog`, `sectigo.com`, `ssl.com`) appear, Cloudflare Universal SSL is injecting fallback records that override `accounturi` — disable *SSL/TLS → Edge Certificates → Universal SSL* (only safe if no subdomains on `wegrzyn.dev` use Cloudflare's orange proxy cloud).
- **Recommended Cloudflare extras:** Enable *Certificate Transparency Monitoring* (*SSL/TLS → Edge Certificates*) and *DNSSEC* (*DNS → Settings*).
- **Restore note:** If `$DATA_ROOT/caddy/data` is restored from an encrypted backup, your ACME account key and `accounturi` remain identical. If rebuilding without `caddy/data` (or adding/changing `email` in `caddy/Caddyfile`), temporarily relax or update `accounturi` in the CAA record so Caddy can issue with the new account.

## Data Directory Layout

All persistent service data and configs live under a single root directory configured via `DATA_ROOT` in `.env`:

```text
$DATA_ROOT/
├── caddy/
│   ├── config/        (autosaved Caddy config)
│   └── data/          (TLS certificates and ACME account keys)
├── deluge/
│   ├── config/
│   └── downloads/
├── filebrowser/
│   ├── data/          (config.yaml, database.sqlite, cache/)
│   └── files/         (mounted at /srv)
├── immich/
│   ├── library/
│   ├── model-cache/
│   └── postgres/
└── jellyfin/
    └── config/
```

## Setup / Restore

1. **Create a scoped Cloudflare API token** in Cloudflare Dashboard → *My Profile → API Tokens → Create Token → Edit zone DNS*:
   - Permissions: `Zone` → `DNS` → `Edit`
   - Zone Resources: `Include` → `Specific zone` → `wegrzyn.dev`

2. **Configure `.env`** from the template and set `CLOUDFLARE_API_TOKEN`, `DATA_ROOT`, and `IMMICH_DB_PASSWORD`:

   ```bash
   cp .env.example .env
   ```

3. **Configure Cloudflare DNS records** as shown in the tables above (if migrating from Cloudflare Tunnel, replace the old `*.cfargotunnel.com` CNAME targets with `hs.wegrzyn.dev` and turn off the orange proxy cloud). If setting up a fresh `$DATA_ROOT/caddy/data`, let Caddy issue its initial certificates first, then add the `CAA` records using the newly generated `accounturi` (and disable Universal SSL if no proxied records use it).

4. **Verify router port forwarding:**
   - Forward external WAN `80/tcp` → server LAN `80/tcp`
   - Forward external WAN `443/tcp` → server LAN `443/tcp` (and optionally WAN `443/udp` → LAN `443/udp` for HTTP/3 QUIC performance)
   - Do **not** forward backend ports (`2283`, `8096`, `8112`, `8180`) on the router — keep them LAN-only.

5. **Ensure persistent directories exist under `DATA_ROOT`** before starting (all bind mounts set `create_host_path: false` so containers fail fast if the storage drive is unmounted):

   ```bash
   mkdir -p "$DATA_ROOT"/caddy/{data,config}
   ```

   If setting up `filebrowser` from scratch, create `$DATA_ROOT/filebrowser/data/config.yaml` with `server.sources` pointing to `/srv` before starting.

6. If restoring on different hardware, verify the GPU device nodes mapped into `immich-server` and `jellyfin` (`/dev/dri/renderD129`, `/dev/dri/card2`).

7. **Start the stack** (and remove the stopped `cloudflared` container if migrating):

   ```bash
   docker compose up -d --remove-orphans
   ```

8. **Reload Caddy after editing `caddy/Caddyfile`** (zero-downtime reload):

   ```bash
   docker compose exec caddy caddy reload --config /etc/caddy/Caddyfile
   ```

9. On first FileBrowser boot, check `docker compose logs filebrowser` for the generated initial `admin` password and change it after signing in.

## Reverse Proxy Notes

- **Jellyfin:** In *Dashboard → Networking → Known Proxies*, add `caddy` (or your Docker `caddy_jellyfin` bridge subnet) so Jellyfin logs real client IPs from `X-Forwarded-For`.
- **Network & container isolation:** Each exposed service runs on its own bridge network shared only with `caddy` (`caddy_immich`, `caddy_jellyfin`, `caddy_deluge`, `caddy_filebrowser`), `immich-postgres` and `immich-redis` live on an `internal: true` network (`immich_db_net`) with no internet egress, and all containers enforce `no-new-privileges`, memory/PID limits, and read-only root filesystems where supported.
- **FileBrowser Quantum:** Ensure `http.trustProxyHeaders: true` is set in `$DATA_ROOT/filebrowser/data/config.yaml` so share links and client IP logging use Caddy's forwarded headers.
- **Security:** Because services are directly reachable via HTTPS without Cloudflare Access, ensure every web UI (especially `deluge.wegrzyn.dev`) uses a strong password.
- **LAN access (Hairpin NAT / Split DNS):** If your router does not support NAT loopback when accessing `*.wegrzyn.dev` from home Wi-Fi, enable NAT Loopback on the router or configure local Split DNS pointing `fotki`, `kino`, `deluge`, and `dysk.wegrzyn.dev` (or `*.wegrzyn.dev`) to this server's LAN IP.

## Not Stored in Git

- `.env` — contains `CLOUDFLARE_API_TOKEN`, `DATA_ROOT`, `IMMICH_DB_PASSWORD` (and optionally `TUNNEL_TOKEN`)
- Persistent data and service configs under `DATA_ROOT`
