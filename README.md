# Home Server

Docker Compose configuration for the home server stack exposed through a Cloudflare Tunnel.

## Services

| Service | Description | Default Port(s) |
| --- | --- | --- |
| `cloudflared` | Cloudflare Tunnel connector for services on `tunnel_net` | — |
| `immich-server` (+ ML, Valkey, Postgres) | Self-hosted photo and video management (hardware acceleration via `/dev/dri`) | `2283` |
| `deluge` | BitTorrent client | `8112` (Web UI), `6881` (TCP/UDP) |
| `jellyfin` | Media server (reads `/downloads` read-only, hardware transcoding via `/dev/dri`) | `8096`, `7359/udp` |

## Setup / Restore

1. Create `.env` from the template and set `TUNNEL_TOKEN` and `IMMICH_DB_PASSWORD`:

   ```bash
   cp .env.example .env
   ```

2. Ensure the host storage paths exist before starting (all HDD bind mounts set `create_host_path: false` so containers fail fast if the drive is unmounted):
   - `/media/jakub/hdd/immich/library`
   - `/media/jakub/hdd/immich/postgres`
   - `/media/jakub/hdd/immich/model-cache`
   - `/media/jakub/hdd/deluge/downloads`
   - `/media/jakub/hdd/jellyfin/config`

3. If restoring on different hardware, verify the GPU device nodes mapped into `immich-server` and `jellyfin` (`/dev/dri/renderD129`, `/dev/dri/card2`).

4. Start the stack:

   ```bash
   docker compose up -d
   ```

## Not Stored in Git

- `.env` — contains `TUNNEL_TOKEN` and `IMMICH_DB_PASSWORD`
- `deluge-config/` — runtime state, credentials, TLS keys, and torrent state
- Host data under `/media/jakub/hdd/`
