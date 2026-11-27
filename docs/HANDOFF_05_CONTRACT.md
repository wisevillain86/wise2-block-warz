# Antigravity execution contract — WISE² BLOCK WARZ
Use the existing live game repository as source of truth. This package is an overlay, not a replacement project.

1. Create a feature branch from the current working commit. Record baseline build/test results, screenshot and movement capture. Locate Babylon scene, sprite ownership, board renderer, input, network snapshot handling and lifecycle. Do not change game rules, scoring, protocol, 10×20 board or Arsenal balance.
2. Copy production candidates under the app static asset root and resolve URLs through its existing bundler. Preload and verify texture readiness; retain existing art on failures. Bind exactly one presentation controller per mascot; dispose on scene teardown. Never run two animation clocks. Use a monotonically increasing sequence within each network session, reset controller on reconnect, and keep gameplay state authoritative.
3. Default to the existing standing/idle assets. Gate experimental deformation atlases behind a debug flag; they are not true walking or skeletal animations. Match world displacement to foot contacts; avoid restarting clips on every snapshot. Do not mirror W². Build a real shared rig only after obtaining authoritative original renders. Six materials, one skeleton, matching action names and fixed ground pivot. Bake directional sprites if required. Reject identity drift.
4. Produce the missing standalone wordmark (1600×420 RGBA), lobby chamber (1920×1080), six exact arena designs in desktop and independently framed portrait layouts, twelve seated/airborne masters and true articulated animation clips. See README for briefs. Candidate environments are not the final named arenas. No crowns, halos, extra symbols or Tetris branding. Keep center 35% clear and dark.
5. Run acceptance matrix below; fix regressions before enabling the feature flag by default. Deliver branch, commit, build instructions, test logs and before/after video captures. Do not declare success from concept images or standalone unit tests.

## Acceptance matrix (all live checks pending)
| Check | Pass criterion |
|---|---|
| Baseline gameplay | Existing tests pass; unchanged scoring and rules |
| Render timing | Compare 30/60/120 FPS; no repeated resets or visible jumps during normal movement |
| Locomotion | No visible foot skating, limb distortion, frame-to-frame size changes or mirrored emblem |
| State transitions | Idle/walk/run/takeoff/airborne/land/sit/stand/perk/damage/victory/defeat behave as intended |
| Network | Stale/duplicate snapshots ignored, reconnect and corrections handled |
| Lifecycle | Repeated scene creation and disposal leaves no extra observers |
| Layout | Entire board visible on desktop and portrait mobile, mascots and FX outside grid |
| Performance | Record baseline and upgraded frame times/memory on target hardware; no material regression without approval |
| Visual identity | Original reference likeness approved; all six skins consistent |
| Accessibility | Perk tooltips and legibility at 24/32/48px, reduced-motion option |
