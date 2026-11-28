# WISE² BLOCK WARZ — V11.1 Mandatory IMP Visual Integration Audit

**Audit Baseline:** `main` @ `f034d47`  
**Audit Date:** 2026-11-27

## 1. Root Cause of Release-Blocking Visual Gap in `f034d47`
In `f034d47`, the newly approved `WISE2_BLOCK_WARZ_handoff_05.zip` IMP visual masters and animation atlases were copied to `assets/visual_v05/`, **but the live application was not switched to load them**:
1. `online/client.mjs` and `online/index.html` still pointed `sprite()` to the legacy V0.11 `362×362` directory `/assets/imp/{skin}/{pose}/{frame}.png`.
2. `online/imp-rig.mjs` rendered a generic procedural sphere/capsule mesh in the 3D Babylon scene instead of rendering the approved studio IMP graphics (`assets/visual_v05/rig_atlases/{skin}_rig.*` + `assets/visual_v05/imps/{skin}_standing.*`).
3. Reward Vault and Results/Victory views did not showcase the approved IMP portraits.

## 2. Complete Approved Asset Inventory vs Live Runtime Status (Post-V11.1 Integration)

| Asset Group | Approved Files Located | Resolution / Format | Runtime Integration in V11.1 |
|---|---|---|---|
| **6 Approved Studio IMP Masters** | `assets/visual_v05/imps/{ivory,obsidian,crimson,cobalt,phantom,emerald}_standing.png` (+ optimized `.webp`) | `1024×1024` RGBA | **INTEGRATED** — Lobby picker, Reward Vault showcase, Opponent cards, Victory/Results table, instant fallback |
| **6 Approved 92-Frame 10-Clip Rig Atlases** | `assets/visual_v05/rig_atlases/{ivory,obsidian,crimson,cobalt,phantom,emerald}_rig.png` (+ optimized `.webp` + `manifest.json`) | `3840×3840` RGBA (`10×10`, `384px` cells, 10 clips) | **INTEGRATED** — Live Babylon.js `SpriteManager` 3D arena mascot (`imp-rig.mjs`), Lobby Hero Canvas, Live Match HUD IMP Canvas (all driven by `ImpPresentation`) |
| **6 Approved 16-Frame Motion Atlases** | `assets/visual_v05/atlases/{ivory,obsidian,crimson,cobalt,phantom,emerald}_motion.png` + `manifest.json` | `2048×2048` RGBA (`4×4`, `512px` cells) | **PRESERVED & REGISTERED** — Retained as lightweight 2-clip atlas fallback |
| **17 Custom Perk Icons** | `assets/perks/{17 perks}.{svg,png}` | `256×256` RGBA + SVG | **INTEGRATED** — All 17 perks in `online/arsenal.mjs` (`PERK_META`) |
| **5 Seamless PBR Textures** | `assets/textures/tex_carbon_{albedo,normal,roughness}.png`, `tex_titanium_{brushed_albedo,normal}.png` | `1024×1024` PNG | **INTEGRATED** — Babylon.js `PBRMaterial` on board backplate and forged titanium rim |
| **Forged Wordmark & Hero Lobby** | `assets/ui/wordmark_forged.png`, `assets/ui/hero_lobby_bg.jpg` | `1600×420` RGBA / `1920×1080` JPG | **INTEGRATED** — Topbar wordmark + lobby chamber backdrop |
| **6 Named Arena Backdrops (Desktop + Mobile)** | `assets/arenas/bg_{forge,neon,horizon,distorted,temple,championship}_{desktop,mobile}.jpg` | `1920×1080` & `1080×1920` | **INTEGRATED** — Dynamic stage backdrop behind transparent 3D Babylon canvas & 2D board |
| **Legacy V0.11 IMP Reference Sheets** | `assets/imp/{standing,seated,airborne}_original.png` & `assets/imp/{skin}/...` | `362×362` RGBA | **RETIRED FROM LIVE UI** — Zero runtime references in `online/index.html` or `online/client.mjs`; kept strictly as historical archive |

## 3. Explicitly Identified Missing Approved Assets (Honest Report)
Per V11.1 strict rules (do not invent replacements or silently reuse outdated graphics):
1. **Standalone `seated` and `airborne` `1024×1024` still masters for the 6 colorways** were NOT included in `WISE2_BLOCK_WARZ_handoff_05.zip` (nor in any other Google Drive folder or local archive).
   - **How V11.1 handles them cleanly without reverting to old art:** `airborne`, `takeoff`, `land`, `perk`, `damage`, `victory`, and `defeat` are ALL present in the approved 92-frame `rig_atlases/{skin}_rig.*` and are rendered directly from those approved frames; lobby/waiting states use the approved `idle` clip from `rig_atlases` / `imps/{skin}_standing.*` (never silently falling back to outdated V0.11 sprites!).
2. **Rigged 3D `.glb` IMP Character Mesh** was NOT supplied in any Drive folder or local archive.
   - **How V11.1 handles it cleanly:** Replaces the generic procedural sphere/capsule character in `online/imp-rig.mjs` with a native Babylon.js **`SpriteManager` + `Sprite`** rendering the **exact approved studio IMP artwork** from `assets/visual_v05/rig_atlases/{skin}_rig.*` on the obsidian arena pedestal at **60 FPS**.

## 4. V11.1 Runtime & Performance Verification Summary
- **Stale Reference Audit:** `0` runtime references to legacy `/assets/imp/` in `online/` (`legacy=0`, `approvedV05=44` verified live network requests in Chrome E2E).
- **Automated Node Suites (`npm test`):** **11/11 PASSED** (`imp-rig.test.mjs` verifies all 6 approved colorways exist on disk under `assets/visual_v05/` and zero legacy paths).
- **Asset Audit (`python tools/asset-audit.py`):** **366 assets; 34 GLBs validated**.
- **Google Chrome E2E (`npm run test:browser`):** **22/22 PASSED**, `0` console/page errors:
  - All 6 approved IMP colorways individually tested & screenshotted in live 3D gameplay: `docs/screenshots/v11_1_imp_{ivory,obsidian,crimson,cobalt,phantom,emerald}.png`
  - 6-player match displaying all 6 approved IMP colorways simultaneously: `docs/screenshots/v11_1_six_player_all_imps.png`
  - Before (`docs/screenshots/before_v11_0/`) vs After (`docs/screenshots/01_lobby_obsidian_forged.png`, `02_3d_stage_forge.png`, `05_reward_vault.png`, `07_victory_results.png`, `03_3d_stage_championship.png`, `06_3d_stage_distorted.png`, `04_mobile_portrait_controls.png`)
- **Real Hardware GPU Benchmark (`npm run bench:gpu` — Intel Iris Xe Graphics Direct3D11):**
  - Desktop 3D Cinematic (`1366×860`): **59 FPS avg / 60 FPS peak (`16.66ms`)**
  - Desktop 3D Balanced (`1366×860`): **60 FPS avg / 60 FPS peak (`16.68ms`)**
  - Mobile Portrait 3D Balanced (`390×844`): **60 FPS avg / 61 FPS peak (`16.66ms`)**
