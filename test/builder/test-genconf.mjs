#!/usr/bin/env node
/*
 * firmware-builder/index.html's genConf() — module-declaration smoke test
 * (PLAN-ext-fw-refactor.md phase 9, re-redesigned 2026-09-03).
 *
 * The builder has no test harness of its own (it's a single static HTML file
 * with an inline <script>, no build step, no DOM framework). This script:
 *   1. Syntax-checks the WHOLE file's inline script with `new Function(...)`
 *      (parses, never executes -- top-level code wires up `document.*`
 *      event listeners that don't exist outside a browser).
 *   2. Extracts just the pure, DOM-free slice (state/sideDevices/genConf and
 *      what they call) and runs genConf() against three hand-built `state`
 *      objects, asserting the four CONFIG_TORABO_SLOT_* / CENTRAL_SIDE lines
 *      it emits.
 *
 * Usage: node test/builder/test-genconf.mjs
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const BUILDER_HTML = join(HERE, '..', '..', 'firmware-builder', 'index.html');

let passed = 0, failed = 0;
const ok = (cond, what) => { if (cond) { passed++; console.log(`  ok   ${what}`); } else { failed++; console.log(`  FAIL ${what}`); } };
const eq = (got, want, what) => ok(got === want, `${what} (got ${JSON.stringify(got)}, want ${JSON.stringify(want)})`);

const html = readFileSync(BUILDER_HTML, 'utf8');
const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
if (!scriptMatch) { console.error('no <script> block found in firmware-builder/index.html'); process.exit(1); }
const fullScript = scriptMatch[1];

console.log('== builder: syntax check (new Function over the whole inline script) ==');
try {
  // eslint-disable-next-line no-new-func
  new Function(fullScript);
  ok(true, 'inline script parses with no SyntaxError');
} catch (e) {
  ok(false, `inline script parses with no SyntaxError -- ${e.message}`);
}

// ---------------------------------------------------------------------------
// Extract the DOM-free slice: `const state = {` ... end of `function genConf`.
// This span also drags in isPointing/sideDevices/peripheralPointing/buildModel/
// validate/TP_META/TP_SIDE/TP_CONN/TP_KIND/tpDeviceMeta -- buildModel/validate
// are defined but never called (they need the SNIP object this slice doesn't
// include), which is harmless since JS only errors on CALLING them, not on
// parsing/defining an unused function.
const sliceStart = fullScript.indexOf('const state = {');
const sliceEnd = fullScript.indexOf('function genWest(');
if (sliceStart < 0 || sliceEnd < 0) { console.error('could not locate the state..genConf slice; index.html structure changed'); process.exit(1); }
const slice = fullScript.slice(sliceStart, sliceEnd);

// Sandbox: run the slice plus a harness function that resets `state` per case
// and calls genConf({central: state.central}), returning the generated text.
const harness = new Function(
  'sides', 'central', 'features',
  `
  ${slice}
  state.central = central;
  Object.assign(state.sides.left, sides.left);
  Object.assign(state.sides.right, sides.right);
  if (features) Object.assign(state.features, features);
  return genConf({ central });
  `
);

function runCase(name, { central, sides, expect }) {
  console.log(`\n== builder case: ${name} ==`);
  const out = harness(sides, central, undefined);
  const lines = out.split('\n');
  const get = (key) => {
    const line = lines.find(l => l.startsWith(key + '='));
    return line ? line.slice(key.length + 1) : undefined;
  };
  eq(get('CONFIG_TORABO_CENTRAL_SIDE'), String(expect.central), 'CENTRAL_SIDE');
  eq(get('CONFIG_TORABO_SLOT_LEFT_STD'), String(expect.leftStd), 'SLOT_LEFT_STD');
  eq(get('CONFIG_TORABO_SLOT_LEFT_EXT'), String(expect.leftExt), 'SLOT_LEFT_EXT');
  eq(get('CONFIG_TORABO_SLOT_RIGHT_STD'), String(expect.rightStd), 'SLOT_RIGHT_STD');
  eq(get('CONFIG_TORABO_SLOT_RIGHT_EXT'), String(expect.rightExt), 'SLOT_RIGHT_EXT');
}

// ---- case 1: current real hardware (right central, right ball std, left
// encoder std, both sides extension pad) -- same fixture as
// test/wire/stubs/torabo_test_config_decl.h and torabo-studio's shared golden
// (MODULES caps word 0x2129). ----------------------------------------------
runCase('1) real hw: right-central, right-ball, left-encoder, both ext pad', {
  central: 'right',
  sides: {
    left:  { std: 'encoder', ext: 'led', extDev: 'pad' },
    right: { std: 'ball',    ext: 'led', extDev: 'pad' },
  },
  expect: { central: 2, leftStd: 9, leftExt: 2, rightStd: 1, rightExt: 2 },
});

// ---- case 2: double ball + both extension encoders (stress fixture, matches
// test/wire/stubs/torabo_test_config_decl2.h's double config). Note the ext
// BOARD field ('fpc'/'led') must be non-'none' for sideDevices() to report
// extDev at all -- 'fpc' (no LED) is used here since this fixture has no LED. --
runCase('2) double ball + both ext encoders', {
  central: 'left',
  sides: {
    left:  { std: 'ball', ext: 'fpc', extDev: 'encoder' },
    right: { std: 'ball', ext: 'led', extDev: 'encoder' },
  },
  expect: { central: 1, leftStd: 1, leftExt: 9, rightStd: 1, rightExt: 9 },
});

// ---- case 3: nothing at all (all four slots explicitly "none"). ----------
runCase('3) nothing populated', {
  central: 'right',
  sides: {
    left:  { std: 'none', ext: 'none', extDev: 'none' },
    right: { std: 'none', ext: 'none', extDev: 'none' },
  },
  expect: { central: 2, leftStd: 15, leftExt: 15, rightStd: 15, rightExt: 15 },
});

// ---------------------------------------------------------------------------
// USB トンネル blob 上限（docs/BACKLOG.md B-1）
//
// genConf() が CONFIG_ZMK_STUDIO_TORABO_TUNNEL_BLOB_MAX_SIZE を出すかどうかは
// 「有効な機能の READ 長の最大値 > 2048」で決まる。期待値をベタ書きすると FW 側の
// 定数を変えたときにテストだけ通ってしまうので、ここでも FW の式から計算する。
//
// 使うのは広いスライス（SHIELD..render）。validate() が buildModel() を呼び、
// buildModel() が SNIP を要るため、上の state..genConf スライスでは足りない。
// ---------------------------------------------------------------------------
const wideStart = fullScript.indexOf('const SHIELD = side =>');
const wideEnd = fullScript.indexOf('function render(){');
if (wideStart < 0 || wideEnd < 0) { console.error('could not locate the SHIELD..render slice; index.html structure changed'); process.exit(1); }
const wideSlice = fullScript.slice(wideStart, wideEnd);

const wideHarness = new Function('CFG', `
  ${wideSlice}
  state.central = CFG.central;
  Object.assign(state.features, CFG.features);
  Object.assign(state.sides.left,  CFG.sides.left);
  Object.assign(state.sides.right, CFG.sides.right);
  if (CFG.keyboardSize) state.keyboardSize = CFG.keyboardSize;
  const model = buildModel();
  return {
    conf: genConf(model), msgs: validate(model), est: tunnelBlobEstimate(),
    build: genBuildYaml(model), sides: model.sides, west: genWest(model),
    keys: layoutKeyCount(),
  };
`);

// FW 側の式（テスト内で独立に持つ = index.html の写し間違いを検出するため）。
//   features/trackpad/src/config_state.c  tp_wire_len_for()
//   features/trackpad/include/.../config.h  HDR 6 / DEV_HDR_V3 5 / LAYER_V2 38
const tpRead = (dev, layers) => 6 + dev * (5 + layers * 38);
const DM_READ_WIRE_LEN = 1964;             // features/macros/include/.../dmac.h
const BLOB_DEFAULT = 2048, BLOB_STEP = 512, BLOB_CEILING = 4096;
const KEYMAP_BASE = 10;                    // index.html の KEYMAP_BASE_LAYERS と同じ前提
const confLine = (conf) => conf.split('\n').find(l => l.startsWith('CONFIG_ZMK_STUDIO_TORABO_TUNNEL_BLOB_MAX_SIZE='));

function blobCase(name, { central, sides, features }) {
  console.log(`\n== builder blob case: ${name} ==`);
  const out = wideHarness({ central, sides, features });
  const layers = KEYMAP_BASE + (features.layers && features.layersN > 0 ? features.layersN : 0);
  const pads = ['left','right'].reduce((n,s)=>{
    const sd = sides[s]; const ext = sd.ext === 'none' ? 'none' : sd.extDev;
    return n + (sd.std === 'pad' ? 1 : 0) + (ext === 'pad' ? 1 : 0);
  }, 0);
  const dev = pads === 0 ? 0 : Math.min(4, Math.max(2, pads));
  const tp = (features.trackpadlive && dev > 0) ? tpRead(dev, layers) : 0;
  const want = Math.max(tp, features.macros ? DM_READ_WIRE_LEN : 0);
  eq(out.est.max, want, `見積り最大 = max(tp ${tp}, macros ${features.macros ? DM_READ_WIRE_LEN : 0})`);
  const line = confLine(out.conf);
  if (want <= BLOB_DEFAULT) {
    ok(line === undefined, `${want} B <= ${BLOB_DEFAULT} なので BLOB_MAX_SIZE は出ない`);
  } else {
    const rounded = Math.ceil(want / BLOB_STEP) * BLOB_STEP;
    eq(line, `CONFIG_ZMK_STUDIO_TORABO_TUNNEL_BLOB_MAX_SIZE=${rounded}`, `${want} B > ${BLOB_DEFAULT} なので 512B 単位で切り上げて出る`);
    ok(out.conf.includes('# USB トンネルの blob 上限'), '理由コメントが1行付く');
  }
  const err = out.msgs.find(m => m.k === 'err' && m.t.includes('blob 見積り'));
  eq(err !== undefined, want > BLOB_CEILING, `validate の上限エラー（天井 ${BLOB_CEILING} B）`);
  return out;
}

// (a) パッド1台（central 拡張のみ）・予約10 -> wire は既定の2台ぶんで 1536B、
//     マクロ 1964B が最大 -> 2048 以内なので出ない。
blobCase('a) パッド1台・予約10 -> 出ない', {
  central: 'right',
  sides: { left: { std:'none', ext:'none', extDev:'none' }, right: { std:'ball', ext:'led', extDev:'pad' } },
  features: { trackball:true, macros:true, combos:true, layers:true, layersN:10, trackpadlive:true, liveFeed:true },
});

// (b) パッド2台（左右とも拡張パッド＝ユーザーの実機構成）・予約10。
//     出る/出ないは上の式が決める（現状 tp=1536 < macros=1964 <= 2048 なので出ない）。
blobCase('b) パッド2台（左右拡張）・予約10', {
  central: 'right',
  sides: { left: { std:'encoder', ext:'led', extDev:'pad' }, right: { std:'ball', ext:'led', extDev:'pad' } },
  features: { trackball:true, macros:true, combos:true, layers:true, layersN:10, trackpadlive:true, liveFeed:true },
});

// (b') パッド4台（両サイドの標準＋拡張）・予約10 -> tp = 6+4*(5+20*38) = 3066 -> 3072 が出る。
blobCase("b') パッド4台・予約10 -> 3072 が出る", {
  central: 'right',
  sides: { left: { std:'pad', ext:'led', extDev:'pad' }, right: { std:'pad', ext:'led', extDev:'pad' } },
  features: { trackball:true, macros:true, combos:true, layers:true, layersN:10, trackpadlive:true, liveFeed:true },
});

// (c) 上限超え。UI の予約レイヤー上限は 10 枚なので、そこを踏み越えた state を直接渡して
//     天井（4096B）のガードが効くことを見る。
blobCase('c) パッド4台・予約100 -> validate error', {
  central: 'right',
  sides: { left: { std:'pad', ext:'led', extDev:'pad' }, right: { std:'pad', ext:'led', extDev:'pad' } },
  features: { trackball:true, macros:true, combos:true, layers:true, layersN:100, trackpadlive:true, liveFeed:true },
});

// トラックパッド ライブ設定を切ったら、パッドが何台あっても tp は勘定に入らない。
blobCase('d) パッド4台・トラックパッド ライブ設定OFF -> 出ない', {
  central: 'right',
  sides: { left: { std:'pad', ext:'led', extDev:'pad' }, right: { std:'pad', ext:'led', extDev:'pad' } },
  features: { trackball:true, macros:true, combos:true, layers:true, layersN:10, trackpadlive:false, liveFeed:true },
});

// ---------------------------------------------------------------------------
// cmake-args is a CMake LIST, not a command line
//
// DTS_EXTRA_CPPFLAGS reaches the DTS preprocessor through
// zephyr/cmake/modules/dts.cmake, which splices it one element per cpp argument.
// Joined with spaces the whole value is a SINGLE argument, so only the first -D
// takes effect and the rest land inside its value -- a build that succeeds and
// quietly yields the wrong devicetree. So the SEPARATOR is asserted here, not
// just the presence of the flag. The double quotes must stay: the value reaches
// cmake through a shell, which is what strips them.
// ---------------------------------------------------------------------------
const CMAKE_ARGS_SIDES = {
  left:  { std: 'encoder', ext: 'none', extDev: 'none' },
  right: { std: 'ball',    ext: 'none', extDev: 'none' },
};
{
  console.log(`\n== builder case: cmake-args is a ;-separated CMake list ==`);
  const out = wideHarness({
    central: 'right', sides: CMAKE_ARGS_SIDES,
    features: { trackball:true, macros:true, combos:true, layers:true, layersN:10, trackpadlive:false, liveFeed:true },
  });
  const lines = out.build.split('\n').map(l => l.trim()).filter(l => l.startsWith('cmake-args:'));
  ok(lines.length > 0, 'build.yaml carries a cmake-args line');
  for (const line of lines) {
    const m = /^cmake-args: -DDTS_EXTRA_CPPFLAGS="([^"]*)"$/.exec(line);
    ok(m !== null, `cmake-args is -DDTS_EXTRA_CPPFLAGS="..." (got ${JSON.stringify(line)})`);
    const value = m ? m[1] : '';
    const parts = value.split(';');
    ok(!value.includes(' '), `;-separated, no spaces (got ${JSON.stringify(value)})`);
    ok(parts.every(x => x.startsWith('-D')), `every element is its own -D (got ${JSON.stringify(parts)})`);
    ok(parts.includes('-DTORABO_RESERVED_LAYERS=10'), 'the reserved-layer count is its own element');
  }

  // Nothing to declare -> no cmake-args line at all, rather than an empty one.
  const bare = wideHarness({
    central: 'right', sides: CMAKE_ARGS_SIDES,
    features: { trackball:true, macros:true, combos:true, layers:false, layersN:0, trackpadlive:false, liveFeed:true },
  });
  ok(!bare.build.includes('cmake-args:'), 'no flags -> no cmake-args line');
}

// ---------------------------------------------------------------------------
// Extension power rail (torabo-ext-rail) — the LED's anode supply
//
// The 3-colour LED's common anode is fed from that half's extension rail
// P0.24 (/POW). A half with an ext TRACKPAD gets the rail for free: the pad's
// driver claims the same pin as its power-gpios (which is why such a half lights
// even with the FFC unplugged). A half with an ext ENCODER (mechanical, no POW)
// or with no ext device at all has nobody raising it, and its LED stays dark
// (hardware, 2026-09-08). So the builder emits torabo-ext-rail for a half whose
// extension BOARD is 'led' AND whose extension DEVICE is not a pad -- and must
// NOT emit it next to a pad, where the hog would fight the pad driver for P0.24.
//
// `state.sides[x].ext` is the BOARD (none|fpc|led); `sideDevices(x).ext` is the
// DEVICE (none|pad|encoder). The cases below turn each of those knobs alone.
// ---------------------------------------------------------------------------
const FEATURES_PLAIN = { trackball:true, macros:true, combos:true, layers:true, layersN:10, trackpadlive:false, liveFeed:true };
const RAIL = 'torabo-ext-rail';

function railCase(name, { central, sides, features, want }) {
  console.log(`\n== ext-rail case: ${name} ==`);
  const out = wideHarness({ central, sides, features: features || FEATURES_PLAIN });
  for (const [side, expected] of Object.entries(want)) {
    const has = out.sides[side].includes(RAIL);
    ok(has === expected, `${side}: ${expected ? 'has' : 'NO'} ${RAIL} (got ${has})`);
  }
  return out;
}

// (a) the build that exposed this: right central = standard trackball + ext
//     ENCODER + LED board. Nothing else raises P0.24, so the hog is what lights it.
{
  const out = railCase('a) central: LED board + ext encoder -> rail', {
    central: 'right',
    sides: { left: { std:'none', ext:'none', extDev:'none' },
             right:{ std:'ball', ext:'led',  extDev:'encoder' } },
    want: { right: true, left: false },
  });
  ok(out.sides.right.includes('torabo-led-live'), 'right: torabo-led-live is still there');
  ok(out.sides.right.includes('input-encoder-ext'), 'right: input-encoder-ext is still there');
}

// (b) same LED board, but the ext device is a PAD: the pad's power-gpios already
//     owns P0.24, so a hog there would collide. Must not be emitted.
{
  const out = railCase('b) central: LED board + ext pad -> NO rail (pad owns P0.24)', {
    central: 'right',
    sides: { left: { std:'none', ext:'none', extDev:'none' },
             right:{ std:'ball', ext:'led',  extDev:'pad' } },
    want: { right: false, left: false },
  });
  ok(out.sides.right.includes('input-trackpad-ext'), 'right: input-trackpad-ext raises the rail instead');
}

// (c) an extender with no LED on it (board = fpc): nothing to light, no rail.
railCase('c) central: plain fpc extender + ext encoder -> NO rail', {
  central: 'right',
  sides: { left: { std:'none', ext:'none', extDev:'none' },
           right:{ std:'ball', ext:'fpc',  extDev:'encoder' } },
  want: { right: false, left: false },
});

// (d) LED board with NO ext device (passthrough / LED-only, PATTERN-MATRIX rule 4):
//     still nobody raising the rail, so it still needs the hog.
railCase('d) central: LED board + no ext device -> rail', {
  central: 'right',
  sides: { left: { std:'none', ext:'none', extDev:'none' },
           right:{ std:'ball', ext:'led',  extDev:'none' } },
  want: { right: true, left: false },
});

// (e) the rule is PER HALF, and the peripheral list is built separately: an
//     LED+encoder peripheral needs the hog while the central without an LED board
//     does not -- even though the central is the half holding the rule table.
{
  const out = railCase('e) peripheral: LED board + ext encoder -> rail on that half only', {
    central: 'right',
    sides: { left: { std:'none', ext:'led',  extDev:'encoder' },
             right:{ std:'ball', ext:'none', extDev:'none' } },
    want: { left: true, right: false },
  });
  ok(out.sides.left.includes('torabo-led-ext-periph'), 'left: torabo-led-ext-periph is still there');
  ok(out.sides.right.includes('torabo-led-live'), 'right: central still holds the rule table');
}
railCase('f) peripheral: LED board + ext pad -> NO rail', {
  central: 'right',
  sides: { left: { std:'none', ext:'led',  extDev:'pad' },
           right:{ std:'ball', ext:'none', extDev:'none' } },
  want: { left: false, right: false },
});


// ---------------------------------------------------------------------------
// 4-direction switch (sekigon's official kscan-4-direction-switch module)
//
// The one module that is NOT purely descriptive: it takes a half's STANDARD
// connector (P0.19/18/16/20) and adds a 5-key matrix row 5, so BOTH halves'
// physical layouts grow (L 66 -> 71 / M 52 -> 57 / S 44 -> 49). The half that
// has it gets the full `kscan-4-direction-switch` snippet (kscan1 + composite +
// layout); the other half gets `kscan-4-direction-switch-central` (layout only
// -- despite the upstream name it means "the other half", not "the central").
//
// Both snippets live in the CONFIG repo (sekigon's GPL-3.0 originals), not in
// ext_FW (MIT) -- the builder only names them, and genWest() adds the driver.
// ---------------------------------------------------------------------------
const SW4_FEATURES = { trackball:true, macros:true, combos:true, layers:true, layersN:10, trackpadlive:false, liveFeed:true };
const SW4 = 'kscan-4-direction-switch';
const SW4_LAYOUT = 'kscan-4-direction-switch-central';
const rlKeys = (build) => { const m = /-DTORABO_RL_KEYS=(\d+)/.exec(build); return m ? Number(m[1]) : undefined; };
const confGet = (conf, key) => { const l = conf.split('\n').find(x => x.startsWith(key + '=')); return l ? l.slice(key.length + 1) : undefined; };

// (a) the headline configuration: 4-direction on the LEFT peripheral, trackball
//     on the RIGHT central. Left gets the driver snippet, right gets the
//     layout-only one, and both entries carry RL_KEYS=71 (L + 5).
{
  console.log(`\n== 4-direction case: a) left periph switch4 + right central ball (L) ==`);
  const out = wideHarness({
    central: 'right',
    sides: { left:  { std:'switch4', ext:'led',  extDev:'pad' },
             right: { std:'ball',    ext:'none', extDev:'none' } },
    features: SW4_FEATURES,
  });
  ok(out.sides.left.includes(SW4), `left: has ${SW4}`);
  ok(!out.sides.left.includes(SW4_LAYOUT), `left: does NOT also have ${SW4_LAYOUT}`);
  ok(out.sides.right.includes(SW4_LAYOUT), `right: has ${SW4_LAYOUT}`);
  ok(!out.sides.right.includes(SW4), 'right: does NOT have the kscan snippet');
  ok(out.sides.left.indexOf(SW4) < out.sides.left.indexOf('input-trackpad-ext-split'),
     'left: the 4-direction snippet precedes the ext_FW input snippets');
  eq(out.keys, 71, 'L + 4-direction = 71 keys');
  eq(rlKeys(out.build), 71, 'build.yaml carries -DTORABO_RL_KEYS=71');
  eq(confGet(out.conf, 'CONFIG_TORABO_SLOT_LEFT_STD'), '3', 'SLOT_LEFT_STD = 3 (TORABO_CAPS_SLOT_SWITCH4)');
  eq(confGet(out.conf, 'CONFIG_TORABO_SLOT_RIGHT_STD'), '1', 'SLOT_RIGHT_STD = 1 (ball)');
  ok(out.west.includes('- name: zmk-driver-kscan-4-direction-switch'), 'west.yml names the kscan driver');
  ok(!out.msgs.some(m => m.k === 'err'), 'no error for a single 4-direction switch');
}

// (b) the mirror: 4-direction on the CENTRAL half. The *peripheral* is then the
//     one getting the layout-only snippet, which the upstream name does not say.
{
  console.log(`\n== 4-direction case: b) switch4 on the central half ==`);
  const out = wideHarness({
    central: 'right',
    sides: { left:  { std:'none',    ext:'none', extDev:'none' },
             right: { std:'switch4', ext:'none', extDev:'none' } },
    features: SW4_FEATURES,
  });
  ok(out.sides.right.includes(SW4), `right (central): has ${SW4}`);
  ok(out.sides.left.includes(SW4_LAYOUT), `left (peripheral): has ${SW4_LAYOUT}`);
  eq(confGet(out.conf, 'CONFIG_TORABO_SLOT_RIGHT_STD'), '3', 'SLOT_RIGHT_STD = 3');
  eq(confGet(out.conf, 'CONFIG_TORABO_SLOT_LEFT_STD'), '15', 'SLOT_LEFT_STD = 15 (none)');
}

// (c) size drives the key count on its own -- an M board without a 4-direction
//     switch must NOT keep emitting the old hard-coded 66.
{
  console.log(`\n== 4-direction case: c) size M / S without the switch ==`);
  const mk = (keyboardSize, std) => wideHarness({
    central: 'right', keyboardSize,
    sides: { left: { std, ext:'none', extDev:'none' }, right: { std:'ball', ext:'none', extDev:'none' } },
    features: SW4_FEATURES,
  });
  eq(rlKeys(mk('m','none').build), 52, 'M, no switch -> 52');
  eq(rlKeys(mk('m','switch4').build), 57, 'M + switch -> 57');
  eq(rlKeys(mk('s','none').build), 44, 'S, no switch -> 44');
  eq(rlKeys(mk('s','switch4').build), 49, 'S + switch -> 49');
  eq(rlKeys(mk('l','none').build), 66, 'L, no switch -> 66 (the historical default)');
}

// (d) two switches cannot coexist: there is exactly one matrix row 5.
{
  console.log(`\n== 4-direction case: d) one per keyboard ==`);
  const out = wideHarness({
    central: 'right',
    sides: { left:  { std:'switch4', ext:'none', extDev:'none' },
             right: { std:'switch4', ext:'none', extDev:'none' } },
    features: SW4_FEATURES,
  });
  ok(out.msgs.some(m => m.k === 'err' && m.t.includes('4方向スイッチ')), 'two 4-direction switches -> error');
}

// (e) no switch anywhere -> neither snippet, and no driver line in west.yml.
{
  console.log(`\n== 4-direction case: e) absent -> nothing leaks in ==`);
  const out = wideHarness({
    central: 'right',
    sides: { left: { std:'encoder', ext:'led', extDev:'pad' }, right: { std:'ball', ext:'led', extDev:'pad' } },
    features: SW4_FEATURES,
  });
  ok(!out.sides.left.includes(SW4) && !out.sides.left.includes(SW4_LAYOUT), 'left: no 4-direction snippet');
  ok(!out.sides.right.includes(SW4) && !out.sides.right.includes(SW4_LAYOUT), 'right: no 4-direction snippet');
  ok(!out.west.includes('kscan-4-direction-switch'), 'west.yml says nothing about the kscan driver');
}

console.log(`\n---------------------------------------------`);
console.log(`passed: ${passed}   failed: ${failed}`);
process.exit(failed ? 1 : 0);
