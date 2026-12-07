(function (root) {
  'use strict';

  var levels = root.ChronicleLevels;
  var engineApi = root.ChronicleEngine;
  if (!levels || !engineApi || !root.ChronicleRenderer || !root.ChronicleUI || !root.ChronicleInput) {
    return;
  }

  var canvas = document.getElementById('game-canvas');
  var audio = root.ChronicleAudio.create();
  var renderer = root.ChronicleRenderer.create(canvas);
  var ui = null;

  var controller = {
    rotate: function (delta) {
      if (engine.state.status !== 'playing') return;
      audio.unlock();
      engine.rotateSelectedPump(delta);
    },
    activate: function () {
      if (engine.state.status !== 'playing') return;
      audio.unlock();
      engine.activateSelectedPump();
    },
    selectPump: function (id) {
      if (engine.state.status !== 'playing') return;
      if (engine.selectPumpById(id)) audio.play('select');
    },
    cyclePump: function (delta) {
      if (engine.state.status !== 'playing') return;
      audio.unlock();
      if (engine.cyclePumpSelection(delta)) audio.play('select');
    },
    togglePause: function () {
      if (engine.state.status === 'paused') {
        engine.togglePause();
        ui.hideModal();
        audio.play('resume');
      } else if (engine.state.status === 'playing') {
        engine.togglePause();
        ui.showModal('pause', engine.state);
        audio.play('pause');
      }
    },
    restart: function () {
      engine.restart();
      ui.hideModal();
      ui.refreshLevel();
      audio.play('select');
    },
    loadLevel: function (index) {
      engine.loadLevel(index);
      ui.hideModal();
      ui.refreshLevel();
      audio.play('select');
    },
    nextFolio: function () {
      var next = engine.state.levelIndex + 1;
      if (next >= levels.LEVELS.length) next = 0;
      controller.loadLevel(next);
    },
    toggleMute: function () {
      audio.unlock();
      var muted = audio.toggleMuted();
      ui.syncMute();
      if (!muted) audio.play('select');
    }
  };

  var engine = engineApi.createEngine({
    onLevelLoad: function () {
      if (ui) ui.refreshLevel();
    },
    onSelect: function () {},
    onPumpRotate: function () {
      audio.play('rotate');
    },
    onPumpActivate: function (payload) {
      audio.play(payload.mode === 'scoop' ? 'scoop' : 'discharge');
    },
    onInvalidAction: function () {
      audio.play('invalid');
    },
    onGravityShift: function () {
      audio.play('shift');
    },
    onCollect: function () {
      audio.play('collect');
    },
    onTaint: function () {
      audio.play('taint');
    },
    onInkPhase: function (payload) {
      if (payload.phase === 'active') audio.play('ink');
    },
    onWin: function (payload, state) {
      audio.play('win');
      if (ui) ui.showModal('win', state);
    },
    onLose: function (payload, state) {
      audio.play('lose');
      if (ui) ui.showModal('lose', state);
    }
  });

  ui = root.ChronicleUI.create(engine, controller, audio);
  root.ChronicleInput.bind(engine, controller, canvas, renderer, audio, ui);

  var lastTime = 0;
  function frame(now) {
    var dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0;
    lastTime = now;
    engine.update(dt);
    engine.stepAnimations(dt);
    renderer.draw(engine.state, engine, now / 1000);
    ui.update(engine.state);
    root.requestAnimationFrame(frame);
  }
  root.requestAnimationFrame(frame);

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && engine.state.status === 'playing') {
      controller.togglePause();
    }
  });

  // Exposed for debugging and browser-based smoke tests.
  root.ChronicleGame = { engine: engine, controller: controller, renderer: renderer, ui: ui };
})(typeof window !== 'undefined' ? window : globalThis);
