(function (root) {
  'use strict';

  var W = 880;
  var H = 560;

  var INK_INTENSITY = {
    dormant: 0.14,
    warning: 0.42,
    active: 0.95,
    fading: 0.32
  };

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function buildBackground() {
    var off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    var c = off.getContext('2d');
    var rand = mulberry32(954);

    var grad = c.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#f6ecd2');
    grad.addColorStop(0.55, '#efdfba');
    grad.addColorStop(1, '#e6d0a1');
    c.fillStyle = grad;
    c.fillRect(0, 0, W, H);

    for (var i = 0; i < 520; i += 1) {
      var x = rand() * W;
      var y = rand() * H;
      var a = 0.02 + rand() * 0.05;
      c.fillStyle = 'rgba(120, 86, 44, ' + a.toFixed(3) + ')';
      c.beginPath();
      c.arc(x, y, 0.6 + rand() * 1.6, 0, Math.PI * 2);
      c.fill();
    }

    var vignette = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.85);
    vignette.addColorStop(0, 'rgba(60, 38, 18, 0)');
    vignette.addColorStop(1, 'rgba(60, 38, 18, 0.22)');
    c.fillStyle = vignette;
    c.fillRect(0, 0, W, H);

    c.strokeStyle = 'rgba(150, 110, 52, 0.55)';
    c.lineWidth = 2;
    c.strokeRect(7, 7, W - 14, H - 14);
    c.strokeStyle = 'rgba(201, 146, 43, 0.4)';
    c.lineWidth = 1;
    c.strokeRect(13, 13, W - 26, H - 26);

    return off;
  }

  function create(canvas) {
    var ctx = canvas.getContext('2d');
    var dpr = Math.min(2, Math.max(1, root.devicePixelRatio || 1));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    var background = buildBackground();
    var layout = { cell: 60, ox: 0, oy: 0, cols: 0, rows: 0 };

    function computeLayout(level) {
      var cell = Math.min((W - 112) / level.cols, (H - 122) / level.rows);
      return {
        cell: cell,
        ox: (W - cell * level.cols) / 2,
        oy: 78 + (H - 78 - 34 - cell * level.rows) / 2,
        cols: level.cols,
        rows: level.rows
      };
    }

    function cellRect(x, y) {
      return {
        px: layout.ox + x * layout.cell,
        py: layout.oy + y * layout.cell,
        size: layout.cell
      };
    }

    function drawTitle(state) {
      var lvl = state.level;
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#5a422b';
      ctx.font = '600 15px "Palatino Linotype", "Book Antiqua", Georgia, serif';
      ctx.fillText(lvl.title + '  \u00b7  ' + lvl.subtitle, W / 2, 38);

      ctx.strokeStyle = 'rgba(150, 110, 52, 0.5)';
      ctx.lineWidth = 1;
      var titleWidth = ctx.measureText(lvl.title + '  \u00b7  ' + lvl.subtitle).width;
      ctx.beginPath();
      ctx.moveTo(W / 2 - titleWidth / 2 - 60, 38);
      ctx.lineTo(W / 2 - titleWidth / 2 - 14, 38);
      ctx.moveTo(W / 2 + titleWidth / 2 + 14, 38);
      ctx.lineTo(W / 2 + titleWidth / 2 + 60, 38);
      ctx.stroke();
      ctx.restore();
    }

    function drawGravityWatermark(state, engine, time) {
      var vec = engine.getGravityVector();
      var cx = W / 2;
      var cy = layout.oy + (layout.rows * layout.cell) / 2;
      var len = Math.min(W, H) * 0.42;
      var pulse = 0.04 + 0.02 * Math.sin(time * 1.6);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(vec.dy, vec.dx));
      ctx.strokeStyle = 'rgba(142, 35, 29, ' + pulse.toFixed(3) + ')';
      ctx.lineWidth = 26;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-len / 2, 0);
      ctx.lineTo(len / 2, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(len / 2 - 60, -46);
      ctx.lineTo(len / 2, 0);
      ctx.lineTo(len / 2 - 60, 46);
      ctx.stroke();
      ctx.restore();
    }

    function drawTiles(state, engine) {
      var cell = layout.cell;
      for (var y = 0; y < layout.rows; y += 1) {
        for (var x = 0; x < layout.cols; x += 1) {
          var r = cellRect(x, y);
          var type = engine.getCellType(x, y);

          if (type === 'wall') {
            var wg = ctx.createLinearGradient(r.px, r.py, r.px, r.py + cell);
            wg.addColorStop(0, '#4a3524');
            wg.addColorStop(1, '#2e2114');
            ctx.fillStyle = wg;
            ctx.fillRect(r.px, r.py, cell + 0.5, cell + 0.5);
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
            ctx.lineWidth = 1;
            ctx.strokeRect(r.px + 0.5, r.py + 0.5, cell - 1, cell - 1);

            // Masonry seams so the wall reads as stone rather than void.
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.16)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(r.px + 2, r.py + cell * 0.5);
            ctx.lineTo(r.px + cell - 2, r.py + cell * 0.5);
            ctx.moveTo(r.px + cell * 0.35, r.py + 2);
            ctx.lineTo(r.px + cell * 0.35, r.py + cell * 0.5);
            ctx.moveTo(r.px + cell * 0.7, r.py + cell * 0.5);
            ctx.lineTo(r.px + cell * 0.7, r.py + cell - 2);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(214, 166, 90, 0.16)';
            ctx.beginPath();
            ctx.moveTo(r.px + 2, r.py + 2);
            ctx.lineTo(r.px + cell - 2, r.py + 2);
            ctx.stroke();
          } else {
            var tone = (x + y) % 2 === 0 ? '#f0ddb2' : '#ead4a4';
            ctx.fillStyle = tone;
            ctx.fillRect(r.px, r.py, cell + 0.5, cell + 0.5);
            ctx.strokeStyle = 'rgba(122, 92, 54, 0.22)';
            ctx.lineWidth = 1;
            ctx.strokeRect(r.px + 0.5, r.py + 0.5, cell - 1, cell - 1);
            ctx.strokeStyle = 'rgba(122, 92, 54, 0.09)';
            ctx.beginPath();
            ctx.moveTo(r.px + 4, r.py + cell - 4);
            ctx.lineTo(r.px + cell - 4, r.py + 4);
            ctx.stroke();
          }
        }
      }
    }

    function drawSprings(state, time) {
      var cell = layout.cell;
      for (var i = 0; i < state.level.springs.length; i += 1) {
        var sp = state.level.springs[i];
        var r = cellRect(sp.x, sp.y);
        var cx = r.px + cell / 2;
        var cy = r.py + cell / 2;
        var rad = cell * 0.32;

        ctx.save();
        var pool = ctx.createRadialGradient(cx - rad * 0.3, cy - rad * 0.3, rad * 0.1, cx, cy, rad);
        pool.addColorStop(0, '#9fe0fb');
        pool.addColorStop(0.6, '#3ea8dc');
        pool.addColorStop(1, '#1b5e8a');
        ctx.fillStyle = pool;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = 1.4;
        for (var ring = 0; ring < 3; ring += 1) {
          var t = (time * 0.7 + ring / 3) % 1;
          ctx.globalAlpha = (1 - t) * 0.7;
          ctx.beginPath();
          ctx.arc(cx, cy, rad * (0.25 + t * 0.85), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.beginPath();
        ctx.arc(cx - rad * 0.35, cy - rad * 0.35, rad * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawCisterns(state, time) {
      var cell = layout.cell;
      for (var i = 0; i < state.cisterns.length; i += 1) {
        var cis = state.cisterns[i];
        var r = cellRect(cis.x, cis.y);
        var pad = cell * 0.12;
        var bx = r.px + pad;
        var by = r.py + pad;
        var bw = cell - pad * 2;
        var bh = cell - pad * 2;
        var frac = cis.required ? Math.min(1, cis.collected / cis.required) : 0;
        var pulse = cis.pulseTimer > 0 ? cis.pulseTimer / 0.7 : 0;

        ctx.save();
        roundRect(ctx, bx, by, bw, bh, cell * 0.12);
        ctx.fillStyle = '#d8c08c';
        ctx.fill();
        ctx.strokeStyle = '#8f6b33';
        ctx.lineWidth = 2;
        ctx.stroke();

        var innerPad = cell * 0.1;
        var ix = bx + innerPad;
        var iy = by + innerPad;
        var iw = bw - innerPad * 2;
        var ih = bh - innerPad * 2;

        roundRect(ctx, ix, iy, iw, ih, cell * 0.06);
        ctx.fillStyle = 'rgba(40, 27, 13, 0.2)';
        ctx.fill();

        if (frac > 0) {
          var waterH = ih * frac;
          var wy = iy + ih - waterH;
          ctx.save();
          roundRect(ctx, ix, iy, iw, ih, cell * 0.06);
          ctx.clip();
          var wg = ctx.createLinearGradient(ix, wy, ix, iy + ih);
          wg.addColorStop(0, '#7fd0f4');
          wg.addColorStop(1, '#1b5e8a');
          ctx.fillStyle = wg;
          ctx.fillRect(ix, wy, iw, waterH);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          for (var wx = 0; wx <= iw; wx += 3) {
            var wvy = wy + Math.sin(time * 2.2 + wx * 0.16) * 1.6;
            if (wx === 0) ctx.moveTo(ix + wx, wvy);
            else ctx.lineTo(ix + wx, wvy);
          }
          ctx.stroke();
          ctx.restore();
        }

        if (pulse > 0) {
          ctx.strokeStyle = 'rgba(236, 197, 108, ' + (pulse * 0.9).toFixed(2) + ')';
          ctx.lineWidth = 3;
          roundRect(ctx, bx - 3, by - 3, bw + 6, bh + 6, cell * 0.14);
          ctx.stroke();
        }

        ctx.fillStyle = '#3d2a17';
        ctx.font = '700 ' + Math.round(cell * 0.24) + 'px "Palatino Linotype", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = frac > 0.55 ? 0.35 : 0.95;
        ctx.fillText(cis.id, r.px + cell / 2, r.py + cell * 0.36);
        ctx.globalAlpha = 1;

        ctx.fillStyle = 'rgba(38, 24, 13, 0.82)';
        ctx.font = '700 ' + Math.round(cell * 0.17) + 'px ui-monospace, "Cascadia Mono", monospace';
        ctx.fillText(cis.collected + '/' + cis.required, r.px + cell / 2, r.py + cell * 0.82);
        ctx.restore();
      }
    }

    function drawInkZones(state, time) {
      var cell = layout.cell;
      var intensity = INK_INTENSITY[state.inkPhase] || 0.14;
      for (var i = 0; i < state.inkZones.length; i += 1) {
        var zone = state.inkZones[i];
        var r = cellRect(zone.x, zone.y);
        var cx = r.px + cell / 2;
        var cy = r.py + cell / 2;
        var flicker = 0.85 + 0.15 * Math.sin(time * 4 + zone.x * 1.7);
        var flash = zone.flashTimer > 0 ? zone.flashTimer / 0.8 : 0;
        var alpha = Math.min(1, intensity * flicker + flash * 0.5);
        var rad = cell * 0.52;

        ctx.save();
        var blot = ctx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
        blot.addColorStop(0, 'rgba(52, 22, 70, ' + alpha.toFixed(3) + ')');
        blot.addColorStop(0.55, 'rgba(59, 27, 76, ' + (alpha * 0.6).toFixed(3) + ')');
        blot.addColorStop(1, 'rgba(59, 27, 76, 0)');
        ctx.fillStyle = blot;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();

        for (var t = 0; t < 4; t += 1) {
          var ang = time * 0.5 + t * 1.57 + zone.x;
          var tr = rad * (0.32 + 0.1 * Math.sin(time * 2 + t));
          ctx.fillStyle = 'rgba(38, 16, 54, ' + (alpha * 0.5).toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(cx + Math.cos(ang) * tr, cy + Math.sin(ang) * tr, rad * 0.16, 0, Math.PI * 2);
          ctx.fill();
        }

        if (state.inkPhase === 'active') {
          ctx.strokeStyle = 'rgba(184, 51, 42, ' + (0.5 + 0.35 * Math.sin(time * 6)).toFixed(3) + ')';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, rad * 0.96, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    function drawIntakeFunnel(cell) {
      var s = cell * 0.5;
      ctx.fillStyle = '#2b1d12';
      ctx.strokeStyle = '#c9922b';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-s * 0.5, -s * 0.34);
      ctx.lineTo(-s * 0.28, -s * 0.2);
      ctx.lineTo(-s * 0.28, s * 0.2);
      ctx.lineTo(-s * 0.5, s * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(248, 231, 184, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-s * 0.66, 0);
      ctx.lineTo(-s * 0.5, 0);
      ctx.stroke();
    }

    function drawOutletSpout(cell) {
      var s = cell * 0.5;
      var g = ctx.createLinearGradient(s * 0.28, 0, s * 0.66, 0);
      g.addColorStop(0, '#8f6321');
      g.addColorStop(0.5, '#ecc56c');
      g.addColorStop(1, '#c9922b');
      ctx.fillStyle = g;
      ctx.strokeStyle = '#6d4b1e';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(s * 0.28, -s * 0.2);
      ctx.lineTo(s * 0.62, -s * 0.28);
      ctx.lineTo(s * 0.62, s * 0.28);
      ctx.lineTo(s * 0.28, s * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ecc56c';
      ctx.beginPath();
      ctx.moveTo(s * 0.86, 0);
      ctx.lineTo(s * 0.6, -s * 0.2);
      ctx.lineTo(s * 0.6, s * 0.2);
      ctx.closePath();
      ctx.fill();
    }

    function drawPump(pump, state, time) {
      var cell = layout.cell;
      var r = cellRect(pump.x, pump.y);
      var cx = r.px + cell / 2;
      var cy = r.py + cell / 2;
      var scale = cell * 0.5;
      var selected = state.selectedPumpId === pump.id;

      ctx.save();
      ctx.fillStyle = 'rgba(30, 18, 8, 0.25)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + scale * 0.42, scale * 0.82, scale * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(pump.visualAngle);

      drawIntakeFunnel(cell);

      var bodyW = scale * 1.02;
      var bodyH = scale * 0.6;
      var body = ctx.createLinearGradient(-bodyW / 2, -bodyH / 2, -bodyW / 2, bodyH / 2);
      body.addColorStop(0, '#e4c07a');
      body.addColorStop(0.45, '#bd8f45');
      body.addColorStop(1, '#7a5527');
      ctx.fillStyle = body;
      ctx.strokeStyle = '#5a3d1d';
      ctx.lineWidth = 1.6;
      roundRect(ctx, -bodyW / 2, -bodyH / 2, bodyW, bodyH, bodyH * 0.35);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      roundRect(ctx, -bodyW / 2 + 2, -bodyH / 2 + 2, bodyW - 4, bodyH - 4, bodyH * 0.3);
      ctx.clip();
      for (var i = 0; i < 4; i += 1) {
        var ribX = -bodyW * 0.36 + i * (bodyW * 0.24);
        var wave = Math.sin(pump.spinPhase + i * 1.9) * bodyH * 0.32;
        ctx.strokeStyle = 'rgba(250, 236, 196, 0.9)';
        ctx.lineWidth = Math.max(1.6, cell * 0.028);
        ctx.beginPath();
        ctx.moveTo(ribX + wave * 0.18, -bodyH);
        ctx.quadraticCurveTo(ribX + wave, 0, ribX - wave * 0.18, bodyH);
        ctx.stroke();
      }
      ctx.restore();

      ctx.fillStyle = 'rgba(255, 248, 224, 0.28)';
      roundRect(ctx, -bodyW * 0.42, -bodyH * 0.34, bodyW * 0.84, bodyH * 0.16, bodyH * 0.08);
      ctx.fill();

      drawOutletSpout(cell);

      if (pump.barrelParcel) {
        var pr = contextDropRadius(cell);
        var pg = ctx.createRadialGradient(-pr * 0.3, -pr * 0.3, pr * 0.1, 0, 0, pr);
        pg.addColorStop(0, '#d9f6ff');
        pg.addColorStop(0.55, '#59b9e8');
        pg.addColorStop(1, '#1b5e8a');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(0, 0, pr, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();

      if (selected) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.strokeStyle = 'rgba(236, 197, 108, 0.95)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 5]);
        ctx.lineDashOffset = -time * 24;
        ctx.beginPath();
        ctx.arc(0, 0, scale * 0.98, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = 'rgba(38, 24, 13, 0.85)';
      ctx.font = '700 ' + Math.round(cell * 0.14) + 'px "Palatino Linotype", Georgia, serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(pump.roman, r.px + 4, r.py + 4);
    }

    function contextDropRadius(cell) {
      return cell * 0.2;
    }

    function drawParcel(parcel, time) {
      var cell = layout.cell;
      var x = layout.ox + (parcel.visualX + 0.5) * cell;
      var y = layout.oy + (parcel.visualY + 0.5) * cell + Math.sin(parcel.bobPhase) * cell * 0.025;
      var rad = contextDropRadius(cell);

      for (var i = 0; i < parcel.trail.length; i += 1) {
        var t = parcel.trail[i];
        ctx.fillStyle = 'rgba(89, 185, 232, ' + (t.alpha * 0.4).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(layout.ox + (t.x + 0.5) * cell, layout.oy + (t.y + 0.5) * cell, rad * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.shadowColor = 'rgba(27, 94, 138, 0.55)';
      ctx.shadowBlur = cell * 0.12;
      var grad = ctx.createRadialGradient(x - rad * 0.35, y - rad * 0.35, rad * 0.1, x, y, rad);
      grad.addColorStop(0, '#e8fbff');
      grad.addColorStop(0.45, '#7fd0f4');
      grad.addColorStop(0.85, '#2a86b8');
      grad.addColorStop(1, '#1b5e8a');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(x - rad * 0.32, y - rad * 0.34, rad * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawParticles(state) {
      for (var i = 0; i < state.particles.length; i += 1) {
        var p = state.particles[i];
        var alpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        ctx.arc(layout.ox + (p.x + 0.5) * layout.cell, layout.oy + (p.y + 0.5) * layout.cell, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawMarginalia(state) {
      var notes = state.level.marginaliaNotes || [];
      if (!notes.length) return;
      var cell = layout.cell;
      ctx.save();
      ctx.fillStyle = 'rgba(90, 66, 43, 0.78)';
      ctx.font = 'italic ' + Math.round(cell * 0.15) + 'px "Palatino Linotype", Georgia, serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      for (var i = 0; i < notes.length; i += 1) {
        var nx = layout.ox + notes[i].x * cell;
        var ny = layout.oy + notes[i].y * cell;
        nx = Math.max(16, Math.min(W - 16 - ctx.measureText(notes[i].text).width, nx));
        ny = Math.max(56, Math.min(H - 14, ny));
        ctx.fillText(notes[i].text, nx, ny);
        var tw = ctx.measureText(notes[i].text).width;
        ctx.strokeStyle = 'rgba(150, 110, 52, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(nx, ny + cell * 0.09);
        ctx.quadraticCurveTo(nx + tw * 0.5, ny + cell * 0.12, nx + tw, ny + cell * 0.09);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawInkWash(state, time) {
      if (state.inkPhase !== 'active') return;
      var a = 0.10 + 0.05 * Math.sin(time * 3.4);
      var g = ctx.createRadialGradient(W / 2, H / 2, H * 0.38, W / 2, H / 2, H * 0.8);
      g.addColorStop(0, 'rgba(50, 20, 66, 0)');
      g.addColorStop(1, 'rgba(50, 20, 66, ' + a.toFixed(3) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    function draw(state, engine, time) {
      if (!state.level) return;
      layout = computeLayout(state.level);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(background, 0, 0, W, H);

      var flash = state.gravityFlashTimer || 0;

      ctx.save();
      if (flash > 0) {
        var wobble = flash / 0.9;
        ctx.translate(Math.sin(time * 60) * 3 * wobble, Math.cos(time * 47) * 2.4 * wobble);
      }

      drawGravityWatermark(state, engine, time);
      drawTiles(state, engine);
      drawInkZones(state, time);
      drawSprings(state, time);
      drawCisterns(state, time);

      for (var i = 0; i < state.pumps.length; i += 1) {
        drawPump(state.pumps[i], state, time);
      }

      for (var p = 0; p < state.parcels.length; p += 1) {
        drawParcel(state.parcels[p], time);
      }

      drawParticles(state);
      drawMarginalia(state);
      drawInkWash(state, time);
      drawTitle(state);

      if (flash > 0) {
        ctx.fillStyle = 'rgba(255, 246, 214, ' + (0.22 * (flash / 0.9)).toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();
    }

    function getCellAt(px, py) {
      var cell = layout.cell;
      if (!cell) return null;
      var x = Math.floor((px - layout.ox) / cell);
      var y = Math.floor((py - layout.oy) / cell);
      if (x < 0 || y < 0 || x >= layout.cols || y >= layout.rows) return null;
      return { x: x, y: y };
    }

    function toLogical(clientX, clientY) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: ((clientX - rect.left) / rect.width) * W,
        y: ((clientY - rect.top) / rect.height) * H
      };
    }

    return {
      draw: draw,
      getCellAt: getCellAt,
      toLogical: toLogical,
      width: W,
      height: H
    };
  }

  root.ChronicleRenderer = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);
