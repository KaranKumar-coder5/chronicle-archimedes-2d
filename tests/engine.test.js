'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Levels = require('../js/levels.js');
const Engine = require('../js/engine.js');
const { fresh, solveLevel1 } = require('./helpers.js');

const { DIR } = Levels;

function dirOf(engine, id) {
  return engine.state.pumps.find((p) => p.id === id).dir;
}

test('direction constants and gravity order stay consistent', () => {
  assert.deepEqual(
    Levels.DIR_VECTORS.map((v) => v.name),
    ['UP', 'RIGHT', 'DOWN', 'LEFT']
  );
  assert.deepEqual(Levels.GRAVITY_ORDER, [DIR.DOWN, DIR.LEFT, DIR.UP, DIR.RIGHT]);
  for (let i = 0; i < 3; i += 1) {
    assert.equal((Levels.GRAVITY_ORDER[i] + 1) % 4, Levels.GRAVITY_ORDER[i + 1]);
  }
});

test('a fresh folio starts playing with the spring primed and gravity DOWN', () => {
  const engine = fresh(0);
  const s = engine.state;

  assert.equal(s.status, 'playing');
  assert.equal(s.score, 0);
  assert.equal(s.actionCount, 0);
  assert.equal(engine.getGravityDirection(), DIR.DOWN);
  assert.equal(engine.getGravityVector().cardinal, 'South');
  assert.equal(s.selectedPumpId, 'P1');
  assert.equal(s.parcels.length, 1);
  assert.deepEqual([s.parcels[0].x, s.parcels[0].y], [5, 3]);
  assert.equal(s.cisterns[0].collected, 0);
  assert.equal(s.inkProgress, 0);
});

test('rotation steps 90 degrees either way and wraps', () => {
  const engine = fresh(0);
  assert.equal(dirOf(engine, 'P1'), DIR.DOWN);

  engine.rotateSelectedPump(-1);
  assert.equal(dirOf(engine, 'P1'), DIR.RIGHT);
  engine.rotateSelectedPump(-1);
  assert.equal(dirOf(engine, 'P1'), DIR.UP);
  engine.rotateSelectedPump(1);
  assert.equal(dirOf(engine, 'P1'), DIR.RIGHT);

  for (let i = 0; i < 4; i += 1) engine.rotateSelectedPump(1);
  assert.equal(dirOf(engine, 'P1'), DIR.RIGHT, 'four clockwise steps return to start');
});

test('gravity rotates clockwise every fifth valid action only', () => {
  const shifts = [];
  const engine = Engine.createEngine({
    onGravityShift: (payload) => shifts.push(payload)
  });
  engine.loadLevel(0);

  for (let i = 1; i <= 9; i += 1) {
    engine.rotateSelectedPump(1);
    assert.equal(engine.getGravityDirection(), i >= 5 ? DIR.LEFT : DIR.DOWN, 'action ' + i);
  }
  assert.equal(shifts.length, 1);
  assert.equal(shifts[0].direction, DIR.LEFT);
  assert.equal(shifts[0].actionCount, 5);
  assert.equal(engine.getActionsUntilShift(), 1);

  engine.rotateSelectedPump(1);
  assert.equal(engine.getGravityDirection(), DIR.UP);
  assert.equal(shifts.length, 2);
});

test('invalid cranks are free and do not advance the shift clock', () => {
  const engine = fresh(0);
  const result = engine.activateSelectedPump();

  assert.equal(result.ok, false);
  assert.equal(result.reason, 'dry');
  assert.equal(engine.state.actionCount, 0);
  assert.equal(engine.state.pumps[0].barrelParcel, null);
});

test('scoop takes spring water into the barrel and respawns the spring', () => {
  const engine = fresh(0);
  engine.rotateSelectedPump(-1);
  engine.rotateSelectedPump(-1);

  const scoop = engine.activateSelectedPump();
  assert.equal(scoop.ok, true);
  assert.equal(scoop.mode, 'scoop');
  assert.equal(engine.state.actionCount, 3);
  assert.ok(engine.state.pumps[0].barrelParcel, 'water is held in the screw barrel');
  assert.equal(engine.state.parcels.length, 1, 'a replacement parcel refills the spring');
  assert.deepEqual([engine.state.parcels[0].x, engine.state.parcels[0].y], [5, 3]);
});

