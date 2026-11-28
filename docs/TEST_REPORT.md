# WISE² BLOCK WARZ — V11.1 Mandatory IMP Visual Integration & Engineering Verification Report

**Date:** 2026-11-28  
**Branch:** `main` (upgraded from baseline `f034d47`)  
**Environment:** Windows 11, Node.js `v24.18.1`, npm `11.16.0`, Python `3.13.14`, Google Chrome + `playwright-core@1.51.1`

## 1. V11.1 Mandatory IMP Visual Integration (Approved `visual_v05` Studio Assets)
- Eliminated 100% of legacy `/assets/imp/` UI references and replaced the generic procedural 3D character with the **actual approved studio IMP visuals** (`assets/visual_v05/imps/{skin}_standing.{webp,png}` + 92-frame 10-clip `assets/visual_v05/rig_atlases/{skin}_rig.{webp,png}`) across every screen:
  - **Lobby Character Selection & Hero Showcase** (`#skins`, `#impShowcaseCanvas`): All 6 approved IMP colorways (`ivory`, `obsidian`, `crimson`, `cobalt`, `phantom`, `emerald`) with zero crowns and non-mirrored `W²` chest emblem.
  - **Live 3D Babylon Arena Mascot** (`online/imp-rig.mjs`, `vendor/babylon.mjs`): Native Babylon.js `SpriteManager` + `Sprite` mounted on a colorway-lit obsidian pedestal cleanly outside the 10×20 grid, driven by `ImpPresentation`.
  - **Live Match HUD & 6-Player Opponent Cards** (`#mainImpCanvas`, `#opponentsGrid`), **Victory / Results Table** (`#resultsBody`), and **Cosmetic Reward Vault** (`#vaultImpImg`).
  - **Cache Control & Busting:** Query-versioned (`?v=11.1`) asset URLs + `Cache-Control: no-store` on HTML/JS/CSS and `max-age=60, must-revalidate` on `/assets/` (`online/server.mjs`).
  - **WebP Optimization:** Preserved original PNGs and added optimized WebP assets (`~62–77%` smaller) with automatic PNG fallback.
  - **Honest Missing-Asset Disclosure:** See `docs/V11_1_VISUAL_INTEGRATION_AUDIT.md` (no standalone `1024×1024` `seated`/`airborne` still masters or rigged 3D `.glb` IMP mesh were present in `handoff_05` or Drive).

## 2. Automated Test Suite Results (V11.1)
- **`npm test`:** **11/11 suites PASSED** (`exit code 0`):
  1. `prototype/test.mjs` — determinism, line clear, hold, boundary
  2. `online/arsenal.test.mjs` — reward, selection, authorization, reversal, cooldown, shield, classic
  3. `online/full-arsenal.test.mjs` — all 17 perks, countermeasures, targeting, Mayhem 2x, streak reset, monotonic events
  4. `online/imp-presentation.test.mjs` — 30/60/120Hz determinism, stale packet guard, one-shot, teleport, disposal
  5. `online/imp-rig.test.mjs` — ImpMotion clock, 92-frame rig manifest, all 6 approved V11.1 `visual_v05` skins verified on disk with zero legacy paths & 13 state transitions
  6. `online/lifecycle.test.mjs` — health, 6 sessions, capacity, host auth, start, recovery, invalid token, premature rematch
  7. `online/privacy.test.mjs` — seed/bag hidden, owner-only next, blackout
  8. `online/profile-store.test.mjs` — atomic persistence & duplicate XP prevention
  9. `online/progression.test.mjs` — XP awards, caps, levels
  10. `online/security-auth-ranked.test.mjs` — security headers, traversal, 413, scrypt/HMAC auth, vault lock, Classic Ranked ELO, leaderboard, 2v2 bot balance, stage swap, rejoin
  11. `online/six-client-stress.test.mjs` — **6 independent clients completing FFA, 2v2, and 3v3 under 150ms simulated RTT** (server avg `18.08ms`, max `32.59ms`, forged score/action rejected, reconnect recovery verified)
- **`python tools/asset-audit.py`:** **366 assets; 34 GLBs validated** (`docs/ASSET_MANIFEST.json`).
- **`npm run test:browser`:** **22/22 independent Google Chrome E2E checks PASSED** with **0 console/page errors**, **`0` stale `/assets/imp/` requests**, and **`44` live `/assets/visual_v05/` requests** (`docs/BROWSER_E2E_REPORT.json`).
- **`npm run bench:gpu` (Real Hardware Integrated GPU — Intel Iris Xe Graphics Direct3D11):**
  - Desktop 3D Cinematic (`1366×860`): **59 FPS avg / 60 FPS peak (`16.66ms`)**
  - Desktop 3D Balanced (`1366×860`): **60 FPS avg / 60 FPS peak (`16.68ms`)**
  - Mobile Portrait 3D Balanced (`390×844`): **60 FPS avg / 61 FPS peak (`16.66ms`)**
  - Full log: `docs/GPU_BENCHMARK_REPORT.json`

## 3. Visual Evidence (`docs/screenshots/`)
- **Before V11.1 Baseline (`f034d47`):** `docs/screenshots/before_v11_0/`
- **V11.1 Upgraded Lobby, Vault & Victory:**
  - `docs/screenshots/01_lobby_obsidian_forged.png` — All 6 approved IMP portraits + animated Obsidian Forged hero showcase
  - `docs/screenshots/05_reward_vault.png` — Cosmetic Reward Vault with approved IMP header (100% cosmetic, zero pay-to-win)
  - `docs/screenshots/07_victory_results.png` — Victory screen featuring approved IMP portraits in standings table
- **All 6 Approved IMP Colorways Individually Verified in Live 3D Gameplay:**
  - `docs/screenshots/v11_1_imp_ivory.png`
  - `docs/screenshots/v11_1_imp_obsidian.png`
  - `docs/screenshots/v11_1_imp_crimson.png`
  - `docs/screenshots/v11_1_imp_cobalt.png`
  - `docs/screenshots/v11_1_imp_phantom.png`
  - `docs/screenshots/v11_1_imp_emerald.png`
- **6-Player Simultaneous All-Colorway Match & Stages:**
  - `docs/screenshots/v11_1_six_player_all_imps.png` — 6P FFA live match displaying Obsidian (3D + HUD) alongside Ivory, Crimson, Cobalt, Phantom, and Emerald simultaneously
  - `docs/screenshots/02_3d_stage_forge.png`, `docs/screenshots/03_3d_stage_championship.png`, `docs/screenshots/06_3d_stage_distorted.png`, `docs/screenshots/04_mobile_portrait_controls.png`

## 4. Honest Remaining Environment Notes
- Desktop integrated GPU (Intel Iris Xe) achieved locked **60 FPS** in both 3D Cinematic and 3D Balanced modes; physical Android Chrome and iOS Safari handset testing across 6 simultaneous devices remains to be run on physical phones.
- Local Docker Desktop engine was not running; `Dockerfile`, `docker-compose.yml`, `deploy/Caddyfile`, and `deploy/nginx.conf` are ready for container build on a running Docker host.
