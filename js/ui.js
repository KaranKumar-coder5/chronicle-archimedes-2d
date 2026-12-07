(function (root) {
  'use strict';

  var DIR_NAMES = ['North', 'East', 'South', 'West'];
  var PHASE_INFO = {
    dormant: { label: 'Dormant', cls: 'is-dormant' },
    warning: { label: 'Warning', cls: 'is-warning' },
    active: { label: 'Active', cls: 'is-active' },
    fading: { label: 'Fading', cls: 'is-fading' }
  };

  function formatTime(seconds) {
    var total = Math.floor(seconds || 0);
    var mm = Math.floor(total / 60);
    var ss = total % 60;
    return (mm < 10 ? '0' : '') + mm + ':' + (ss < 10 ? '0' : '') + ss;
  }

  function setText(el, value) {
    if (!el) return;
    if (el.__chronicleText === value) return;
    el.__chronicleText = value;
    el.textContent = value;
  }

  function create(engine, controller, audio) {
    var byId = function (id) {
      return document.getElementById(id);
    };

    var els = {
      score: byId('hud-score'),
      timer: byId('hud-timer'),
      actionTotal: byId('hud-action-total'),
      pips: Array.prototype.slice.call(document.querySelectorAll('#gravity-pips .pip')),
      shiftNote: byId('hud-shift-countdown'),
      gravityDir: byId('hud-gravity-dir'),
      gravityWarn: byId('hud-gravity-warning'),
      gravityCard: byId('hud-gravity-card'),
      needle: byId('gravity-needle'),
      cisternList: byId('hud-cistern-list'),
      inkFill: byId('hud-ink-fill'),
      inkPct: byId('hud-ink-pct'),
      inkBar: byId('ink-progressbar'),
      inkBadge: byId('hud-ink-cycle-badge'),
      guidance: byId('guidance-text'),
      toast: byId('stage-toast'),
      modal: byId('stage-modal'),
      modalEyebrow: byId('modal-eyebrow'),
      modalTitle: byId('modal-title'),
      modalBody: byId('modal-body'),
      modalStats: byId('modal-stats'),
      modalPrimary: byId('modal-primary-btn'),
      modalSecondary: byId('modal-secondary-btn'),
      pumpBadge: byId('selected-pump-badge'),
      barrelStatus: byId('pump-barrel-status'),
      activateLabel: byId('btn-activate-label'),
      pauseBtn: byId('btn-pause'),
      muteBtn: byId('btn-mute'),
      muteLabel: byId('mute-label'),
      tabs: Array.prototype.slice.call(document.querySelectorAll('.folio-tab')),
      controlButtons: [
        byId('btn-prev-pump'),
        byId('btn-next-pump'),
        byId('btn-rotate-ccw'),
        byId('btn-rotate-cw'),
        byId('btn-activate')
      ]
    };

    var cisternSignature = '';
    var pillEls = [];

    function syncMute() {
      if (!els.muteLabel) return;
      setText(els.muteLabel, audio.isMuted() ? 'Audio: Off' : 'Audio: On');
      els.muteBtn.setAttribute('aria-pressed', audio.isMuted() ? 'true' : 'false');
    }

    function refreshLevel() {
      for (var i = 0; i < els.tabs.length; i += 1) {
        var idx = Number(els.tabs[i].getAttribute('data-level'));
        if (idx === engine.state.levelIndex) els.tabs[i].classList.add('is-active');
        else els.tabs[i].classList.remove('is-active');
      }
      els.toast.hidden = true;
      cisternSignature = '';
      syncMute();
    }

    function syncCisternPills(cisterns) {
      var signature = cisterns
        .map(function (c) {
          return c.id + ':' + c.required + ':' + c.label;
        })
        .join('|');
      if (signature !== cisternSignature) {
        cisternSignature = signature;
        els.cisternList.innerHTML = '';
        pillEls = cisterns.map(function (cistern) {
          var pill = document.createElement('span');
          pill.className = 'cistern-pill';
          pill.title = cistern.label;
          els.cisternList.appendChild(pill);
          return pill;
        });
      }
      for (var i = 0; i < cisterns.length; i += 1) {
        var node = pillEls[i];
        var cistern = cisterns[i];
        if (!node) continue;
        var full = cistern.collected >= cistern.required;
        node.textContent = cistern.id + ' ' + cistern.collected + '/' + cistern.required;
        if (full) node.classList.add('is-complete');
        else node.classList.remove('is-complete');
      }
    }

    function composeGuidance(state) {
      if (state.status === 'won') {
        return 'Folio complete — all cisterns are filled. Onward to the next folio!';
      }
      if (state.status === 'lost') {
        return 'The marginalia ink has swallowed this folio. Restart and mind the surge cycle.';
      }
      var base = state.level.guidance || '';
      if (state.inkPhase === 'active') {
        return 'INK SURGE — water inside a glowing blot is stained until the surge fades. ' + base;
      }
      if (engine.isGravityShiftImminent()) {
        return 'Gravity turns on the next action. ' + base;
      }
      return base;
    }

    function update(state) {
      var lvl = state.level;
      if (!lvl) return;

      setText(els.score, String(state.score));
      setText(els.timer, formatTime(state.elapsedSeconds));
      setText(els.actionTotal, 'Total: ' + state.actionCount);

      var done = state.actionCount % lvl.actionsPerShift;
      var imminent = state.status === 'playing' && engine.isGravityShiftImminent();
      for (var p = 0; p < els.pips.length; p += 1) {
        var pip = els.pips[p];
        if (p < done) pip.classList.add('is-filled');
        else pip.classList.remove('is-filled');
        if (imminent && p === els.pips.length - 1) pip.classList.add('is-imminent');
        else pip.classList.remove('is-imminent');
      }

      var until = engine.getActionsUntilShift();
      setText(els.shiftNote, until + (until === 1 ? ' action to shift' : ' actions to shift'));

      var vec = engine.getGravityVector();
      setText(els.gravityDir, vec.name + ' (' + vec.cardinal + ')');
      if (els.needle) {
        els.needle.style.transform = 'rotate(' + state.gravityIndex * 90 + 'deg)';
      }
      if (imminent) {
        els.gravityWarn.hidden = false;
        els.gravityWarn.classList.add('is-visible');
        els.gravityCard.classList.add('is-warning');
      } else {
        els.gravityWarn.hidden = true;
        els.gravityWarn.classList.remove('is-visible');
        els.gravityCard.classList.remove('is-warning');
      }

      syncCisternPills(state.cisterns);

      var pct = Math.min(100, state.inkProgress);
      els.inkFill.style.width = pct.toFixed(1) + '%';
      if (els.inkBar) els.inkBar.setAttribute('aria-valuenow', String(Math.round(pct)));
      setText(els.inkPct, Math.round(pct) + '% overwhelmed');
      var phase = PHASE_INFO[state.inkPhase] || PHASE_INFO.dormant;
      setText(els.inkBadge, phase.label);
      els.inkBadge.className = 'ink-badge ' + phase.cls;

      setText(els.guidance, composeGuidance(state));

      if (state.toastTimer > 0 && state.toastMessage) {
        els.toast.hidden = false;
        setText(els.toast, state.toastMessage);
      } else {
        els.toast.hidden = true;
      }

      var pump = engine.getSelectedPump();
      if (pump) {
        setText(els.pumpBadge, 'Pump ' + pump.roman + ' \u00b7 ' + DIR_NAMES[pump.dir]);
        if (pump.barrelParcel) {
          els.barrelStatus.innerHTML =
            'Helix Chamber: <strong>Loaded</strong> \u2014 crank to discharge at the gold spout.';
          setText(els.activateLabel, 'Discharge');
        } else {
          els.barrelStatus.innerHTML =
            'Helix Chamber: <strong>Empty</strong> \u2014 align the dark funnel to water and crank to scoop.';
          setText(els.activateLabel, 'Scoop Water');
        }
      }

      var playing = state.status === 'playing';
      for (var b = 0; b < els.controlButtons.length; b += 1) {
        if (els.controlButtons[b]) els.controlButtons[b].disabled = !playing;
      }
      if (els.pauseBtn) {
        els.pauseBtn.innerHTML = state.status === 'paused' ? 'Resume <kbd>P</kbd>' : 'Pause <kbd>P</kbd>';
      }
    }

    function chip(label, value) {
      var el = document.createElement('span');
      el.className = 'modal-stat-chip';
      el.textContent = label + ': ' + value;
      return el;
    }

    function showModal(kind, state) {
      els.modalStats.innerHTML = '';
      els.modal.hidden = false;

      if (kind === 'pause') {
        setText(els.modalEyebrow, 'Folio Suspended');
        setText(els.modalTitle, 'All Motion Held');
        setText(
          els.modalBody,
          'The water waits while you study the channels. Gravity will resume exactly where it paused.'
        );
        els.modalStats.appendChild(chip('Time', formatTime(state.elapsedSeconds)));
        els.modalStats.appendChild(chip('Actions', state.actionCount));
        els.modalStats.appendChild(chip('Score', state.score));
        els.modalPrimary.textContent = 'Resume';
        els.modalPrimary.onclick = function () {
          controller.togglePause();
        };
        els.modalSecondary.textContent = 'Restart Folio';
        els.modalSecondary.onclick = function () {
          controller.restart();
        };
        return;
      }

      if (kind === 'win') {
        var isLast = state.levelIndex >= els.tabs.length - 1;
        setText(els.modalEyebrow, 'Folio Complete');
        setText(els.modalTitle, 'The Cisterns Overflow');
        setText(
          els.modalBody,
          state.level.title +
            ' is fully inscribed. Time bonus and action-efficiency bonus have been added to the chronicle score.'
        );
        els.modalStats.appendChild(chip('Score', state.score));
        els.modalStats.appendChild(chip('Time', formatTime(state.elapsedSeconds)));
        els.modalStats.appendChild(chip('Actions', state.actionCount));
        els.modalStats.appendChild(chip('Time Bonus', '+' + state.timeBonus));
        els.modalStats.appendChild(chip('Action Bonus', '+' + state.actionBonus));
        els.modalStats.appendChild(chip('Ink Stains', state.inkTaintCount));
        els.modalPrimary.textContent = isLast ? 'Restart Codex' : 'Next Folio';
        els.modalPrimary.onclick = function () {
          controller.nextFolio();
        };
        els.modalSecondary.textContent = 'Replay Folio';
        els.modalSecondary.onclick = function () {
          controller.restart();
        };
        return;
      }

      setText(els.modalEyebrow, 'Folio Lost');
      setText(els.modalTitle, 'Ink Overwhelms the Page');
      setText(
        els.modalBody,
        'Marginalia ink reached 100% and drowned the channels. Keep water away from active blots and try again.'
      );
      els.modalStats.appendChild(chip('Time', formatTime(state.elapsedSeconds)));
      els.modalStats.appendChild(chip('Actions', state.actionCount));
      els.modalStats.appendChild(chip('Score', state.score));
      els.modalStats.appendChild(chip('Ink Stains', state.inkTaintCount));
      els.modalPrimary.textContent = 'Retry Folio';
      els.modalPrimary.onclick = function () {
        controller.restart();
      };
      els.modalSecondary.textContent = 'Open Folio I';
      els.modalSecondary.onclick = function () {
        controller.loadLevel(0);
      };
    }

    function hideModal() {
      els.modal.hidden = true;
    }

    function isModalOpen() {
      return !els.modal.hidden;
    }

    function clickPrimary() {
      if (els.modalPrimary) els.modalPrimary.click();
    }

    els.muteBtn.addEventListener('click', function () {
      controller.toggleMute();
    });
    els.pauseBtn.addEventListener('click', function () {
      controller.togglePause();
    });
    byId('btn-restart').addEventListener('click', function () {
      controller.restart();
    });
    byId('btn-prev-pump').addEventListener('click', function () {
      controller.cyclePump(-1);
    });
    byId('btn-next-pump').addEventListener('click', function () {
      controller.cyclePump(1);
    });
    byId('btn-rotate-ccw').addEventListener('click', function () {
      controller.rotate(-1);
    });
    byId('btn-rotate-cw').addEventListener('click', function () {
      controller.rotate(1);
    });
    byId('btn-activate').addEventListener('click', function () {
      controller.activate();
    });
    for (var t = 0; t < els.tabs.length; t += 1) {
      els.tabs[t].addEventListener('click', function (ev) {
        var idx = Number(ev.currentTarget.getAttribute('data-level'));
        controller.loadLevel(idx);
      });
    }

    syncMute();
    refreshLevel();

    return {
      update: update,
      showModal: showModal,
      hideModal: hideModal,
      isModalOpen: isModalOpen,
      clickPrimary: clickPrimary,
      refreshLevel: refreshLevel,
      syncMute: syncMute
    };
  }

  root.ChronicleUI = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