test('discharging into a wall is rejected without consuming the action', () => {
  const engine = fresh(0);
  engine.rotateSelectedPump(-1);
  engine.rotateSelectedPump(-1); // UP
  engine.activateSelectedPump(); // scoop
  engine.rotateSelectedPump(1); // RIGHT; outlet (6,2) is wall
  assert.equal(engine.state.actionCount, 4);

  const result = engine.activateSelectedPump();
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'blocked_wall');
  assert.equal(engine.state.actionCount, 4);
  assert.ok(engine.state.pumps[0].barrelParcel, 'water stays in the barrel');
});

test('an occupied outlet channel is rejected without consuming the action', () => {
  const engine = fresh(0);
  engine.rotateSelectedPump(-1);
  engine.rotateSelectedPump(-1); // UP
  engine.activateSelectedPump(); // scoop, actionCount 3

  engine.state.parcels.push({
    id: 999,
    x: 5,
    y: 1,
    visualX: 5,
    visualY: 1,
    trail: [],
    taintWindow: -1,
    bobPhase: 0
  });

  const blocked = engine.activateSelectedPump();
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'blocked_water');
  assert.equal(engine.state.actionCount, 3);
  assert.ok(engine.state.pumps[0].barrelParcel);

  engine.state.parcels = engine.state.parcels.filter((p) => p.id !== 999);
  const clear = engine.activateSelectedPump();
  assert.equal(clear.ok, true);
  assert.equal(clear.mode, 'discharge');
  assert.equal(engine.state.actionCount, 4);
  assert.ok(engine.getParcelAt(5, 1), 'discharged parcel lands in the outlet channel');
});

test('allCisternsFilled and win detection fire exactly once', () => {
  let wins = 0;
  const engine = Engine.createEngine({ onWin: () => { wins += 1; } });
  engine.loadLevel(0);

  assert.equal(engine.allCisternsFilled(), false);
  solveLevel1(engine);

  const s = engine.state;
  assert.equal(s.status, 'won');
  assert.equal(wins, 1);
  assert.equal(engine.allCisternsFilled(), true);
  assert.equal(s.cisterns[0].collected, 3);
  assert.equal(s.parcelsDelivered, 3);
  assert.equal(s.actionCount, 8);
  assert.equal(s.timeBonus, 500);
  assert.equal(s.actionBonus, 276);
  assert.equal(s.score, 1076);
});

test('a won folio rejects further rotation and cranking', () => {
  const engine = fresh(0);
  solveLevel1(engine);
  const frozen = engine.state.actionCount;

  assert.equal(engine.rotateSelectedPump(1).ok, false);
  assert.equal(engine.activateSelectedPump().ok, false);
  assert.equal(engine.state.actionCount, frozen);
});

test('pause freezes the clock and player input', () => {
  const engine = fresh(0);
  engine.update(1);
  const before = engine.state.elapsedSeconds;
  assert.ok(before > 0);

  assert.equal(engine.togglePause(), 'paused');
  engine.update(5);
  assert.equal(engine.state.elapsedSeconds, before);
  assert.deepEqual(engine.rotateSelectedPump(1), { ok: false, reason: 'not_playing' });

  assert.equal(engine.togglePause(), 'playing');
  engine.update(0.5);
  assert.ok(engine.state.elapsedSeconds > before);
});

test('update clamps large deltas so tabbing away cannot skip the ink cycle', () => {
  const engine = fresh(0);
  engine.update(30);
  assert.equal(engine.state.elapsedSeconds, 0.1);
});

