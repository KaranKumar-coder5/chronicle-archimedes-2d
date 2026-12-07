# Test Report — Chronicle Archimedes

Date of verification: **2026-12-08**
Scope: all gameplay mechanics, both folios, HUD/modal flows, scoring, pause/restart, win/lose, responsive layout and console health.

---

## 1. Environment

| Item | Value |
| --- | --- |
| OS | Windows 10.0.26200 (x64) |
| Node.js | v22.23.1 (`node --test`, built-in `assert`) |
| Browser | Google Chrome 158.0.8127.108, `--headless=new` |
| Browser driver | Chrome DevTools Protocol over WebSocket (custom QA script, not committed) |
| Server | `python -m http.server 8099` |
| Desktop viewport | 1440 × 1100 (QA), 880 × 560 logical canvas |
| Phone viewport | 390 × 844, DPR 2, mobile emulation |
| Tablet viewport | 820 × 1000 |
| Repository state | `main`, working tree clean at time of run (QA captures gitignored) |

The QA session disabled the HTTP cache (`Network.setCacheDisabled`) and used a fresh Chrome profile per run, so all earlier "stale CSS" ambiguity is eliminated.

## 2. Automated Test Results

Command: `npm test`

```
# tests 34
# suites 0
# pass 34
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms ~150-180
```

Suites (all green):

**`tests/engine.test.js` — mechanics and physics**
- Direction constants and clockwise gravity order.
- Fresh-folio invariants (status, score, selected pump, primed spring, gravity South).
- 90° rotation both directions with wrap-around.
- Gravity shifts on exactly every fifth valid action, with callback payload and countdown reset.
- Invalid cranks (`dry`) are free and do not advance the shift clock.
- Scoop moves water into the barrel and replenishes the spring.
- Discharge into a wall → `blocked_wall`, no action consumed, barrel retains water.
- Discharge onto an occupied channel → `blocked_water`, no action consumed; succeeds once cleared.
- `allCisternsFilled` + win fires once with bonuses 500/276 and score 1076.
- Won folio rejects further rotation/cranking.
- Pause freezes the clock and rejects actions; resume continues.
- `update(30)` clamps to 0.1 s.
- Restart restores a pristine folio.
- Ink stains stationary water once per active surge, +15% and −50 score (floored at 0), no double-stain in the same surge.
- Ink reaching 100% sets `lost` / reason `ink`, fires `onLose` once, and stops the clock.
- Pump selection cycling and rejection of unknown ids.
- Animation settling (visuals converge, trails and particles expire).
- Cell-type lookups for both folios, including out-of-bounds walls.

**`tests/levels.test.js` — data and solvability**
- Folio ordering, unique ids, required metadata, positive ink phases, gravity starts South.
- Grid dimensions match `cols × rows`; only legal glyphs appear.
- Pumps/springs/cisterns/ink zones sit on their matching glyphs and inside bounds; cisterns do not share a cell.
- Passability excludes walls and pump footprints.
- **Folio I solved in 8 actions**, with deliveries landing on actions 5, 6 and 8; final score 1076.
- **Folio II solved in 35 actions**, both cisterns 2/2, score 1095 (bonuses 500/195), zero stains.
- One full cistern alone does not win Folio II.
- Scripted route completes in well under a second of CPU time with 0% ink.

**`tests/structure.test.js` — page integrity**
- Doctype, charset, viewport, canvas, modal and core HUD elements present.
- All local CSS/JS references exist on disk; script order is `levels → audio → engine → renderer → input → ui → main`, all deferred.
- Every DOM id bound by `ui.js`/`main.js` exists exactly once; no duplicate ids.
- Full HUD write-surface present (score, timer, actions, countdown, gravity, warning, cisterns, ink fill/pct/progressbar/badge, pump badge, barrel status, activate label, toast).
- Favicon SVG/ICO wired and present; codex identity text present.
- All six modules publish their browser global; `main.js` exposes `ChronicleGame`.

Syntax check: `node --check` passes for every file in `js/`.

## 3. Gameplay Verification (live browser)

Actions were dispatched as real `Input.dispatchKeyEvent` / pointer events against the running page, then state and DOM were read back.

