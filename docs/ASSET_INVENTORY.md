# WISE² BLOCK WARZ — Complete Asset Inventory & Gameplay Wiring

**Validated Assets:** `269` files (including `34` binary glTF 2.0 `.glb` meshes)  
**Machine-Readable SHA-256 Manifest:** `docs/ASSET_MANIFEST.json` (`python tools/asset-audit.py`)

## 1. Original IMP Character Art (`assets/imp/`)
- **Authoritative Source Sheets (3):** `standing_original.png`, `seated_original.png`, `airborne_original.png`
- **6 Cosmetic Colorways (216 frames total — 12 frames × 3 poses × 6 skins, `362×362` RGBA):**
  - `ivory`, `obsidian`, `crimson`, `cobalt`, `phantom`, `emerald`
  - **Gameplay Wiring:** Animated in Lobby showcase (`standing`), Waiting/KO states (`seated`), Active match (`standing`), and Line-Clear / Perk / Attack reactions (`airborne`). Kept strictly outside playable board grid cells. Reduced-Motion freezes on frame `00.png`.
  - **Design Lock Compliance:** Preserves original face, horns, tail, glowing cyan eyes, proportions, and `W²` chest emblem. Zero crowns, zero redesigns.
  - **Sprite Crop Boundary Audit:** Automated RGBA alpha bounding-box check across all 18 skin/pose groups (216 frames) confirmed original source alpha is retained; all 18 groups have subtle outer glow/horn/tail pixels touching frame edges (`0` or `362`), matching the V0.11 `manifest.json` note (`draft palette swaps`). Displayed inside padded `object-fit: contain` UI frames so no harsh clipping occurs in gameplay. Rigged 3D IMP mesh is not yet supplied; sprites remain authoritative until an approved 3D rig is modeled.

## 2. Phase 2 3D Arena Stages (`assets/phase2/stage_*.glb`)
All 6 geometrically distinct stages are integrated into `online/renderer.mjs` (`STAGES`), oriented from Z-up to Babylon Y-up (`rotation.x = -Math.PI / 2`), bounds-normalized via `getHierarchyBoundingVectors()`, and hot-swappable in lobby or live preview with clean GPU container disposal:
1. `stage_forge.glb` — **Forge Reactor** (cyan accent, 17 meshes)
2. `stage_neon.glb` — **Neon District** (violet accent, 25 meshes)
3. `stage_horizon.glb` — **Event Horizon** (blue accent, 33 meshes)
4. `stage_distorted.glb` — **Distorted Dimension** (red/blue split accent, 11 meshes)
5. `stage_temple.glb` — **Silent Temple** (emerald accent, 5 meshes)
6. `stage_championship.glb` — **Championship Arena** (gold accent, 6 meshes)

## 3. Chamfered Obsidian 3D Block Meshes (`assets/phase2/obsidian_*.glb`)
All 7 multi-part PBR chamfered Obsidian blocks (obsidian body + titanium silver frame + emissive energy bezel) are loaded once into Babylon `AssetContainer`s and pooled via `instantiateModelsToScene` (zero per-frame mesh allocations):
- `obsidian_cyan.glb` (I-piece)
- `obsidian_gold.glb` (O-piece)
- `obsidian_violet.glb` (T-piece)
- `obsidian_blue.glb` (J-piece)
- `obsidian_ivory.glb` (L-piece + cloned dark graphite material override for garbage rows)
- `obsidian_green.glb` (S-piece)
- `obsidian_red.glb` (Z-piece)

## 4. Arena Energy Pylons, Board Frame & Carbon Texture
- **Energy Pylons (`assets/phase2/energy_pylon_*.glb`, 7 files):** Matched dynamically to the active arena stage accent and positioned flanking the 3D playfield left & right, with emissive lighting reactive to the player's Arsenal energy meter.
- **Board Frame (`assets/meshes/board_frame.glb`):** Frames the 10×20 3D playfield alongside the Cosmetic Reward Vault rim trim.
- **Carbon Weave Texture (`assets/phase2/carbon_weave.png`):** Applied as tiled PBR albedo texture on the 3D playfield backplate (`5×10` UV tiling).
- **Retained V0.1 Prototype Meshes (`assets/meshes/arena_*.glb`, `block_*.glb`, 13 files):** Preserved intact in repository for backwards compatibility and asset lineage.

## 5. Audio Cues (`assets/audio/*.wav`)
All 6 supplied 22.05 kHz 16-bit mono PCM WAV files (0.300s each) are decoded and cached by `online/audio.mjs` on user interaction, mapped with monotonic server `eventId` deduplication and pitch/filter variations across all 17 perks:
- `select.wav` — UI navigation, perk choice, match start
- `clear.wav` — Line clears (pitch-scaled 1–4 lines) and Core Detonator
- `attack.wav` — Incoming/outgoing garbage attacks & offensive perks (Freeze, Flip, Blackout, Overload, Storm, Horizon, EMP, Chaos)
- `shield.wav` — Fortress Shield, Mirror Reflect, System Cleanse, and blocked attacks
- `elimination.wav` — Player top-out / KO
- `victory.wav` — Match win, Second Chance rescue, Crew Resurrect

## 6. UI Vector Icons (`assets/ui/*.svg`)
All 7 supplied SVG assets are wired into the OBSIDIAN // FORGED HUD:
- `wordmark.svg` — Primary header brand wordmark
- `attack.svg`, `bomb.svg`, `freeze.svg`, `rescue.svg`, `reversal.svg`, `shield.svg` — Mapped onto all 17 IMP Arsenal perk cards (`PERK_META` in `online/arsenal.mjs`) and `<link rel="icon">`.

## 7. Historical Reference (`assets/reference/battle-concept.png`)
- Retained for archive reference only; **not** used in runtime UI or character rendering per V0.11 design lock (contains rejected crown imagery).
