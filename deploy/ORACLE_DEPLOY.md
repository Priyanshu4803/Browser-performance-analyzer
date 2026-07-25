# Deploy on Oracle Cloud (Always Free, 24/7)

This runs the whole app — Express API, headless-Chrome Lighthouse audits, the
SQLite database, and the background monitor — on a free Oracle Cloud VM that
stays on permanently. Total cost: **$0** (within Oracle's Always Free tier).

Roughly 20–30 minutes end to end.

---

## 1. Create the free VM

1. Sign up at <https://www.oracle.com/cloud/free/> (needs a card for identity
   verification; Always Free resources are never charged).
2. **Compute → Instances → Create Instance.**
   - **Image:** Canonical **Ubuntu 22.04**.
   - **Shape:** *Ampere* **VM.Standard.A1.Flex** — set **2 OCPU / 12 GB RAM**
     (all within Always Free). ARM has plenty of headroom for Chrome.
     - If A1 capacity is unavailable in your region, retry later or pick a
       different availability domain.
   - **SSH keys:** upload your public key (or let it generate one — download it).
3. After it boots, note the **Public IP address**.

---

## 2. Open the firewall (two layers!)

Oracle blocks inbound traffic in **two** places. You must open port **3000**
(or 80/443 if you add Caddy) in both:

**a) OCI Security List (cloud firewall)**
- Networking → **Virtual Cloud Networks** → your VCN → **Subnet** → **Security List**.
- **Add Ingress Rule:** Source `0.0.0.0/0`, IP Protocol `TCP`,
  Destination Port Range `3000`.

**b) The VM's own iptables** — handled automatically by the setup script below.

---

## 3. Get the code onto the VM

SSH in (user is `ubuntu`):

```bash
ssh -i /path/to/your_key ubuntu@<PUBLIC_IP>
```

Then get the project there. Easiest is git:

```bash
sudo apt-get update -y && sudo apt-get install -y git
git clone <your-repo-url> browser-performance-analyzer
cd browser-performance-analyzer
```

> No git remote? From your Mac you can copy it up instead:
> `rsync -av --exclude node_modules --exclude data.db ./ ubuntu@<PUBLIC_IP>:~/browser-performance-analyzer/`

---

## 4. Run the setup script

```bash
bash deploy/oracle-setup.sh
```

This installs Node 20, Chromium, build tools, all dependencies, builds the
React client, opens port 3000 in iptables, and starts the server under **pm2**
(which auto-restarts it on crash and on reboot).

---

## 5. Add your Gemini key

```bash
nano .env          # set GEMINI_API_KEY=... (and SLACK_WEBHOOK_URL if you want alerts)
pm2 restart all
```

`CHROME_PATH` and `PORT` are already filled in by the script.

---

## 6. Open it

```
http://<PUBLIC_IP>:3000
```

That's your live URL. 🎉 The monitor now runs 24/7 and data persists in
`data.db` on the VM's disk.

---

## Optional: a real domain + HTTPS (free)

An IP:port URL works but isn't pretty and isn't HTTPS. To get
`https://something.duckdns.org` for free:

1. Grab a free subdomain at <https://www.duckdns.org> and point it at your VM's
   public IP.
2. Add ingress rules for TCP **80** and **443** (both firewall layers).
3. Install Caddy (automatic Let's Encrypt HTTPS):
   ```bash
   sudo apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl
   curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
   curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
   sudo apt-get update && sudo apt-get install -y caddy
   ```
4. Put your domain in [`deploy/Caddyfile`](./Caddyfile), copy it to
   `/etc/caddy/Caddyfile`, then `sudo systemctl restart caddy`.

Caddy reverse-proxies 443 → the app on 3000 and manages the certificate
automatically. Now: `https://your-name.duckdns.org`.

---

## Operating it

| Task | Command |
|------|---------|
| View logs | `pm2 logs` |
| Restart after `.env` change | `pm2 restart all` |
| Status | `pm2 status` |
| Update code | `git pull && npm run build && pm2 restart all` |
| Back up data | copy `data.db` off the VM (`scp`) |

## Notes & gotchas
- **Memory:** headless Chrome is hungry. The A1 shape (12 GB) is comfortable;
  the tiny AMD Always-Free micro (1 GB) is **not** recommended — Lighthouse can
  OOM there.
- **Single-user:** there's no auth. Anyone with the URL sees/edits the same
  dashboard, budgets, and alerts. Don't expose sensitive audits, or add auth
  first.
- **`data.db` persists** across restarts/redeploys because it's a normal file
  on the VM disk — just don't delete it. Back it up before big changes.
