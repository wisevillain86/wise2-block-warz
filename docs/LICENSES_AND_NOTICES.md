# WISE² BLOCK WARZ — Open-Source Dependency & Licensing Audit

**Audit Date:** 2026-11-26  
**Release Candidate:** `1.0.0-rc.1`  
**Security Audit (`npm audit`):** `0 vulnerabilities`  
**License Policy Compliance:** 100% Permissive Commercial-Compatible (**Apache-2.0** & **MIT** only). Zero GPL, AGPL, LGPL, or unlicensed third-party packages.

## 1. Runtime & Build Dependencies (Verified in `package-lock.json`)

All dependencies were installed with `npm install --ignore-scripts`, pinned to exact versions, and verified against npm registry SRI `sha512` hashes.

| Package | Version | Role | License | Commercial Safe | Lockfile Integrity (Prefix) |
|---|---:|---|---|---|---|
| `@babylonjs/core` | `7.54.3` | 3D WebGL PBR engine (bundled into `vendor/babylon.mjs`) | Apache-2.0 | Yes | `sha512-P5ncXVd8GEUJL...` |
| `@babylonjs/loaders` | `7.54.3` | glTF 2.0 / GLB loader (bundled into `vendor/babylon.mjs`) | Apache-2.0 | Yes | `sha512-RBPmOsaMTxi6G...` |
| `babylonjs-gltf2interface` | `7.54.3` | glTF 2.0 schema types (transitive of loaders) | Apache-2.0 | Yes | `sha512-ZAWYFyE+SOczf...` |
| `esbuild` | `0.25.0` | Build-time ESM bundler & tree-shaker | MIT | Yes | `sha512-BXq5mqc8ltbaN...` |
| `@esbuild/*` | `0.25.0` | Platform-specific esbuild binaries (dev only) | MIT | Yes | Verified in `package-lock.json` |
| `playwright-core` | `1.51.1` | Automated independent Chrome E2E verification (dev only) | Apache-2.0 | Yes | `sha512-/crRMj8+j/Nq5...` |

### Server Runtime Dependencies
- **Zero third-party npm packages required at server runtime.** `online/server.mjs`, `online/auth.mjs`, `online/profile-store.mjs`, `online/arsenal.mjs`, `online/progression.mjs`, and `online/privacy.mjs` rely strictly on Node.js built-in modules (`node:http`, `node:fs`, `node:path`, `node:url`, `node:crypto`).

## 2. Bundled Legal Notices
- `vendor/babylon.mjs` was compiled with esbuild `legalComments: 'linked'`, preserving upstream Apache-2.0 notices alongside the vendor bundle (`vendor/babylon.mjs.LEGAL.txt` when emitted by esbuild).
- Apache License 2.0 full text applies to `@babylonjs/core`, `@babylonjs/loaders`, `babylonjs-gltf2interface`, and `playwright-core`.
- MIT License applies to `esbuild`.

## 3. WISE² Ecosystem, VENOM COLLECTOR & Game Tech Radar Cross-Review
- **VENOM COLLECTOR (`VENOM_COLLECTOR_AUDIT.md`)**: Reviewed local governance registry (117 upstream repos). Confirmed strict quarantine of AGPL-3.0 and unlicensed repos; none were merged into Block Warz.
- **WISE² Game Arsenal (`WISE2-GAME-ARSENAL/docs/THIRD_PARTY.md` & `WEB3D_DECISION.md`)**: Confirmed Babylon.js is approved as Apache-2.0 commercial-compatible; Godot/Unreal-specific modules were intentionally excluded from the browser stack per `docs/SOURCE_AUDIT.md`.
- **Original Assets & IP**:
  - All 6 IMP colorway sprite sheets (216 frames + 3 originals), 6 WAV audio cues, 7 UI SVGs, 14 GLB blocks, 7 GLB energy pylons, 1 GLB board frame, 12 GLB arena/stage meshes, and procedural `carbon_weave.png` are preserved from the supplied V0.11 WISE² package.
  - No crowns, no unauthorized character redesigns, and no Tetris trademark strings are used.
  - Note: Final licensed soundtrack audio was not bundled in V0.11; an original zero-dependency Web Audio procedural synth pulse bed is provided as a toggleable background layer alongside the 6 supplied WAV sound effects.
