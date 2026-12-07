# Chronicle Archimedes

**Codex G0954 · Nature · Archimedes** — a browser puzzle about lifting spring water through Archimedes screw-pumps while gravity keeps turning and marginalia ink bleeds across the page.

Built with plain HTML5, CSS and vanilla JavaScript. No frameworks, no build step, no binary assets: the manuscript is drawn on a canvas and every sound is synthesized with the Web Audio API.

---

## 1. Overview

You are restoring an illuminated treatise on water-lifting machines. Each **folio** is a grid of stone channels, a spring, screw-pumps and cisterns. Water must be scooped into a pump's helix and discharged toward a cistern — but every fifth valid action the page itself rotates gravity 90° clockwise, and glowing ink blots periodically surge, staining any water sitting inside them.

The game is deterministic, keyboard-first, and runs from a static file server or directly from disk.

## 2. Gameplay Loop

1. **Read the folio** — the guidance banner names the trick the level teaches; the HUD lists cistern targets and the next gravity heading.
2. **Align the pump** — the gold spout is the outlet, the dark funnel is the intake tail.
3. **Scoop & discharge** — the first crank pulls water from the intake cell into the barrel; the second pushes it out of the spout.
4. **Ride the shift** — gravity turns every 5 valid actions (South → West → North → East). Water slides along channels in the gravity direction until it hits a wall, another parcel, or a cistern.
5. **Beat the ink** — dormant → warning → active → fading. Water inside a blot during an active surge is stained once per surge, costing score and pushing the 100% overwhelm meter higher.
6. **Win** by filling every cistern; **lose** when the ink meter reaches 100%.

## 3. Controls

| Action | Keys |
| --- | --- |
| Rotate pump counter-clockwise / clockwise | `A` / `D`, `←` / `→` |
| Activate pump (scoop, then discharge) | `Space` / `E` |
| Select next / previous pump | `Tab` / `Shift+Tab`, `S` / `W` |
| Select a pump directly | Click / tap the pump on the parchment |
| Pause / resume | `P` / `Escape` |
| Restart folio | `R` |
| Mute / unmute | `M` |
| Modal confirm | `Enter` (or the highlighted button) |

On touch devices the sidebar exposes the same actions as buttons (**Rotate CCW/CW**, **Activate**, **Prev/Next Pump**). Rotating and cranking each cost one action; selecting a pump and failed attempts are free. `Escape` intentionally does not dismiss win/lose dialogs — result screens stay until you replay, advance, or restart.

## 4. Core Mechanics

- **Rotation** — pumps snap to four 90° headings; a rotation always counts as a valid action.
- **Scoop** — requires a water parcel on the intake cell (`pump − direction`). The parcel enters the barrel and a replacement wells up at the spring if more water is still needed.
- **Discharge** — places the barrel parcel on the outlet cell (`pump + direction`). A wall rejects the crank ("spout blocked"); an occupied channel rejects it too ("outlet occupied"). Both failures are free.
- **Gravity shift** — every 5 valid actions gravity advances one step clockwise. Water settles furthest-along first so parcels pack without overlapping, and is absorbed by any cistern cell it reaches (including one already full).
- **Marginalia ink** — a 4-phase cycle (per-folio durations). After a grace period the overwhelm meter rises continuously (faster during active surges). Each active surge stains a given parcel at most once, whether it is standing still or sliding through the blot.
- **Springs** — replenish automatically whenever in-play water (loose parcels + barrel loads) falls below the remaining cistern demand.

## 5. Levels

| Folio | Board | Targets | Puzzle | Ink budget |
| --- | --- | --- | --- | --- |
| **I — The First Helix** | 8 × 5 | Cistern I: 3 parcels | Tutorial: rotate the funnel onto the spring, crank, and time a crank so the first gravity shift sweeps water west into the cistern. Reference solution: **8 actions**. | 15 s grace, 120 s total, 15% per stain |
| **II — The Bifurcated Aqueduct** | 11 × 7 | West A: 2, East B: 2 | Two stacked pumps: a lower lift feeds a distributor, whose spout must face West or East at the right moment while shifts alternate. Reference solution: **35 actions**. | 6 s grace, 95 s total, 16% per stain |

Reference solutions are encoded in `tests/helpers.js` and verified by the test suite and by a live-browser run (see `TEST_REPORT.md`).

## 6. Scoring

- **+100** for every parcel absorbed by a cistern (delivery).
- **Time bonus** on victory: `max(0, 500 − 2 × floor(elapsedSeconds))`.
- **Action bonus** on victory: `max(0, 300 − 3 × actionCount)`.
- **−50** per ink stain (score never drops below 0).

Bonuses are added exactly once, when the final cistern fills. A perfect tutorial run at 0 s finishes on **1076**; the dual-lane route at 0 s finishes on **1095**.

## 7. Presentation

- **Parchment identity** — a fixed 880 × 560 logical stage scaled to the viewport with an offscreen prerendered background: gradient washes, speckles, vignette, ruled borders and codex caption.
- **Manuscript HUD** — rubric-red headings, wax-seal emblem, gravity astrolabe with a rotating needle, action pips that fill toward the next shift, cistern target pills, and an ink meter whose badge tracks the current phase.
- **Feedback** — parcel easing and trails, particle bursts on scoop/discharge/collect/taint, cistern pulses, gravity flash + stage shake, transient toasts, and an ink vignette that deepens as overwhelm rises.
- **Audio** — procedural Web Audio tones for rotate, select, scoop, discharge, collect, shift, ink, taint, invalid, win, lose, pause and resume. Mute state persists in `localStorage` (`chronicle-archimedes-muted`).
- **Motion & accessibility** — labels on the canvas, live guidance banner, ARIA progressbar for ink, `prefers-reduced-motion` support that disables pulses and transitions.

