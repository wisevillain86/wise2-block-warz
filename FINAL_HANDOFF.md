# BLOCK WARZ V0.8 — hardening and handoff
Run `node online/server.mjs`. Canvas is the verified default code path; optional 3D adapter is experimental. To enable it, bundle a pinned, license-reviewed Babylon.js ES module exposing the used classes into vendor/babylon.mjs, then open /?3d. No vendor bundle is supplied. Verify rendering, orientation, GPU resource disposal, ghost indicator, effects and GLB import before release. Do not call this production-ready.

## Antigravity execution order
1. Run existing tests plus privacy.test.mjs. Add six-client integration tests, reconnect, rematch, malformed input and rate limits. Fix room lifecycle and stale sessions. Replace polling with authenticated WebSocket transport, retain authoritative simulation. Add HTTPS and abuse controls.
2. Implement authenticated persistent profiles, idempotent server-side match rewards, matchmaking and ranked integrity. Never trust browser XP. Use transactional database and migrations.
3. Finish Arsenal: true consecutive lock streaks, elimination rewards, balanced legendary distribution, targeted UI, cooldown feedback and team resurrection tests. Keep Classic perk-free. Never sell power.
4. Install pinned Babylon dependencies, import existing GLBs, render six boards within mobile GPU budget. Preserve Canvas fallback, ghost guides, shields, reduced motion and readable grids. Add original IMP sprite animation; no replacement faces, crowns or symbols. Rigged model is not supplied.
5. Add arena lighting, perk projectiles, audio and victory sequences. Test assets against original IMP sheets. Audit licenses and provenance before importing third-party assets. Monthly Game Tech Radar review remains outstanding.
6. Deploy staging over HTTPS, run six physical device matches, test mobile controls, latency and reconnect. Capture performance and visual evidence. Release only after acceptance checks.

## This pass
Private board serialization removes seed and full queue from all API responses, hides next piece during Blackout and hides opponent inventories/offers. This is not complete anti-cheat: deterministic inference remains possible. Client serializes requests and filters target options. Static serving restricted to intended paths. Optional Babylon adapter is untested and does not yet load GLBs. No external hosting or account infrastructure provisioned.
