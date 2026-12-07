(function (root) {
  'use strict';

  var Levels =
    typeof module !== 'undefined' && module.exports
      ? require('./levels.js')
      : root.ChronicleLevels;

  var DIR = Levels.DIR;
  var DIR_VECTORS = Levels.DIR_VECTORS;
  var GRAVITY_ORDER = Levels.GRAVITY_ORDER;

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
      toastTimer: 0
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
          visualAngle: p.initialDir * (Math.PI / 2),
          spinTimer: 0,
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
          intensity: 0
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
        trail: []
      };
      state.parcels.push(parcel);
      return parcel;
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
