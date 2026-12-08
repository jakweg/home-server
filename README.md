# Home Server

Docker Compose configuration for the home server stack exposed through a Cloudflare Tunnel.

## Services

| Service | Description | Default Port(s) |
| --- | --- | --- |
| `cloudflared` | Cloudflare Tunnel connector for services on `tunnel_net` | — |
| `immich-server` (+ ML, Valkey, Postgres) | Self-hosted photo and video management (hardware acceleration via `/dev/dri`) | `2283` |
| `deluge` | BitTorrent client | `8112` (Web UI), `6881` (TCP/UDP) |
| `jellyfin` | Media server (reads `/downloads` read-only, hardware transcoding via `/dev/dri`) | `8096`, `7359/udp` |

## Data Directory Layout

All persistent service data and configs live under a single root directory (`DATA_ROOT`, default `/media/jakub/hdd/home-server`) for easy backups:

```text
/media/jakub/hdd/home-server/
├── deluge/
│   ├── config/
│   └── downloads/
├── immich/
│   ├── library/
│   ├── model-cache/
│   └── postgres/
└── jellyfin/
    └── config/
```

## Setup / Restore

1. Create `.env` from the template and set `TUNNEL_TOKEN` and `IMMICH_DB_PASSWORD` (and optionally `DATA_ROOT` if restoring to another path):

   ```bash
   cp .env.example .env
   ```

2. Ensure the directories under `DATA_ROOT` exist before starting (all bind mounts set `create_host_path: false` so containers fail fast if the HDD is unmounted).

3. If restoring on different hardware, verify the GPU device nodes mapped into `immich-server` and `jellyfin` (`/dev/dri/renderD129`, `/dev/dri/card2`).

4. Start the stack:

   ```bash
   docker compose up -d
   ```

## Not Stored in Git

- `.env` — contains `TUNNEL_TOKEN` and `IMMICH_DB_PASSWORD`
- Persistent data and service configs under `/media/jakub/hdd/home-server/`