## 8. Project Structure

```
index.html            Markup, HUD, sidebar controls, modal, script order
css/
  theme.css           Palette, typography, parchment panels, modal
  hud.css             HUD cards, pips, astrolabe, ink meter, buttons
  responsive.css      Breakpoints (1180 / 880 / 600 / 400), touch, reduced motion
js/
  levels.js           DIR vectors, gravity order, both folio definitions
  engine.js           State machine, pump actions, gravity settling, ink, scoring
  renderer.js         Canvas stage, layout maths, drawing, hit-testing
  audio.js            Lazy AudioContext + synthesized cues
  input.js            Keyboard/pointer bindings and modal key rules
  ui.js               HUD/modal/toast bindings
  main.js             Boot, controller, rAF loop, visibility auto-pause
tests/
  helpers.js          Reference solutions shared by suites
  engine.test.js      Mechanics, physics, ink, scoring, pause, restart
  levels.test.js      Folio schemas and scripted solvability
  structure.test.js   HTML asset/id/script-order integrity
package.json          Test and serve scripts (no runtime dependencies)
```

## 9. Running Locally

No install step is required — the game uses classic `<script defer>` files, not ES modules.

```bash
# Option A: Node helper script
npm run serve          # python -m http.server 8099

# Option B: any static server
python -m http.server 8099
# then open http://localhost:8099/
```

Opening `index.html` directly via `file://` also works in current browsers. Audio starts on the first interaction (browser autoplay policy); progress and mute are local only — there is no backend or account system.

## 10. Testing

```bash
npm test
```

Runs 34 deterministic `node:test` cases (Node 18+; developed on Node 22):

- **engine** — rotation/wrap, scoop and discharge guards (`dry`, `blocked_wall`, `blocked_water`), free invalid actions, gravity cadence, settling and absorption, taint once per surge and the 100% loss, time/action bonuses, pause freezing the clock, `dt` clamping, restart, selection cycling, animation settling.
- **levels** — schema/glyph validation for both folios, passability, the 8-action and 35-action reference solutions, the dual-cistern requirement, and ink budget sanity.
- **structure** — every referenced CSS/JS file exists, scripts load in dependency order and are deferred, every DOM id the UI binds exists exactly once, favicon wiring and browser/CommonJS exports.

The suite imports the same `js/engine.js` and `js/levels.js` the browser loads, so tests exercise production logic rather than a copy.

## 11. Architecture

- Each module is an IIFE that publishes a browser global (`ChronicleLevels`, `ChronicleEngine`, `ChronicleAudio`, `ChronicleRenderer`, `ChronicleInput`, `ChronicleUI`) and, when `module.exports` exists, the same API for Node. `js/main.js` boots the game and exposes `window.ChronicleGame` (engine, controller, renderer, UI) for debugging and browser smoke tests.
- **Engine** owns all rules and state. Actions call `registerValidAction()` → gravity shift if due → `settleWaterUnderGravity()` → `postStepResolve()` (absorption, taint, win/lose) → `replenishSprings()`. It is headless and time-injectable (`update(dt)`).
- **Renderer** draws from engine state every frame; it never mutates rules. Layout is computed from the folio's declared columns/rows, so new levels need no drawing changes.
- **Controller** in `main.js` is the only place audio cues and modal transitions are wired to engine events.
- **Loop** — `requestAnimationFrame` with a delta capped at 50 ms in `main.js`; the engine additionally clamps simulation steps to 100 ms. Pausing and `visibilitychange` stop the clock and hazards. No wall-clock reads influence physics, so outcomes are reproducible.

## 12. Responsiveness & Compatibility

- Breakpoints at **1180, 880, 600 and 400 px**: the stage sidebar folds under the canvas, the HUD reflows to two columns and then one, and touch targets grow (`pointer: coarse`).
- Verified with no horizontal overflow at **390 px** phone width and **820 px** tablet width; the canvas scales proportionally (e.g. 364 × 232 CSS px on a 390 px viewport) while keeping its 880 × 560 internal resolution.
- Targets evergreen Chrome, Edge, Firefox and Safari. Requires canvas 2D, `requestAnimationFrame`, Web Audio (silently skipped if unavailable) and `localStorage` (mute preference).
- Keyboard play is complete; touch play uses the sidebar buttons and tapping pumps on the canvas.

## 13. Development Notes & Verification

This repository continues an existing, partially implemented project rather than a green-field build. No external design document was present in the workspace; the genre, pump/gravity/ink rules, level intent and visual identity were recovered from the existing source and git history, then completed and verified.

- Deterministic tests: `npm test` — 34/34 passing.
- Live-browser verification: both folios solved in headless Chrome with a clean console, pause/restart/lose flows exercised, phone and tablet layouts checked. Environment details, action logs and known limitations are recorded in [`TEST_REPORT.md`](TEST_REPORT.md).
- Git history is linear and additive: one commit per meaningful change, no force-push and no history rewrites. Publishing to a remote is deferred until the project owner approves.

---

*The codex awaits your hand. Align the helix, mind the turn of the page, and keep the ink at bay.*
