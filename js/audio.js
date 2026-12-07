(function (root) {
  'use strict';

  /**
   * Procedural soundscape built on the WebAudio API so the game ships
   * without binary assets and still works from file://.
   */
  function create(options) {
    var opts = options || {};
    var ctx = null;
    var master = null;
    var muted = false;
    try {
      muted = root.localStorage.getItem('chronicle-archimedes-muted') === '1';
    } catch (e) {
      muted = false;
    }

    function ensure() {
      if (!ctx) {
        var AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return null;
        try {
          ctx = new AC();
        } catch (err) {
          return null;
        }
        master = ctx.createGain();
        master.gain.value = 0.4;
        master.connect(ctx.destination);
      }
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume();
      }
      return ctx;
    }

    function tone(freq, dur, type, gain, slideTo, delay) {
      if (muted) return;
      var c = ensure();
      if (!c) return;
      var t0 = c.currentTime + (delay || 0);
      var osc = c.createOscillator();
      var env = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      }
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.exponentialRampToValueAtTime(gain || 0.07, t0 + Math.min(0.02, dur / 3));
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(env);
      env.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.04);
    }

    function arpeggio(notes, dur, type, gain, spacing) {
      for (var i = 0; i < notes.length; i += 1) {
        tone(notes[i], dur, type, gain, null, i * spacing);
      }
    }

    var sounds = {
      rotate: function () {
        tone(215, 0.07, 'square', 0.04, 150);
      },
      select: function () {
        tone(520, 0.05, 'sine', 0.03, 610);
      },
      scoop: function () {
        tone(300, 0.15, 'sine', 0.09, 640);
        tone(180, 0.1, 'triangle', 0.04, 260);
      },
      discharge: function () {
        tone(560, 0.16, 'sine', 0.08, 230);
        tone(250, 0.22, 'triangle', 0.05, 130);
      },
      collect: function () {
        tone(660, 0.12, 'triangle', 0.08);
        tone(880, 0.14, 'triangle', 0.06, null, 0.08);
        tone(1320, 0.18, 'sine', 0.045, null, 0.16);
      },
      shift: function () {
        tone(115, 0.55, 'sine', 0.11, 68);
        tone(220, 0.35, 'triangle', 0.045, 150);
      },
      ink: function () {
        tone(95, 0.5, 'sawtooth', 0.04, 60);
      },
      taint: function () {
        tone(155, 0.28, 'sawtooth', 0.08, 70);
        tone(230, 0.18, 'square', 0.035, 120);
      },
      invalid: function () {
        tone(150, 0.08, 'square', 0.045, 115);
      },
      win: function () {
        arpeggio([523, 659, 784, 1046], 0.24, 'triangle', 0.075, 0.13);
      },
      lose: function () {
        arpeggio([300, 240, 180, 130], 0.3, 'sawtooth', 0.06, 0.17);
      },
      pause: function () {
        tone(440, 0.09, 'sine', 0.035, 330);
      },
      resume: function () {
        tone(330, 0.09, 'sine', 0.035, 460);
      }
    };

    function persist() {
      try {
        root.localStorage.setItem('chronicle-archimedes-muted', muted ? '1' : '0');
      } catch (e) {
        /* storage unavailable (private mode) */
      }
    }

    return {
      play: function (name) {
        if (!muted && sounds[name]) sounds[name]();
      },
      unlock: function () {
        ensure();
      },
      isMuted: function () {
        return muted;
      },
      setMuted: function (value) {
        muted = !!value;
        persist();
      },
      toggleMuted: function () {
        muted = !muted;
        persist();
        return muted;
      }
    };
  }

  root.ChronicleAudio = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
