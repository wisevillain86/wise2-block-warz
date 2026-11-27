# WISE² BLOCK WARZ — Installation, Testing & Production Deployment Guide

## 1. Prerequisites
- **Node.js 22+** (verified on Node `v24.18.1` and `node:22-alpine`)
- **Modern browser** with WebGL2 (Chrome, Edge, Safari, Firefox) — automatic lightweight 2D Canvas mode included for low-power mobile devices and integrated graphics.
- **Optional for production hosting:** Docker + Docker Compose (with Caddy HTTPS or Nginx HTTPS).

## 2. Quick Local Run (Desktop & LAN Mobile Playtest)
```bash
cd blockwarz
npm install --ignore-scripts
npm run build:3d
npm start
```
Open **http://localhost:8080** on desktop, or open `http://<YOUR_LAN_IP>:8080` from mobile devices on the same Wi-Fi network.

### Quality Modes
- **3D Cinematic (Babylon WebGL):** Full PBR chamfered obsidian GLB blocks, all 6 Phase 2 3D arena stages, flanking energy pylons, carbon weave playfield, GlowLayer, particle bursts.
- **3D Balanced (Mobile / iGPU):** Reduced hardware scaling, no GlowLayer, reduced particles for 30+ FPS on mobile / integrated graphics.
- **2D Performance (Canvas Lightweight):** Zero WebGL overhead; ideal for older mobile browsers and integrated GPUs.

## 3. Running Automated Tests
```bash
# Unit, 17-perk Arsenal, 6-player lifecycle, privacy, progression, auth, ranked ELO & security tests
npm test

# Independent Google Chrome / Edge Browser E2E Suite (3D arenas, Web Audio, multiplayer, mobile touch)
npm run test:browser

# Regenerate hashed asset inventory manifest
npm run audit:assets
```

## 4. Production Deployment (Docker + Automatic HTTPS + Persistent Storage)
1. Set a strong 64-character hex `AUTH_SECRET` in your environment (never commit secrets into git):
   ```bash
   export AUTH_SECRET="$(node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))")"
   export BW_DOMAIN="blockwarz.yourdomain.com"
   ```
2. Launch behind Caddy automatic HTTPS with persistent `/app/data` volume:
   ```bash
   docker compose up -d --build
   ```
3. Verify health check:
   ```bash
   curl -fsS http://127.0.0.1:8080/healthz
   ```
4. Schedule backups of persistent accounts & progression (`/app/data/profiles.json`, `/app/data/accounts.json`):
   ```bash
   ./deploy/backup-data.sh
   ```

*(An alternative `deploy/nginx.conf` is also provided for Nginx + Let's Encrypt deployments, with SSE `proxy_buffering off` pre-configured.)*
