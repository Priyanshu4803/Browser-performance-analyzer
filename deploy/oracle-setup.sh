#!/usr/bin/env bash
#
# Provisioning script for a fresh Oracle Cloud "Always Free" Ubuntu 22.04 VM
# (ARM Ampere A1 recommended: more RAM = happier headless Chrome).
#
# Run it ON the VM, from the repo root, as the default `ubuntu` user:
#     cd ~/browser-performance-analyzer
#     bash deploy/oracle-setup.sh
#
# It installs Node 20, Chromium, build tools, project deps, builds the React
# client, and starts the server under pm2 so it survives reboots.
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
echo "==> App directory: $APP_DIR"

echo "==> Installing system packages (Node 20, Chromium, build tools)…"
sudo apt-get update -y
# Node 20 from NodeSource
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs build-essential python3 fonts-liberation

# Chromium: prefer the snap (default on Ubuntu 22.04), fall back to apt.
if ! command -v chromium >/dev/null 2>&1 && [ ! -x /snap/bin/chromium ]; then
  sudo snap install chromium || sudo apt-get install -y chromium-browser || true
fi

# Resolve the Chromium binary path.
CHROME_BIN="$(command -v chromium || command -v chromium-browser || echo /snap/bin/chromium)"
echo "==> Using Chromium at: $CHROME_BIN"

echo "==> Installing project dependencies…"
cd "$APP_DIR"
npm install
npm run build   # installs client deps + builds React into public/

echo "==> Writing .env (edit it afterwards to add your GEMINI_API_KEY)…"
if [ ! -f .env ]; then
  cat > .env <<EOF
PORT=3000
CHROME_PATH=$CHROME_BIN
# Add your Gemini key for AI diagnosis (optional):
# GEMINI_API_KEY=your-key-here
GEMINI_MODEL=gemini-2.0-flash
# Optional: get alerts in Slack/Discord
# SLACK_WEBHOOK_URL=
EOF
else
  # Ensure CHROME_PATH is present/updated in an existing .env
  grep -q '^CHROME_PATH=' .env && sudo sed -i "s#^CHROME_PATH=.*#CHROME_PATH=$CHROME_BIN#" .env || echo "CHROME_PATH=$CHROME_BIN" >> .env
fi

echo "==> Opening port 3000 in the VM firewall (iptables)…"
# Oracle Ubuntu images block everything but SSH by default.
sudo iptables -I INPUT -p tcp --dport 3000 -j ACCEPT || true
sudo netfilter-persistent save || (sudo apt-get install -y iptables-persistent && sudo netfilter-persistent save) || true

echo "==> Installing pm2 and starting the app…"
sudo npm install -g pm2
pm2 start deploy/ecosystem.config.cjs
pm2 save
# Configure pm2 to start on boot (prints a command you must run once).
pm2 startup systemd -u "$USER" --hp "$HOME" | tail -n 1 | sudo bash || true
pm2 save

echo ""
echo "======================================================================"
echo " Done. The app is running under pm2 on port 3000."
echo ""
echo " 1. Edit $APP_DIR/.env to add GEMINI_API_KEY, then: pm2 restart all"
echo " 2. In the OCI Console, add an ingress rule for TCP 3000 to the"
echo "    subnet's Security List (see deploy/ORACLE_DEPLOY.md)."
echo " 3. Visit:  http://<your-vm-public-ip>:3000"
echo ""
echo " Logs:     pm2 logs"
echo " Restart:  pm2 restart all"
echo "======================================================================"
