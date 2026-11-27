# WISE² BLOCK WARZ — Verification & Test Report (`1.0.0-rc.1`)

**Date:** 2026-11-26  
**Environment:** Windows 11, Node.js `v24.18.1`, npm `11.16.0`, Python `3.13.14`, Google Chrome (`chrome.exe`) + `playwright-core@1.51.1`

## 1. Source Package Integrity (`00_MANIFEST.json`)
All 6 numbered V0.11 ZIP packages downloaded from Google Drive folder `1iWiakHVxTuBZCvBW_xdTSBCaSGgim9mZ` passed exact byte size, ZIP entry count, and SHA-256 verification before extraction:
- `01_Source_Docs_Tests.zip` — `51,956 B`, `40` entries — **PASS**
- `02_3D_Audio_UI_References.zip` — `3,007,539 B`, `49` entries — **PASS**
- `03_IMP_Originals_Manifest.zip` — `5,836,783 B`, `4` entries — **PASS**
- `04_IMP_Ivory_Crimson.zip` — `11,543,734 B`, `72` entries — **PASS**
- `05_IMP_Cobalt_Phantom.zip` — `11,516,739 B`, `72` entries — **PASS**
- `06_IMP_Emerald_Obsidian.zip` — `11,242,976 B`, `72` entries — **PASS**

## 2. Automated Unit, Arsenal, Lifecycle, Auth, Ranked & Security Suite (`npm test`)
All **8** automated suites passed (`exit code 0`):
1. `prototype/test.mjs` — Determinism, line clear, hold, boundary (**PASS**)
2. `online/arsenal.test.mjs` — Reward, selection, authorization, reversal, cooldown, shield, classic (**PASS**)
3. `online/full-arsenal.test.mjs` — **All 17 IMP Arsenal perks** (`freeze`, `flip`, `blackout`, `scramble`, `overload`, `storm`, `lockdown`, `phantom`, `fortress`, `detonator`, `reflect`, `second`, `clean`, `horizon`, `emp`, `resurrect`, `chaos`), friendly-fire rejection, countermeasures, Mayhem 2x energy, perfect clear, consecutive streak reset, monotonic event IDs (**PASS**)
4. `online/lifecycle.test.mjs` — Health check, 6 concurrent sessions, room capacity, host authorization, match start, session recovery, invalid token (`403`), premature rematch (`409`) (**PASS**)
5. `online/privacy.test.mjs` — Hidden `seed`/`bag`, owner-only `next`, blackout hiding `next` (**PASS**)
6. `online/profile-store.test.mjs` — Atomic persistence & duplicate match XP prevention (**PASS**)
7. `online/progression.test.mjs` — XP awards, caps, level progression (**PASS**)
8. `online/security-auth-ranked.test.mjs` — Security headers (`nosniff`, `DENY`), path traversal (`404`), `/data` & `server.mjs` isolation (`404`), oversized body (`413`), scrypt+HMAC account registration/login/verification, Cosmetic Vault lock enforcement (zero pay-to-win), Classic Ranked 1v1 queue + durable UUID `matchId` + ELO update + sanitized leaderboard, 2v2 bot team balancing, stage hot-swap, rejoin (**PASS**)

## 3. Independent Chrome Browser E2E Suite (`npm run test:browser`)
All **17/17** checks passed with **0 console/page errors** (full JSON log in `docs/BROWSER_E2E_REPORT.json`):
- Lobby renders all 6 approved IMP colorways (`ivory`, `obsidian`, `crimson`, `cobalt`, `phantom`, `emerald`) (**PASS**)
- IMP colorway selection updates live animated preview (**PASS**)
- Secure account registration & authenticated HUD badge (**PASS**)
- Cosmetic Reward Vault modal loads all 15 cosmetic-only items (**PASS**)
- 3D room creation, independent second browser context join, synchronized match start (**PASS**)
- Babylon.js v7.54.3 WebGL2 loads `board_frame.glb`, `stage_forge.glb`, flanking `energy_pylon_*.glb`, `carbon_weave.png`, and all 7 chamfered `obsidian_*.glb` blocks (`{"frame":true,"stage":true,"pylons":true,"blocks":7}`) (**PASS**)
- All 6 Phase 2 3D arena stages hot-swapped and verified (`forge`, `neon`, `horizon`, `distorted`, `temple`, `championship`) (**PASS**)
- Web Audio API initialized and decoded all 6 supplied WAV buffers (`select`, `clear`, `shield`, `elimination`, `attack`, `victory`) (**PASS**)
- Browser page reload reconnects seamlessly to active match via session recovery (**PASS**)
- Opponent departure concludes match, awards XP, and updates profile (**PASS**)
- Host rematch resets room cleanly back to lobby (**PASS**)
- Leave room + switch to 2D Canvas cleanly disposes WebGL engine/scene/containers (`mode: "2d"`) (**PASS**)
- Mobile portrait viewport (`390×844`, `hasTouch: true`) Solo Practice vs Bot + all 6 touch control buttons (`◀`, `▶`, `↻ Rotate`, `▼ Down`, `⤓ Drop`, `Hold`) + collapsible Opponents strip (**PASS**)
- Zero uncaught browser console or page errors (**PASS**)

## 4. Visual Evidence (`docs/screenshots/`)
- `docs/screenshots/01_lobby_obsidian_forged.png` — OBSIDIAN // FORGED lobby, 6 IMP colorways, account badge, deployment controls
- `docs/screenshots/02_3d_stage_forge.png` — Live Babylon 3D Forge Reactor stage with glowing chamfered obsidian blocks, ghost indicator, titanium frame, cyan pylons, Obsidian IMP & Crimson rival
- `docs/screenshots/03_3d_stage_championship.png` — Live Babylon 3D Championship Arena stage with golden pillars & glowing blocks
- `docs/screenshots/04_mobile_portrait_controls.png` — Mobile portrait `390×844` layout with collapsible opponents strip and 6-button touch deck
- `docs/screenshots/05_reward_vault.png` — Cosmetic Reward Vault modal (100% cosmetic, earned via gameplay)

## 5. Measured Performance & Unresolved Real-Hardware Items (Honest Status)
- **Bundle Size:** Tree-shaken `vendor/babylon.mjs` = **2.63 MB** uncompressed (~700 KB gzipped), down from 6.06 MB unoptimized.
- **Asset Audit:** `python tools/asset-audit.py` validated **269 assets** including **34 binary glTF 2.0 GLBs**.
- **Measured Browser FPS (Headless Software SwiftShader WebGL):**
  - Desktop 3D Cinematic (software CPU rasterizer `--use-angle=swiftshader`): `12–17 FPS` (`57–84 ms/frame`). Real hardware GPU desktop testing (target 60 FPS) and physical Android/iOS 6-device testing (target 30 FPS mobile) were **not** executed in this headless container and remain to be verified on physical devices.
- **Docker Build:** `Dockerfile`, `docker-compose.yml`, `deploy/Caddyfile`, `deploy/nginx.conf`, and backup scripts are authored and ready, but local Docker Desktop engine (`dockerDesktopLinuxEngine`) was not running during this session, so `docker compose up --build` was **not** executed locally.
- **Audio Soundtrack & 3D IMP Rig:** Original final music tracks and a rigged 3D IMP mesh were not supplied in V0.11; gameplay uses all 6 supplied WAV SFX + a toggleable Web Audio synth pulse bed, and animates the authoritative original IMP sprite frames cleanly outside the board.