test('restart returns a folio to its pristine state', () => {
  const engine = fresh(0);
  solveLevel1(engine);
  assert.equal(engine.state.status, 'won');

  engine.restart();
  const s = engine.state;
  assert.equal(s.status, 'playing');
  assert.equal(s.score, 0);
  assert.equal(s.actionCount, 0);
  assert.equal(s.elapsedSeconds, 0);
  assert.equal(s.cisterns[0].collected, 0);
  assert.equal(s.pumps[0].dir, DIR.DOWN);
  assert.equal(s.parcels.length, 1);
});

test('ink taints stationary water once per active surge and deducts score', () => {
  const engine = fresh(0);
  const parcel = engine.state.parcels[0];
  parcel.x = 3;
  parcel.y = 1; // inside the ink seal

  let guard = 0;
  while (engine.state.inkTaintCount === 0 && guard < 400) {
    engine.update(0.1);
    guard += 1;
  }
  assert.equal(engine.state.inkTaintCount, 1);
  assert.equal(engine.state.inkProgress, 15);
  assert.equal(engine.state.score, 0, 'score cannot go negative from taint');
  assert.equal(engine.state.inkPhase, 'active');

  for (let i = 0; i < 20; i += 1) engine.update(0.1);
  assert.equal(engine.state.inkTaintCount, 1, 'same surge cannot stain twice');
});

test('ink reaching 100 percent loses the folio with the ink reason', () => {
  let loses = 0;
  const engine = Engine.createEngine({ onLose: () => { loses += 1; } });
  engine.loadLevel(0);

  let guard = 0;
  while (engine.state.status === 'playing' && guard < 4000) {
    engine.update(0.1);
    guard += 1;
  }

  assert.equal(engine.state.status, 'lost');
  assert.equal(engine.state.loseReason, 'ink');
  assert.equal(engine.state.inkProgress, 100);
  assert.equal(loses, 1);
  engine.update(1);
  assert.ok(Math.abs(engine.state.elapsedSeconds - guard * 0.1) < 1e-9, 'clock stops after losing');
});

test('pump selection cycles and rejects unknown ids', () => {
  const engine = fresh(1);
  assert.equal(engine.state.selectedPumpId, 'P1');

  assert.equal(engine.cyclePumpSelection(1), true);
  assert.equal(engine.state.selectedPumpId, 'P2');
  assert.equal(engine.cyclePumpSelection(1), true);
  assert.equal(engine.state.selectedPumpId, 'P1');
  assert.equal(engine.cyclePumpSelection(-1), true);
  assert.equal(engine.state.selectedPumpId, 'P2');

  assert.equal(engine.selectPumpById('P9'), false);
  assert.equal(engine.state.selectedPumpId, 'P2');

  engine.loadLevel(0);
  assert.equal(engine.cyclePumpSelection(1), false, 'single-pump folio cannot cycle');
});

test('stepAnimations settles parcel visuals and expires particles', () => {
  const engine = fresh(0);
  engine.rotateSelectedPump(-1);
  engine.rotateSelectedPump(-1);
  engine.activateSelectedPump();
  engine.activateSelectedPump();

  const parcel = engine.getParcelAt(5, 1); // the discharged parcel
  assert.ok(parcel);
  assert.notDeepEqual([parcel.visualX, parcel.visualY], [parcel.x, parcel.y]);
  engine.stepAnimations(1);
  assert.equal(parcel.visualX, parcel.x);
  assert.equal(parcel.visualY, parcel.y);
  assert.equal(parcel.trail.length, 0);

  for (let i = 0; i < 20; i += 1) engine.stepAnimations(0.1);
  assert.equal(engine.state.particles.length, 0);
});

test('cell lookups resolve for both folios', () => {
  const one = fresh(0);
  assert.equal(one.getCellType(5, 3), 'spring');
  assert.equal(one.getCellType(1, 1), 'cistern');
  assert.equal(one.getCellType(0, 0), 'wall');
  assert.equal(one.getCellType(5, 2), 'pump');
  assert.equal(one.getCellType(-1, 0), 'wall');

  const two = fresh(1);
  assert.equal(two.getCellType(5, 5), 'spring');
  assert.equal(two.getCellType(1, 1), 'cistern');
  assert.equal(two.getCellType(9, 1), 'cistern');
});
