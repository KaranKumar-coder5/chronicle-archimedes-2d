(function (root) {
  'use strict';

  function bind(engine, controller, canvas, renderer, audio, ui) {
    function isTextTarget(target) {
      if (!target) return false;
      var tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    }

    document.addEventListener('keydown', function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (isTextTarget(ev.target)) return;

      var key = ev.key;

      if (ui.isModalOpen()) {
        if (key === 'Escape') {
          ev.preventDefault();
          // Result modals must stay visible: hiding them would strand the
          // player on a board the engine has already closed.
          if (engine.state.status === 'paused') controller.togglePause();
        } else if (key === 'Enter') {
          ev.preventDefault();
          ui.clickPrimary();
        } else if (key === 'r' || key === 'R') {
          ev.preventDefault();
          controller.restart();
        }
        return;
      }

      switch (key) {
        case 'ArrowLeft':
        case 'a':
        case 'A':
          ev.preventDefault();
          controller.rotate(-1);
          break;
        case 'ArrowRight':
        case 'd':
        case 'D':
          ev.preventDefault();
          controller.rotate(1);
          break;
        case ' ':
        case 'e':
        case 'E':
          ev.preventDefault();
          controller.activate();
          break;
        case 'Tab':
          ev.preventDefault();
          controller.cyclePump(ev.shiftKey ? -1 : 1);
          break;
        case 'w':
        case 'W':
          ev.preventDefault();
          controller.cyclePump(-1);
          break;
        case 's':
        case 'S':
          ev.preventDefault();
          controller.cyclePump(1);
          break;
        case 'p':
        case 'P':
        case 'Escape':
          ev.preventDefault();
          controller.togglePause();
          break;
        case 'r':
        case 'R':
          ev.preventDefault();
          controller.restart();
          break;
        case 'm':
        case 'M':
          ev.preventDefault();
          controller.toggleMute();
          break;
        default:
          break;
      }
    });

    canvas.addEventListener('pointerdown', function (ev) {
      audio.unlock();
      var point = renderer.toLogical(ev.clientX, ev.clientY);
      var cell = renderer.getCellAt(point.x, point.y);
      if (!cell) return;
      var pump = engine.getPumpAt(cell.x, cell.y);
      if (pump) {
        ev.preventDefault();
        controller.selectPump(pump.id);
      }
    });
  }

  root.ChronicleInput = { bind: bind };
})(typeof window !== 'undefined' ? window : globalThis);
