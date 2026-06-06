# Axymix Operations Guide

> Day-to-day ops, incident response, backups, and monitoring.
> Keep this updated alongside CLAUDE.md.

---

## Service Overview

| Container | Port | Health endpoint | Purpose |
|-----------|------|-----------------|---------|
| `axymix-postgres` | 5432 (internal) | `pg_isready` | Primary database |
| `axymix-redis` | 6379 (internal) | `redis-cli ping` | Cache, JWT blacklist, rate-limiting |
| `axymix-gateway` | 3001 (internal) | `GET /health` | Node.js API + Socket.io |
| `axymix-logistics` | 3002 (internal) | `GET /health` | Logistics microservice |
| `axymix-livekit` | 7880 (internal), 7882/udp, 3478/udp, 5349 | `GET /healthz` | WebRTC SFU |
| `axymix-nginx` | 80, 443 | `GET /health` (proxied to gateway) | Reverse proxy + static files |
| `axymix-postgres-backup` | — | internal port 8080 | Scheduled DB backups |

All containers have `restart: unless-stopped` — Docker auto-restarts on crash.

---

## Starting & Stopping

```bash
# Start everything
docker compose -f docker-compose.prod.yml up -d

# Stop everything (data preserved)
docker compose -f docker-compose.prod.yml down

# Restart a single service
docker compose -f docker-compose.prod.yml restart gateway

# View logs (live)
docker compose -f docker-compose.prod.yml logs -f gateway
docker compose -f docker-compose.prod.yml logs -f --tail=100

# Check container health statuses
docker compose -f docker-compose.prod.yml ps
```

---

## Database Backups

### Automatic (daily)
The `postgres-backup` container runs `pg_dump` daily at midnight UTC.

- **Location on host:** `/opt/axymix/backups/daily/`, `/opt/axymix/backups/weekly/`, `/opt/axymix/backups/monthly/`
- **Retention:** 7 daily, 4 weekly, 6 monthly
- **Format:** gzip-compressed `.sql.gz`

To confirm backups are running:
```bash
docker logs axymix-postgres-backup --tail=20
ls -lh /opt/axymix/backups/daily/
```

### Manual backup (run before any risky change)
```bash
./scripts/backup-db.sh
# Output: /opt/axymix/backups/manual/axymix_<timestamp>.sql.gz
```

### Restore from backup
```bash
# 1. Stop app services (not postgres)
docker compose -f docker-compose.prod.yml stop gateway logistics-service nginx

# 2. Run restore
./scripts/restore-db.sh /opt/axymix/backups/daily/axymix_platform-<timestamp>.sql.gz

# 3. Restart everything
docker compose -f docker-compose.prod.yml up -d
```

### Copy backup off-server (do this regularly)
```bash
# From your local machine:
scp user@axymix-server:/opt/axymix/backups/daily/axymix_platform-latest.sql.gz ~/axymix-backups/
```

---

## Uptime Monitoring (UptimeRobot — free)

Set up at https://uptimerobot.com — takes 5 minutes, free tier monitors every 5 minutes.

1. Create account → Add New Monitor
2. Type: **HTTPS**
3. URL: `https://axymix.com/health`
4. Interval: 5 minutes
5. Alert contacts: your email / phone
6. Keyword monitoring: keyword `"healthy"` must be present in response

This catches: server down, nginx down, gateway down, or Docker not running.

For Socket.io: add a second monitor on `wss://axymix.com/socket.io/?EIO=4&transport=polling` (type: HTTP, expects 200).

---

## Failover Behaviour

### What auto-recovers
| Failure | Recovery |
|---------|----------|
| Gateway crashes | Docker restarts it within seconds |
| Redis crashes | Docker restarts it; app degrades gracefully (no rate-limiting, no JWT blacklist) until Redis is back |
| Logistics service crashes | Docker restarts it; gateway returns 502 for logistics routes only |
| LiveKit crashes | Docker restarts it; active calls drop, new calls fail until healthy |
| Nginx crashes | Docker restarts it; site is unreachable until it's back (~5–10s) |
| Postgres crashes | Docker restarts it; all services return 500 until healthy |

