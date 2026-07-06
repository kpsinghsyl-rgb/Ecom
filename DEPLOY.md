# sylCloud CompostIQ — Production Deployment Guide

## Prerequisites
- Docker 24+ and Docker Compose v2
- A server with ≥2 GB RAM, ≥20 GB SSD
- A domain name pointed at the server (for HTTPS)
- Node.js 20+ (for local builds / seeding only)

---

## 1. Prepare the server

```bash
git clone <repo> sylcloud-compostiq
cd sylcloud-compostiq
```

## 2. Configure environment

```bash
cp .env.production .env
```

Edit `.env` and fill in:
| Variable | Instructions |
|----------|-------------|
| `MONGO_PASS` | Generate: `openssl rand -base64 32` |
| `JWT_SECRET` | Generate: `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` |
| `FRONTEND_URL` | Your domain, e.g. `https://compostiq.example.com` |

## 3. Build and start

```bash
docker compose up -d --build
```

## 4. Seed initial data

```bash
docker compose exec backend node src/scripts/seed.js
```

## 5. (Optional) Enable HTTPS

```bash
# Install certbot
apt install certbot python3-certbot-nginx

# Obtain certificate
certbot certonly --standalone -d compostiq.yourdomain.com

# Copy certs to ssl/ directory
mkdir -p ssl
cp /etc/letsencrypt/live/compostiq.yourdomain.com/fullchain.pem ssl/
cp /etc/letsencrypt/live/compostiq.yourdomain.com/privkey.pem   ssl/

# Uncomment HTTPS block in frontend/nginx.conf and redeploy
docker compose up -d frontend
```

## 6. Verify deployment

```bash
# API health check
curl https://compostiq.yourdomain.com/api/health

# Expected:
# {"status":"ok","mongodb":"connected","wsClients":0,...}
```

---

## Updating

```bash
git pull
docker compose up -d --build --no-deps backend frontend
```

## Monitoring

```bash
# Live logs
docker compose logs -f backend

# MongoDB shell
docker compose exec mongodb mongosh -u $MONGO_USER -p $MONGO_PASS sylcloud_compost

# Restart a service
docker compose restart backend
```

## Backup MongoDB

```bash
docker compose exec mongodb mongodump \
  --username $MONGO_USER --password $MONGO_PASS \
  --authenticationDatabase admin \
  --db sylcloud_compost --out /tmp/backup

docker compose cp mongodb:/tmp/backup ./backup-$(date +%Y%m%d)
```

## Scaling (beyond single server)

For 1000+ machines:
1. Add MongoDB replica set (`MONGODB_URI` → replica set string)
2. Use a load balancer in front of multiple backend instances
3. Replace in-process WS broadcast with Redis Pub/Sub (`ioredis`)
4. Enable MongoDB Atlas or dedicated MongoDB server for HA

---

## Default Login Credentials (after seed)

| Email | Password | Role | Access |
|-------|----------|------|--------|
| superadmin@sylcloud.com | super123 | Superadmin | All organizations |
| admin@sylcloud.com | admin123 | Admin | SYL Tech (4 machines) |
| priya@sylcloud.com | priya123 | Operator | CM-042, CM-041 |
| admin@greenearth.in | green123 | Admin | GE-001, GE-002 |
| admin@metrofood.in | metro123 | Admin | MF-001–003 |

**Change all passwords immediately after first login.**

Use: `POST /api/auth/change-password` with `{ currentPassword, newPassword }`
