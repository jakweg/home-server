# Home Server

Docker Compose configuration for the home server stack exposed through a Cloudflare Tunnel.

## Services

| Service | Description | Default Port(s) |
| --- | --- | --- |
| `cloudflared` | Cloudflare Tunnel connector for services on `tunnel_net` | — |
| `immich-server` (+ ML, Valkey, Postgres) | Self-hosted photo and video management (hardware acceleration via `/dev/dri`) | `2283` |
| `deluge` | BitTorrent client | `8112` (Web UI), `6881` (TCP/UDP) |
| `jellyfin` | Media server (reads `/downloads` read-only, hardware transcoding via `/dev/dri`) | `8096`, `7359/udp` |
| `filebrowser` | FileBrowser Quantum — lightweight web file manager / Google Drive replacement | `8080` |

## Data Directory Layout

All persistent service data and configs live under a single root directory configured via `DATA_ROOT` in `.env`:

```text
$DATA_ROOT/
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

1. Create `.env` from the template and set `TUNNEL_TOKEN`, `DATA_ROOT`, and `IMMICH_DB_PASSWORD`:

   ```bash
   cp .env.example .env
   ```

2. Ensure the directories under `DATA_ROOT` exist before starting (all bind mounts set `create_host_path: false` so containers fail fast if the storage drive is unmounted). If setting up `filebrowser` from scratch, create `$DATA_ROOT/filebrowser/data/config.yaml` with `server.sources` pointing to `/srv` before starting.

3. If restoring on different hardware, verify the GPU device nodes mapped into `immich-server` and `jellyfin` (`/dev/dri/renderD129`, `/dev/dri/card2`).

4. Start the stack:

   ```bash
   docker compose up -d
   ```

5. On first FileBrowser boot, check `docker compose logs filebrowser` for the generated initial `admin` password and change it after signing in.

## Not Stored in Git

- `.env` — contains `TUNNEL_TOKEN`, `DATA_ROOT`, and `IMMICH_DB_PASSWORD`
- Persistent data and service configs under `DATA_ROOT`
