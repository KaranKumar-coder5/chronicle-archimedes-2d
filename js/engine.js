(function (root) {
  'use strict';

  var Levels =
    typeof module !== 'undefined' && module.exports
      ? require('./levels.js')
      : root.ChronicleLevels;

  var DIR = Levels.DIR;
  var DIR_VECTORS = Levels.DIR_VECTORS;
  var GRAVITY_ORDER = Levels.GRAVITY_ORDER;
  var INK_PHASES = ['dormant', 'warning', 'active', 'fading'];
  // Canvas-space angles: the artwork is drawn with its spout pointing East.
  var DIR_ANGLE = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];

  /**
   * Creates a fresh, deterministic game engine instance.
   * All physics, gravity shifts, pump actions, and ink hazards live here
   * so headless tests and the HTML5 canvas loop share the exact same logic.
   */
  function createEngine(callbacks) {
    var cb = callbacks || {};
    var nextParcelId = 1;

    var state = {
      levelIndex: 0,
      level: null,
      status: 'playing', // 'playing' | 'paused' | 'won' | 'lost'
      loseReason: '',
      score: 0,
      elapsedSeconds: 0,
      actionCount: 0,
      gravityIndex: 0,
      gravityTurns: 0,
      gravityFlashTimer: 0,
      selectedPumpId: null,
      pumps: [],
      parcels: [],
      cisterns: [],
      inkZones: [],
      inkProgress: 0, // 0..100
      inkPhase: 'dormant', // 'dormant' | 'warning' | 'active' | 'fading'
      inkPhaseProgress: 0,
      particles: [],
      toastMessage: '',
      toastTimer: 0,
      winBonus: 0,
      timeBonus: 0,
      actionBonus: 0,
      parcelsDelivered: 0,
      inkTaintCount: 0,
      inkActiveWindow: 0
    };

    function notifyEvent(name, payload) {
      if (typeof cb[name] === 'function') {
        cb[name](payload, state);
      }
    }

    function setToast(msg, duration) {
      state.toastMessage = msg;
      state.toastTimer = duration || 2.0;
    }

    function cloneCisterns(defs) {
      return defs.map(function (c) {
        return {
          id: c.id,
          label: c.label,
          x: c.x,
          y: c.y,
          required: c.required,
          collected: 0,
          pulseTimer: 0
        };
      });
    }

    function clonePumps(defs) {
      return defs.map(function (p) {
        return {
          id: p.id,
          label: p.label,
          roman: p.roman,
          x: p.x,
          y: p.y,
          dir: p.initialDir,
          visualAngle: DIR_ANGLE[p.initialDir],
          spinTimer: 0,
          spinPhase: 0,
          barrelParcel: null
        };
      });
    }

    function cloneInkZones(defs) {
      return defs.map(function (z) {
        return {
          x: z.x,
          y: z.y,
          label: z.label,
          intensity: 0,
          flashTimer: 0
        };
      });
    }

    function getCellType(x, y) {
      var lvl = state.level;
      if (!lvl || y < 0 || y >= lvl.rows || x < 0 || x >= lvl.cols) {
        return 'wall';
      }
      var ch = lvl.grid[y].charAt(x);
      if (ch === '#') return 'wall';
      if (ch === 'P') return 'pump';
      if (ch === 'S') return 'spring';
      if (ch === '.' || ch === ' ') return 'channel';
      return 'cistern';
    }

    function getCisternAt(x, y) {
      for (var i = 0; i < state.cisterns.length; i++) {
        if (state.cisterns[i].x === x && state.cisterns[i].y === y) {
          return state.cisterns[i];
        }
      }
      return null;
    }

    function getPumpAt(x, y) {
      for (var i = 0; i < state.pumps.length; i++) {
        if (state.pumps[i].x === x && state.pumps[i].y === y) {
          return state.pumps[i];
        }
      }
      return null;
    }

    function getSelectedPump() {
      for (var i = 0; i < state.pumps.length; i++) {
        if (state.pumps[i].id === state.selectedPumpId) {
          return state.pumps[i];
        }
      }
      return state.pumps[0] || null;
    }

    function selectPumpById(id) {
      for (var i = 0; i < state.pumps.length; i++) {
        if (state.pumps[i].id === id) {
          state.selectedPumpId = id;
          notifyEvent('onSelect', state.pumps[i]);
          return true;
        }
      }
      return false;
    }

    function cyclePumpSelection(delta) {
      if (state.pumps.length <= 1) return false;
      var idx = 0;
      for (var i = 0; i < state.pumps.length; i++) {
        if (state.pumps[i].id === state.selectedPumpId) {
          idx = i;
          break;
        }
      }
      var next = (idx + delta + state.pumps.length) % state.pumps.length;
      state.selectedPumpId = state.pumps[next].id;
      notifyEvent('onSelect', state.pumps[next]);
      return true;
    }

    function spawnParcelAt(x, y) {
      var parcel = {
        id: nextParcelId++,
        x: x,
        y: y,
        visualX: x,
        visualY: y,
        bobPhase: Math.random() * Math.PI * 2,
        trail: [],
        taintWindow: -1
      };
      state.parcels.push(parcel);
      return parcel;
    }

    function getParcelAt(x, y) {
      for (var i = 0; i < state.parcels.length; i++) {
        if (state.parcels[i].x === x && state.parcels[i].y === y) {
          return state.parcels[i];
        }
      }
      return null;
    }

    function isPassableForWater(x, y) {
      var type = getCellType(x, y);
      return type === 'channel' || type === 'spring' || type === 'cistern';
    }

    function addParticleBurst(x, y, color, count) {
      var n = count || 8;
      for (var i = 0; i < n; i++) {
        var angle = (Math.PI * 2 * i) / n + Math.random() * 0.4;
        var speed = 0.7 + Math.random() * 1.4;
        state.particles.push({
          x: x,
          y: y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.45 + Math.random() * 0.25,
          maxLife: 0.7,
          color: color || '#3ea8dc',
          size: 2.5 + Math.random() * 2.5
        });
      }
    }

    function getRemainingWaterNeeded() {
      var needed = 0;
      for (var i = 0; i < state.cisterns.length; i++) {
        needed += Math.max(0, state.cisterns[i].required - state.cisterns[i].collected);
      }
      return needed;
    }

    function getInPlayWaterCount() {
      var count = state.parcels.length;
      for (var i = 0; i < state.pumps.length; i++) {
        if (state.pumps[i].barrelParcel) count += 1;
      }
      return count;
    }

    function replenishSprings() {
      if (!state.level || state.status !== 'playing') return;
      var remainingNeeded = getRemainingWaterNeeded();
      var inPlay = getInPlayWaterCount();
      if (inPlay >= remainingNeeded) return;

      for (var i = 0; i < state.level.springs.length; i++) {
        if (inPlay >= remainingNeeded) break;
        var sp = state.level.springs[i];
        if (!getParcelAt(sp.x, sp.y)) {
          spawnParcelAt(sp.x, sp.y);
          addParticleBurst(sp.x + 0.5, sp.y + 0.5, '#59b9e8', 6);
          inPlay += 1;
        }
      }
    }

    function settleWaterUnderGravity() {
      if (!state.level) return false;
      var gVec = getGravityVector();
      var movedAny = false;

      // Sort parcels furthest along gravity vector first so trains pack cleanly
      state.parcels.sort(function (a, b) {
        var projA = a.x * gVec.dx + a.y * gVec.dy;
        var projB = b.x * gVec.dx + b.y * gVec.dy;
        return projB - projA;
      });

      var maxSteps = state.level.cols + state.level.rows;
      for (var i = 0; i < state.parcels.length; i++) {
        var p = state.parcels[i];
        for (var step = 0; step < maxSteps; step++) {
          var nx = p.x + gVec.dx;
          var ny = p.y + gVec.dy;
          if (!isPassableForWater(nx, ny)) break;
          if (getCellType(nx, ny) !== 'cistern' && getParcelAt(nx, ny)) break;

          p.trail.push({ x: p.visualX, y: p.visualY, alpha: 0.7 });
          if (p.trail.length > 6) p.trail.shift();

          p.x = nx;
          p.y = ny;
          movedAny = true;

          if (getCellType(nx, ny) === 'cistern') {
            break;
          }
        }
      }

      return movedAny;
    }

    function allCisternsFilled() {
      if (!state.cisterns.length) return false;
      for (var i = 0; i < state.cisterns.length; i++) {
        if (state.cisterns[i].collected < state.cisterns[i].required) {
          return false;
        }
      }
      return true;
    }

    function checkWin() {
      if (state.status !== 'playing') return false;
      if (!allCisternsFilled()) return false;

      state.timeBonus = Math.max(0, 500 - Math.floor(state.elapsedSeconds) * 2);
      state.actionBonus = Math.max(0, 300 - state.actionCount * 3);
      state.winBonus = state.timeBonus + state.actionBonus;
      state.score += state.winBonus;
      state.status = 'won';

      notifyEvent('onWin', {
        score: state.score,
        timeBonus: state.timeBonus,
        actionBonus: state.actionBonus,
        elapsedSeconds: state.elapsedSeconds,
        actionCount: state.actionCount,
        taints: state.inkTaintCount
      });
      return true;
    }

    function postStepResolve() {
      // Water that reaches a cistern cell is absorbed and counted.
      for (var i = state.parcels.length - 1; i >= 0; i--) {
        var p = state.parcels[i];
        var cistern = getCisternAt(p.x, p.y);
        if (!cistern) continue;

        state.parcels.splice(i, 1);
        if (cistern.collected < cistern.required) {
          cistern.collected += 1;
          cistern.pulseTimer = 0.7;
          state.parcelsDelivered += 1;
          state.score += 100;
          addParticleBurst(p.visualX + 0.5, p.visualY + 0.5, '#3ea8dc', 12);
          addParticleBurst(p.visualX + 0.5, p.visualY + 0.5, '#ecc56c', 5);
          setToast(cistern.label + ' filled (' + cistern.collected + '/' + cistern.required + ')', 1.6);
          notifyEvent('onCollect', {
            cistern: cistern,
            collected: cistern.collected,
            required: cistern.required,
            score: state.score
          });
        }
      }

      resolveInkTaint();
      checkWin();
      checkLose();
    }

    function getPumpIntakeCell(pump) {
      var v = DIR_VECTORS[pump.dir];
      return { x: pump.x - v.dx, y: pump.y - v.dy };
    }

    function getPumpOutletCell(pump) {
      var v = DIR_VECTORS[pump.dir];
      return { x: pump.x + v.dx, y: pump.y + v.dy };
    }

    function rotateSelectedPump(delta) {
      if (state.status !== 'playing') return { ok: false, reason: 'not_playing' };
      var pump = getSelectedPump();
      if (!pump) return { ok: false, reason: 'no_pump' };

      pump.dir = (pump.dir + delta + 4) % 4;
      pump.spinTimer = 0.22;
      var shifted = registerValidAction();
      settleWaterUnderGravity();
      postStepResolve();
      replenishSprings();

      notifyEvent('onPumpRotate', { pump: pump, shifted: shifted });
      return { ok: true, pump: pump, shifted: shifted };
    }

    function activateSelectedPump() {
      if (state.status !== 'playing') return { ok: false, reason: 'not_playing' };
      var pump = getSelectedPump();
      if (!pump) return { ok: false, reason: 'no_pump' };

      if (!pump.barrelParcel) {
        var intake = getPumpIntakeCell(pump);
        var parcel = getParcelAt(intake.x, intake.y);
        if (!parcel) {
          setToast('Intake dry — rotate dark funnel toward water!', 1.8);
          notifyEvent('onInvalidAction', { reason: 'dry', pump: pump });
          return { ok: false, reason: 'dry' };
        }

        // Scoop water into the screw barrel
        var idx = state.parcels.indexOf(parcel);
        if (idx !== -1) state.parcels.splice(idx, 1);
        parcel.x = pump.x;
        parcel.y = pump.y;
        pump.barrelParcel = parcel;
        pump.spinTimer = 0.55;
        addParticleBurst(intake.x + 0.5, intake.y + 0.5, '#3ea8dc', 8);

        var shiftedScoop = registerValidAction();
        settleWaterUnderGravity();
        postStepResolve();
        replenishSprings();

        notifyEvent('onPumpActivate', { mode: 'scoop', pump: pump, shifted: shiftedScoop });
        return { ok: true, mode: 'scoop', pump: pump, shifted: shiftedScoop };
      }

      // Discharge water out of the screw spout
      var outlet = getPumpOutletCell(pump);
      if (!isPassableForWater(outlet.x, outlet.y)) {
        setToast('Spout blocked — rotate gold spout toward open channel!', 1.8);
        notifyEvent('onInvalidAction', { reason: 'blocked_wall', pump: pump });
        return { ok: false, reason: 'blocked_wall' };
      }
      if (getCellType(outlet.x, outlet.y) !== 'cistern' && getParcelAt(outlet.x, outlet.y)) {
        setToast('Outlet channel occupied — clear water ahead first!', 1.8);
        notifyEvent('onInvalidAction', { reason: 'blocked_water', pump: pump });
        return { ok: false, reason: 'blocked_water' };
      }

      var outParcel = pump.barrelParcel;
      pump.barrelParcel = null;
      outParcel.visualX = pump.x;
      outParcel.visualY = pump.y;
      outParcel.x = outlet.x;
      outParcel.y = outlet.y;
      outParcel.trail = [];
      state.parcels.push(outParcel);
      pump.spinTimer = 0.55;
      addParticleBurst(outlet.x + 0.5, outlet.y + 0.5, '#5cc3f2', 10);

      var shiftedDischarge = registerValidAction();
      settleWaterUnderGravity();
      postStepResolve();
      replenishSprings();

      notifyEvent('onPumpActivate', { mode: 'discharge', pump: pump, shifted: shiftedDischarge });
      return { ok: true, mode: 'discharge', pump: pump, shifted: shiftedDischarge };
    }

    function stepAnimations(dt) {
      if (state.gravityFlashTimer > 0) {
        state.gravityFlashTimer = Math.max(0, state.gravityFlashTimer - dt);
      }
      if (state.toastTimer > 0) {
        state.toastTimer = Math.max(0, state.toastTimer - dt);
        if (state.toastTimer === 0) state.toastMessage = '';
      }

      var ease = Math.min(1, dt * 13);
      for (var i = 0; i < state.parcels.length; i++) {
        var p = state.parcels[i];
        p.visualX += (p.x - p.visualX) * ease;
        p.visualY += (p.y - p.visualY) * ease;
        p.bobPhase += dt * 3.4;
        for (var t = p.trail.length - 1; t >= 0; t--) {
          p.trail[t].alpha -= dt * 2.1;
          if (p.trail[t].alpha <= 0) p.trail.splice(t, 1);
        }
      }

      for (var j = 0; j < state.pumps.length; j++) {
        var pump = state.pumps[j];
        var targetAngle = DIR_ANGLE[pump.dir];
        var diff = targetAngle - pump.visualAngle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        pump.visualAngle += diff * Math.min(1, dt * 16);
        pump.spinPhase += dt * (pump.spinTimer > 0 ? 18 : 1.4);
        if (pump.spinTimer > 0) {
          pump.spinTimer = Math.max(0, pump.spinTimer - dt);
        }
      }

      for (var c = 0; c < state.cisterns.length; c++) {
        if (state.cisterns[c].pulseTimer > 0) {
          state.cisterns[c].pulseTimer = Math.max(0, state.cisterns[c].pulseTimer - dt);
        }
      }

      for (var iz = 0; iz < state.inkZones.length; iz++) {
        if (state.inkZones[iz].flashTimer > 0) {
          state.inkZones[iz].flashTimer = Math.max(0, state.inkZones[iz].flashTimer - dt);
        }
      }

      for (var k = state.particles.length - 1; k >= 0; k--) {
        var pt = state.particles[k];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
        if (pt.life <= 0) state.particles.splice(k, 1);
      }
    }

    function getInkZoneAt(x, y) {
      for (var i = 0; i < state.inkZones.length; i++) {
        if (state.inkZones[i].x === x && state.inkZones[i].y === y) {
          return state.inkZones[i];
        }
      }
      return null;
    }

    function applyInkTaint(parcel, zone) {
      var penalty = state.level ? state.level.inkTaintPenaltyPct : 15;
      parcel.taintWindow = state.inkActiveWindow;
      state.inkProgress = Math.min(100, state.inkProgress + penalty);
      state.inkTaintCount += 1;
      state.score = Math.max(0, state.score - 50);
      addParticleBurst(parcel.visualX + 0.5, parcel.visualY + 0.5, '#4b3158', 10);
      zone.flashTimer = 0.8;
      setToast('Marginalia ink stains the water (+' + penalty + '% overwhelm)!', 2.2);
      notifyEvent('onTaint', { parcel: parcel, zone: zone, penalty: penalty });
      checkLose();
    }

    /**
     * A parcel that spends time inside a glowing blot during the ACTIVE phase
     * is stained once per surge. Stationary water can be stained, and so can
     * water sliding through the blot, so the cycle must be timed.
     */
    function resolveInkTaint() {
      if (state.status !== 'playing' || state.inkPhase !== 'active') return;
      for (var i = 0; i < state.parcels.length; i++) {
        var p = state.parcels[i];
        var zone = getInkZoneAt(p.x, p.y);
        if (zone && p.taintWindow !== state.inkActiveWindow) {
          applyInkTaint(p, zone);
        }
      }
    }

    function updateInk(dt) {
      var lvl = state.level;
      var cycle = lvl.inkCycle;
      var grace = lvl.inkGraceSeconds || 0;

      if (state.elapsedSeconds > grace) {
        var rate = 100 / Math.max(1, lvl.inkTotalSeconds || 120);
        var surge = state.inkPhase === 'active' ? 1.5 : 1;
        state.inkProgress = Math.min(100, state.inkProgress + rate * surge * dt);
      }

      state.inkPhaseProgress += dt;
      var duration = cycle[state.inkPhase] || 1;
      while (state.inkPhaseProgress >= duration) {
        state.inkPhaseProgress -= duration;
        var idx = INK_PHASES.indexOf(state.inkPhase);
        state.inkPhase = INK_PHASES[(idx + 1) % INK_PHASES.length];
        if (state.inkPhase === 'active') {
          state.inkActiveWindow += 1;
        }
        notifyEvent('onInkPhase', { phase: state.inkPhase });
        duration = cycle[state.inkPhase] || 1;
      }
    }

    function checkLose() {
      if (state.status !== 'playing') return false;
      if (state.inkProgress < 100) return false;
      state.inkProgress = 100;
      state.status = 'lost';
      state.loseReason = 'ink';
      notifyEvent('onLose', { reason: 'ink', score: state.score });
      return true;
    }

    /**
     * Advances the simulation clock. Only runs while a folio is being played,
     * so pausing freezes both the stopwatch and every timed hazard.
     */
    function update(dt) {
      if (state.status !== 'playing' || !state.level) return;
      var step = Math.max(0, Math.min(typeof dt === 'number' ? dt : 0, 0.1));
      state.elapsedSeconds += step;
      updateInk(step);
      resolveInkTaint();
      checkLose();
    }

    function loadLevel(index) {
      var lvl = Levels.LEVELS[index] || Levels.LEVELS[0];
      state.levelIndex = Levels.LEVELS.indexOf(lvl);
      state.level = lvl;
      state.status = 'playing';
      state.loseReason = '';
      state.score = 0;
      state.elapsedSeconds = 0;
      state.actionCount = 0;
      state.gravityIndex = lvl.initialGravityIndex || 0;
      state.gravityTurns = state.gravityIndex;
      state.gravityFlashTimer = 0;
      state.pumps = clonePumps(lvl.pumps);
      state.selectedPumpId = state.pumps[0] ? state.pumps[0].id : null;
      state.parcels = [];
      state.cisterns = cloneCisterns(lvl.cisterns);
      state.inkZones = cloneInkZones(lvl.inkZones || []);
      state.inkProgress = 0;
      state.inkPhase = 'dormant';
      state.inkPhaseProgress = 0;
      state.inkActiveWindow = 0;
      state.inkTaintCount = 0;
      state.winBonus = 0;
      state.timeBonus = 0;
      state.actionBonus = 0;
      state.parcelsDelivered = 0;
      state.particles = [];
      state.toastMessage = '';
      state.toastTimer = 0;

      // Seed initial water parcel at each spring
      for (var i = 0; i < lvl.springs.length; i++) {
        spawnParcelAt(lvl.springs[i].x, lvl.springs[i].y);
      }

      notifyEvent('onLevelLoad', lvl);
      return state;
    }

    function restart() {
      return loadLevel(state.levelIndex);
    }

    function togglePause() {
      if (state.status === 'playing') {
        state.status = 'paused';
      } else if (state.status === 'paused') {
        state.status = 'playing';
      }
      return state.status;
    }

    function getGravityDirection() {
      return GRAVITY_ORDER[state.gravityIndex];
    }

    function getGravityVector() {
      return DIR_VECTORS[getGravityDirection()];
    }

    function getActionsUntilShift() {
      var perShift = state.level ? state.level.actionsPerShift : 5;
      var mod = state.actionCount % perShift;
      return perShift - mod;
    }

    function isGravityShiftImminent() {
      return getActionsUntilShift() === 1;
    }

    function registerValidAction() {
      var perShift = state.level ? state.level.actionsPerShift : 5;
      state.actionCount += 1;
      if (state.actionCount > 0 && state.actionCount % perShift === 0) {
        state.gravityIndex = (state.gravityIndex + 1) % GRAVITY_ORDER.length;
        state.gravityTurns += 1;
        state.gravityFlashTimer = 0.9;
        var vec = getGravityVector();
        setToast('Gravity shifted 90° CW -> ' + vec.name + ' (' + vec.cardinal + ')', 2.2);
        notifyEvent('onGravityShift', {
          gravityIndex: state.gravityIndex,
          direction: getGravityDirection(),
          vector: vec,
          actionCount: state.actionCount
        });
        return true;
      }
      return false;
    }

    loadLevel(0);

    return {
      state: state,
      loadLevel: loadLevel,
      restart: restart,
      togglePause: togglePause,
      getCellType: getCellType,
      getCisternAt: getCisternAt,
      getPumpAt: getPumpAt,
      getSelectedPump: getSelectedPump,
      selectPumpById: selectPumpById,
      cyclePumpSelection: cyclePumpSelection,
      getGravityDirection: getGravityDirection,
      getGravityVector: getGravityVector,
      getActionsUntilShift: getActionsUntilShift,
      isGravityShiftImminent: isGravityShiftImminent,
      registerValidAction: registerValidAction,
      getParcelAt: getParcelAt,
      isPassableForWater: isPassableForWater,
      getPumpIntakeCell: getPumpIntakeCell,
      getPumpOutletCell: getPumpOutletCell,
      rotateSelectedPump: rotateSelectedPump,
      activateSelectedPump: activateSelectedPump,
      replenishSprings: replenishSprings,
      settleWaterUnderGravity: settleWaterUnderGravity,
      stepAnimations: stepAnimations,
      update: update,
      allCisternsFilled: allCisternsFilled,
      checkWin: checkWin,
      checkLose: checkLose,
      getInkZoneAt: getInkZoneAt,
      setToast: setToast
    };
  }

  var api = {
    createEngine: createEngine
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.ChronicleEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
