# WISE² BLOCK WARZ — Release Candidate `1.0.0-rc.1`

Playable desktop & mobile OBSIDIAN // FORGED release candidate built directly on the V0.11 engineering baseline (zero rebuilds from scratch; original IMP art, 6 colorways, W² chest emblem, no crowns, cosmetic-only progression).

## Quick Start
```bash
npm install --ignore-scripts
npm run build:3d
npm start
```
Open **http://localhost:8080** on desktop or `http://<LAN-IP>:8080` on mobile.

## Verification Commands
```bash
npm test            # Unit, 17-perk Arsenal, 6-player lifecycle, privacy, progression, auth, ranked ELO & security
npm run test:browser # Real Chrome E2E: 3D Babylon + all 6 stages, Web Audio, reload rejoin, rematch, mobile touch
npm run audit:assets # SHA-256 asset & GLB validation -> docs/ASSET_MANIFEST.json
```

## Key Documentation
- `docs/INSTALL_AND_DEPLOY.md` — Local run, Docker + Caddy/Nginx HTTPS reverse proxy, backups, health checks
- `docs/TEST_REPORT.md` & `docs/BROWSER_E2E_REPORT.json` — Measured test logs, FPS, and screenshots (`docs/screenshots/`)
- `docs/ASSET_INVENTORY.md` & `docs/ASSET_MANIFEST.json` — Complete inventory of all 269 validated assets (34 GLBs)
- `docs/LICENSES_AND_NOTICES.md` — Pinned dependency audit (`package-lock.json`, 0 vulnerabilities, Apache-2.0 & MIT only)