### What does NOT auto-recover
| Failure | Impact | Action |
|---------|--------|--------|
| Host server goes down | Everything offline | Manual: reboot or spin up new server and restore from backup |
| Disk full | Postgres write failures, backup failures | `df -h` to diagnose; clear logs/old backups |
| Corrupt postgres volume | Data loss up to last backup | Restore from `/opt/axymix/backups/` |
| SSL cert expired | HTTPS fails, site unreachable | Run certbot renewal (see below) |

---

## SSL Certificate Renewal

Certs are managed by Certbot with Cloudflare DNS-01 challenge. They auto-renew via a cron job. To manually renew:

```bash
# Check expiry
certbot certificates

# Force renew
certbot renew --force-renewal

# Reload nginx to pick up new cert
docker compose -f docker-compose.prod.yml exec nginx nginx -s reload
```

---

## Common Incidents

### Site is down / nginx not responding
```bash
docker compose -f docker-compose.prod.yml ps           # check all statuses
docker logs axymix-nginx --tail=50                     # nginx errors
docker logs axymix-gateway --tail=50                   # gateway errors
curl -I http://localhost:3001/health                   # is gateway responding directly?
```

### Database connection errors in gateway logs
```bash
docker logs axymix-postgres --tail=50                  # postgres errors
docker exec axymix-postgres pg_isready -U axymix       # is it accepting connections?
df -h /var/lib/docker/volumes/                         # is the disk full?
```

### Calls not connecting (LiveKit)
```bash
docker logs axymix-livekit --tail=50
curl http://localhost:7880/healthz                     # from inside server
# Check UDP ports 7882 and 3478 are open in firewall
ufw status | grep -E "7882|3478|5349"
```

### Redis is down (rate limiting degraded)
```bash
docker logs axymix-redis --tail=20
docker compose -f docker-compose.prod.yml restart redis
```
App continues to function — rate limiting and JWT blacklisting degrade gracefully until Redis recovers.

### Disk space running low
```bash
df -h
du -sh /opt/axymix/backups/*                          # how much do backups take?
docker system prune -f                                 # remove unused images/containers
# If backups are eating space, reduce BACKUP_KEEP_DAYS in docker-compose.prod.yml
```

---

## Deploying Updates

```bash
# On the server:
git pull origin main

# Rebuild changed services only
docker compose -f docker-compose.prod.yml build gateway          # if gateway changed
docker compose -f docker-compose.prod.yml build logistics-service # if logistics changed
docker compose -f docker-compose.prod.yml build nginx            # if frontend or nginx config changed

# Take a backup before any DB migration
./scripts/backup-db.sh

# Run migrations
node database/migrate.js up

# Rolling restart (zero-ish downtime — nginx stays up)
docker compose -f docker-compose.prod.yml up -d --no-deps gateway
docker compose -f docker-compose.prod.yml up -d --no-deps logistics-service
docker compose -f docker-compose.prod.yml up -d --no-deps nginx
```

---

## Scaling Considerations (future)

| Bottleneck | Threshold to act | Solution |
|------------|-----------------|----------|
| Gateway CPU | Sustained >80% | Add second server + load balancer; Redis adapter already configured for multi-node |
| Postgres query latency | p95 > 200ms under load | Add read replica for analytics queries; consider PgBouncer |
| LiveKit bandwidth | >500 concurrent call participants | Add second LiveKit node (needs Redis coordination + separate IP for UDP) |
| Disk for backups | >80% full | Move backups to S3 (`BACKUP_PREFIX_PATH` + AWS creds in postgres-backup container) |

**Current assessment (2026-05):** Single-server setup is appropriate. No bottlenecks observed.

---

## Read vs Write Database

Currently running a single PostgreSQL instance handling all reads and writes. This is the right call at current scale:

- A single well-tuned PG handles millions of rows and thousands of queries/second
- Read replicas add: replication lag to manage, two connection strings, query routing complexity
- Revisit when: you have measured slow query times under real production load, or are running heavy analytics queries that compete with writes

---

## Environment Files

| File | Used by | Contains |
|------|---------|---------|
| `.env.docker` | All containers | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` |
| `services/gateway/.env` | Gateway container | JWT secrets, FRONTEND_URL, BREVO keys, SENTRY_DSN |
| `services/logistics-service/.env` | Logistics container | Service-specific config |

**Never commit `.env.docker` or `*.env` to git.**
