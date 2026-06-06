#!/usr/bin/env bash
# deploy.sh — one-time server setup + first deploy on Ubuntu 22/24
# Run as root or with sudo: bash deploy.sh
set -euo pipefail

DOMAIN="axymix.com"
APP_DIR="/opt/axymix"
REPO_URL="https://github.com/YOUR_ORG/axymix.git"   # ← update this
EMAIL="aksh@axymix.com"                               # ← Let's Encrypt contact

echo "==> Installing system packages"
apt-get update -q
apt-get install -y -q git curl docker.io docker-compose-v2 certbot ufw

echo "==> Configuring firewall"
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

echo "==> Starting Docker"
systemctl enable --now docker

echo "==> Cloning repository"
if [ ! -d "$APP_DIR" ]; then
  git clone "$REPO_URL" "$APP_DIR"
else
  echo "    $APP_DIR already exists — pulling latest"
  git -C "$APP_DIR" pull origin main
fi
cd "$APP_DIR"

echo "==> Creating .env.docker from example (EDIT THIS FILE before continuing)"
if [ ! -f .env.docker ]; then
  cp .env.docker.example .env.docker
  echo ""
  echo "  !!  Edit $APP_DIR/.env.docker with real secrets, then re-run this script."
  echo "  !!  nano $APP_DIR/.env.docker"
  exit 1
fi

echo "==> Obtaining SSL certificate (Let's Encrypt)"
# First, start a temporary HTTP server for the ACME challenge
docker run --rm -d --name certbot-temp -p 80:80 \
  -v /var/www/certbot:/var/www/certbot \
  nginx:alpine || true

certbot certonly \
  --webroot \
  --webroot-path /var/www/certbot \
  --non-interactive \
  --agree-tos \
  --email "$EMAIL" \
  -d "$DOMAIN" -d "www.$DOMAIN" || \
certbot certonly \
  --standalone \
  --non-interactive \
  --agree-tos \
  --email "$EMAIL" \
  -d "$DOMAIN" -d "www.$DOMAIN"

docker stop certbot-temp 2>/dev/null || true

echo "==> Running database migrations"
node database/migrate.js up

echo "==> Building and starting production services"
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d

echo "==> Waiting for gateway health check"
sleep 15
curl -f http://localhost:3001/health && echo "Gateway is healthy" || echo "WARNING: Gateway health check failed — check logs"

echo ""
echo "==> Setting up auto-renewal cron for SSL certificates"
(crontab -l 2>/dev/null; echo "0 3 * * * docker compose -f $APP_DIR/docker-compose.prod.yml exec certbot certbot renew --quiet") | crontab -

echo ""
echo "✓ Deployment complete."
echo "  Site:      https://$DOMAIN"
echo "  Logs:      docker compose -f $APP_DIR/docker-compose.prod.yml logs -f"
echo "  Status:    docker compose -f $APP_DIR/docker-compose.prod.yml ps"
