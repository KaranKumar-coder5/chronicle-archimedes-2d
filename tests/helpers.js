'use strict';

const assert = require('node:assert/strict');
const Engine = require('../js/engine.js');

function fresh(levelIndex) {
  const engine = Engine.createEngine();
  engine.loadLevel(levelIndex || 0);
  return engine;
}

// Rotate the opening funnel onto the spring, then crank three times.
// Gravity turns West on the fifth action, sweeping discharged water home.
function solveLevel1(engine) {
  engine.rotateSelectedPump(-1);
  engine.rotateSelectedPump(-1);
  for (let i = 0; i < 6; i += 1) {
    engine.activateSelectedPump();
  }
}

// 35-action route: both lifts feed the distributor, which alternates
// West/East spout timing so two parcels land in each cistern.
function solveLevel2(engine) {
  const act = (id, fn) => {
    if (id) assert.equal(engine.selectPumpById(id), true);
    return fn();
  };
  const rot = (id, delta) => act(id, () => engine.rotateSelectedPump(delta));
  const pump = (id) => act(id, () => engine.activateSelectedPump());

  rot('P1', -1);
  pump('P1');
  pump('P1');
  rot('P2', -1);
  pump('P2');
  pump('P2');
  pump('P1');
  pump('P1');
  pump('P2');
  pump('P2');
  rot('P2', 1);
  rot('P2', 1);
  rot('P2', 1);
  rot('P2', 1);
  rot('P2', 1);
  rot('P2', -1);
  rot('P2', 1);
  rot('P2', -1);
  pump('P1');
  pump('P1');
  pump('P2');
  pump('P2');
  rot('P2', 1);
  rot('P2', -1);
  rot('P2', 1);
  rot('P2', -1);
  rot('P2', 1);
  rot('P2', -1);
  pump('P1');
  pump('P1');
  pump('P2');
  pump('P2');
  rot('P2', 1);
  rot('P2', -1);
  rot('P2', 1);
}

module.exports = { fresh, solveLevel1, solveLevel2 };