| Check | Result |
| --- | --- |
| Canvas painted | 880 × 560 backing store, 924 × 588 CSS at 1440 viewport, all 493 sampled pixels opaque |
| HUD live at load | Score 0, timer 00:02 → 00:03 after 1.3 s, gravity DOWN (South), C1 0/3 |
| Gravity warning pill at start | computed `display: none` (was incorrectly visible before the fix) |
| Folio I solve | `A`,`A`,`Space`×6 → win dialog **"The Cisterns Overflow"** |
| Folio I result | Score **1068** (4 s elapsed), Actions **8**, Time Bonus +492, Action Bonus +276, Ink Stains 0, C1 **3/3** |
| Escape on result dialog | dialog stays open (`modalHidden: false`) — no inert board |
| Pause | dialog "All Motion Held", timer frozen 00:00 → 00:00 across 1.2 s, action count unchanged, key input ignored |
| Resume | resumes from pause and HUD continues |
| Canvas pump selection | clicking Pump II sets badge **"Pump II · East"**, `selectedPumpId = "P2"` |
| Folio II load | title/guidance/cisterns update, gravity pips reset |
| Folio II solve (live) | 35 actions → win dialog, Score **1095**, Time 00:00, Actions 35, bonuses 500/195, **A 2/2 B 2/2** |
| Restart from win | dialog hidden, status `playing`, score 0, actions 0, **A 0/2 B 0/2** |
| Lose flow | ink forced to 100% via public state → **"Ink Overwhelms the Page"** dialog with time/actions/score/stains |
| Console messages | **0** |
| Uncaught exceptions | **0** |

## 4. Level Completion

| Folio | Reference route | Result | Score | Stains |
| --- | --- | --- | --- | --- |
| I — The First Helix | rotate CCW ×2, crank ×6 (8 actions) | Won, C1 3/3 | 1076 engine / 1068 browser (4 s) | 0 |
| II — The Bifurcated Aqueduct | 35 actions, alternating distributor headings | Won, A 2/2, B 2/2 | 1095 | 0 |

Both completions were reproduced twice: once in Node through the test suite and once in the live page through `window.ChronicleGame`. The 35-action route includes deliberate “idle” rotations that keep the distributor's spout aligned across gravity shifts; failed cranks were not used.

## 5. Browser QA

- **Visual review** (screenshots inspected): parchment identity consistent across desktop, win, pause, lose, Level II, mobile and tablet captures; masonry seams visible; HUD rubric styling consistent; modal statistics aligned.
- **Load health**: stylesheets, scripts and both favicons return 200; no 404s after the favicon fix.
- **Focus/keyboard**: all play actions are keyboard reachable; modal `Enter` confirms; `R` restarts; `Escape` only resumes pauses.
- **Audio**: procedural cues are wired to rotate/select/scoop/discharge/collect/shift/ink/taint/invalid/win/lose/pause/resume; mute persists in `localStorage`. Headless Chrome does not audibly verify output — see limitations.
- **Assets**: no external images, fonts or network calls; the page is fully self-contained apart from its own CSS/JS.

## 6. Responsive Testing

| Viewport | Horizontal overflow | Canvas CSS size | Layout notes |
| --- | --- | --- | --- |
| 1440 × 1100 | none | 924 × 588 | Canvas + right sidebar, 6-card HUD row |
| 820 × 1000 | none (`scrollWidth 820`) | scales | Sidebar folds beneath the stage; HUD reflows |
| 390 × 844 (DPR 2) | none (`scrollWidth 390`) | 364 × 232 | Single-column HUD, stacked folio tabs, full-width controls; sidebar buttons remain tappable |

`prefers-reduced-motion` disables pulses/transitions; `pointer: coarse` enlarges touch targets. The canvas keeps its 880 × 560 internal resolution and letterboxes proportionally.

## 7. Known Limitations

- **Two folios only.** The engine and renderer are data-driven (`js/levels.js`), but no additional levels ship.
- **Touch interaction is button-based.** Pump tapping works; there is no drag gesture or on-canvas d-pad.
- **No persistence.** Level progress and scores are session-only; only mute is stored.
- **No backend, leaderboard or accounts.** Everything runs locally.
- **Audio is synthesized**, not recorded; headless QA can confirm event wiring but not perceived sound. Browsers require a user gesture before audio starts.
- **Browser coverage is Chrome-only for automated QA.** The code avoids engine-specific APIs, but Firefox/Safari were not exercised in this pass.
- **Automated QA depends on the debug handle** `window.ChronicleGame` (intentional, documented). Screenshots and `qa-report.json` are local artifacts and are gitignored.
- **No CI pipeline** is configured; `npm test` is expected to be run locally.
- On the smallest phones the 880 × 560 stage scales to roughly 364 px wide, so pump barrels are small; the sidebar buttons compensate but precision tapping on the canvas is limited.
- Ink timing was tuned and verified by script/logic, not by exhaustive human playtesting of subjective difficulty.

## 8. Reproducing This Report

```bash
npm test                       # 34 deterministic tests
npm run serve                  # http://localhost:8099
```

Then solve Folio I with `A A Space Space Space Space Space Space` (two CCW rotations, six cranks) and Folio II using the reference route in `tests/helpers.js` (`solveLevel2`). The browser QA script used for this report lives outside the repository (`%TEMP%\chronicle-qa.mjs`) and is not required to play or test the game.
