'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function attrValues(source, attr) {
  const out = [];
  const re = new RegExp(attr + '="([^"]+)"', 'g');
  let m;
  while ((m = re.exec(source))) out.push(m[1]);
  return out;
}

const htmlIds = attrValues(html, 'id');

test('the document is a self-contained desktop/mobile stage', () => {
  assert.match(html, /<!DOCTYPE html>/i);
  assert.match(html, /<meta charset="utf-8"/i);
  assert.match(html, /name="viewport"/);
  assert.match(html, /<canvas[^>]+id="game-canvas"/);
  assert.match(html, /id="stage-modal"/);
  assert.match(html, /id="hud-score"/);
  assert.match(html, /id="guidance-text"/);
});

test('all stylesheets and scripts referenced by the page exist', () => {
  const cssRefs = attrValues(html, 'href').filter((h) => !/^https?:/.test(h));
  const scriptRefs = attrValues(html, 'src');

  assert.ok(cssRefs.some((h) => h === 'css/theme.css'));
  assert.ok(cssRefs.some((h) => h === 'css/hud.css'));
  assert.ok(cssRefs.some((h) => h === 'css/responsive.css'));

  for (const ref of cssRefs.concat(scriptRefs)) {
    assert.ok(fs.existsSync(path.join(ROOT, ref)), 'missing asset: ' + ref);
  }
});

test('scripts load in dependency order and are deferred', () => {
  const scripts = attrValues(html, 'src').filter((s) => s.endsWith('.js'));
  const expected = [
    'js/levels.js',
    'js/audio.js',
    'js/engine.js',
    'js/renderer.js',
    'js/input.js',
    'js/ui.js',
    'js/main.js'
  ];
  assert.deepEqual(scripts, expected);

  const tags = html.match(/<script[^>]+src="js\/[^"]+"[^>]*>/g) || [];
  assert.equal(tags.length, expected.length);
  for (const tag of tags) assert.match(tag, /\bdefer\b/);
});

test('every element id used by the UI layer exists exactly once', () => {
  const used = new Set();
  for (const file of ['js/ui.js', 'js/main.js']) {
    const source = read(file);
    for (const m of source.matchAll(/byId\('([^']+)'\)/g)) used.add(m[1]);
    for (const m of source.matchAll(/getElementById\('([^']+)'\)/g)) used.add(m[1]);
  }
  assert.ok(used.size >= 30, 'UI should bind a full HUD');

  for (const id of used) {
    const hits = htmlIds.filter((h) => h === id);
    assert.equal(hits.length, 1, 'id "' + id + '" must exist exactly once');
  }
});

test('no duplicate ids in the document', () => {
  assert.equal(new Set(htmlIds).size, htmlIds.length);
});

test('the HUD exposes every value the render loop writes', () => {
  for (const id of [
    'hud-score',
    'hud-timer',
    'hud-action-total',
    'hud-shift-countdown',
    'hud-gravity-dir',
    'hud-gravity-warning',
    'hud-cistern-list',
    'hud-ink-fill',
    'hud-ink-pct',
    'ink-progressbar',
    'hud-ink-cycle-badge',
    'selected-pump-badge',
    'pump-barrel-status',
    'btn-activate-label',
    'stage-toast'
  ]) {
    assert.equal(htmlIds.filter((h) => h === id).length, 1, id);
  }
});

test('favicons and the codex identity are wired up', () => {
  assert.match(html, /rel="icon"[^>]+favicon\.svg/);
  assert.match(html, /favicon\.ico/);
  assert.ok(fs.existsSync(path.join(ROOT, 'favicon.svg')));
  assert.ok(fs.existsSync(path.join(ROOT, 'favicon.ico')));
  assert.match(html, /Chronicle Archimedes/);
  assert.match(html, /CODEX G0954/i);
});

test('every module exports the browser global and the CommonJS API', () => {
  for (const [file, global] of [
    ['js/levels.js', 'ChronicleLevels'],
    ['js/audio.js', 'ChronicleAudio'],
    ['js/engine.js', 'ChronicleEngine'],
    ['js/renderer.js', 'ChronicleRenderer'],
    ['js/input.js', 'ChronicleInput'],
    ['js/ui.js', 'ChronicleUI']
  ]) {
    const source = read(file);
    assert.match(source, new RegExp(global), file + ' global');
  }
  assert.match(read('js/main.js'), /ChronicleGame/);
});
