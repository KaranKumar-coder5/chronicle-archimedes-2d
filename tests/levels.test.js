'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Levels = require('../js/levels.js');
const Engine = require('../js/engine.js');
const { fresh, solveLevel1, solveLevel2 } = require('./helpers.js');

const WALKABLE = new Set(['.', ' ', 'S']);

test('the folio shelf is ordered, unique and named', () => {
  assert.ok(Levels.LEVELS.length >= 2);
  const ids = Levels.LEVELS.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);

  Levels.LEVELS.forEach((lvl, index) => {
    assert.equal(lvl.number, index + 1);
    assert.match(lvl.title, /^Folio /);
    assert.ok(lvl.subtitle.length > 0);
    assert.ok(lvl.description.length > 0);
    assert.ok(lvl.guidance.length > 0);
    assert.ok(lvl.actionsPerShift >= 1);
    assert.ok(lvl.inkGraceSeconds >= 0);
    assert.ok(lvl.inkTotalSeconds > 0);
    assert.ok(lvl.inkTaintPenaltyPct > 0 && lvl.inkTaintPenaltyPct <= 100);
    for (const phase of ['dormant', 'warning', 'active', 'fading']) {
      assert.ok(lvl.inkCycle[phase] > 0, lvl.id + ' ink phase ' + phase);
    }
    assert.equal(lvl.initialGravityIndex, 0, 'every folio opens with gravity SOUTH');
  });
});

test('every grid matches its declared size and legal glyphs', () => {
  for (const lvl of Levels.LEVELS) {
    assert.equal(lvl.grid.length, lvl.rows, lvl.id + ' row count');
    const cisternLetters = new Set(lvl.cisterns.map((c) => c.id.charAt(0)));
    lvl.grid.forEach((row, y) => {
      assert.equal(row.length, lvl.cols, lvl.id + ' row ' + y + ' width');
      for (const ch of row) {
        assert.ok(
          WALKABLE.has(ch) || ch === '#' || ch === 'P' || cisternLetters.has(ch),
          lvl.id + ' unexpected glyph ' + JSON.stringify(ch)
        );
      }
    });
  }
});

test('entities sit on their matching glyphs and inside the map', () => {
  for (const lvl of Levels.LEVELS) {
    const inBounds = (x, y) => x >= 0 && x < lvl.cols && y >= 0 && y < lvl.rows;

    for (const p of lvl.pumps) {
      assert.ok(inBounds(p.x, p.y), lvl.id + ' pump bounds');
      assert.equal(lvl.grid[p.y][p.x], 'P', lvl.id + ' pump ' + p.id + ' glyph');
      assert.ok(p.initialDir >= 0 && p.initialDir <= 3);
    }
    for (const s of lvl.springs) {
      assert.ok(inBounds(s.x, s.y), lvl.id + ' spring bounds');
      assert.equal(lvl.grid[s.y][s.x], 'S');
    }
    for (const c of lvl.cisterns) {
      assert.ok(inBounds(c.x, c.y), lvl.id + ' cistern bounds');
      assert.equal(lvl.grid[c.y][c.x], c.id.charAt(0), lvl.id + ' cistern ' + c.id + ' glyph');
      assert.ok(c.required >= 1);
    }
    for (const z of lvl.inkZones) {
      assert.ok(inBounds(z.x, z.y), lvl.id + ' ink bounds');
      assert.ok(WALKABLE.has(lvl.grid[z.y][z.x]), lvl.id + ' ink sits on a conduit');
    }

    const cells = new Set(lvl.cisterns.map((c) => c.x + ',' + c.y));
    assert.equal(cells.size, lvl.cisterns.length, lvl.id + ' cisterns share a cell');
  }
});

test('engines only expose passable cells to water, never pumps or walls', () => {
  const engine = fresh(1);
  assert.equal(engine.isPassableForWater(5, 3), true);
  assert.equal(engine.isPassableForWater(5, 5), true);
  assert.equal(engine.isPassableForWater(1, 1), true);
  assert.equal(engine.isPassableForWater(5, 2), false, 'pump footprint is solid');
  assert.equal(engine.isPassableForWater(0, 0), false);
  assert.equal(engine.isPassableForWater(5, 6), false);
});

test('Folio I is winnable with the eight-action tutorial route', () => {
  const engine = fresh(0);

  engine.rotateSelectedPump(-1);
  engine.rotateSelectedPump(-1);
  engine.activateSelectedPump();
  engine.activateSelectedPump();
  engine.activateSelectedPump(); // fifth action turns gravity WEST
  assert.equal(engine.state.cisterns[0].collected, 1);

  engine.activateSelectedPump();
  assert.equal(engine.state.cisterns[0].collected, 2);

  engine.activateSelectedPump();
  engine.activateSelectedPump();

  const s = engine.state;
  assert.equal(s.status, 'won');
  assert.equal(s.cisterns[0].collected, 3);
  assert.equal(s.actionCount, 8);
  assert.equal(s.inkTaintCount, 0);
  assert.equal(s.score, 1076);
});

test('Folio II is winnable with the 35-action dual-lane route', () => {
  const engine = fresh(1);
  solveLevel2(engine);

  const s = engine.state;
  assert.equal(s.status, 'won');
  assert.equal(s.actionCount, 35);
  assert.deepEqual(s.cisterns.map((c) => [c.id, c.collected, c.required]), [
    ['A', 2, 2],
    ['B', 2, 2]
  ]);
  assert.equal(s.inkTaintCount, 0);
  assert.equal(s.score, 1095);
  assert.equal(s.timeBonus, 500);
  assert.equal(s.actionBonus, 195);
});

test('Folio II demands both lanes: one full cistern is not enough', () => {
  const engine = fresh(1);
  engine.selectPumpById('P1');
  engine.rotateSelectedPump(-1);
  engine.activateSelectedPump(); // scoop
  engine.activateSelectedPump(); // lift to the distributor staging cell
  engine.selectPumpById('P2');
  engine.rotateSelectedPump(-1);
  engine.activateSelectedPump(); // distributor scoops
  engine.activateSelectedPump(); // discharges WEST

  assert.equal(engine.state.cisterns[0].collected, 1);
  assert.equal(engine.state.cisterns[1].collected, 0);
  assert.equal(engine.state.status, 'playing');
  assert.equal(engine.allCisternsFilled(), false);
});

test('the longest scripted route still beats the ink clock', () => {
  const engine = fresh(1);
  const started = Date.now();
  solveLevel2(engine);
  assert.ok(Date.now() - started < 5000, 'route runs in well under a second');
  assert.equal(engine.state.inkProgress, 0);
  assert.equal(engine.state.status, 'won');
});
