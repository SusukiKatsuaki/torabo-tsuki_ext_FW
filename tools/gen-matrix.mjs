#!/usr/bin/env node
/*
 * tools/gen-matrix.mjs — turn firmware-builder/index.html into build-test lines.
 *
 * The builder is a single static HTML file with an inline <script>; this script
 * pulls out the DOM-free slice (SHIELD .. render) the same way
 * test/builder/test-genconf.mjs does, runs buildModel()/genBuildYaml() over a
 * table of hardware configurations, and prints one line per firmware:
 *
 *     name | shield | snippets | cppflags
 *
 * which is exactly what `test/build-test.sh --configs <file>` consumes.
 *
 * Usage:
 *   node tools/gen-matrix.mjs                 # the 12 representative configs (24 builds)
 *   node tools/gen-matrix.mjs --list          # just print the config names
 *
 * The representative set is one row per PATTERN-MATRIX group (§4 Group 1-12)
 * plus the two hardware builds the project actually flashes.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const BUILDER_HTML = join(HERE, '..', 'firmware-builder', 'index.html');

const html = readFileSync(BUILDER_HTML, 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const wideStart = script.indexOf('const SHIELD = side =>');
const wideEnd = script.indexOf('function render(){');
if (wideStart < 0 || wideEnd < 0) { console.error('index.html structure changed'); process.exit(1); }
const slice = script.slice(wideStart, wideEnd);

export const harness = new Function('CFG', `
  ${slice}
  state.central = CFG.central;
  if (CFG.configRepo) state.configRepo = CFG.configRepo;
  if (CFG.keyboardSize) state.keyboardSize = CFG.keyboardSize;
  Object.assign(state.features, CFG.features || {});
  Object.assign(state.sides.left,  CFG.sides.left);
  Object.assign(state.sides.right, CFG.sides.right);
  const model = buildModel();
  return {
    sides: model.sides, plan: model.plan, msgs: validate(model),
    build: genBuildYaml(model), conf: genConf(model), west: genWest(model),
    defines: { left: slotDefines('left', model.plan), right: slotDefines('right', model.plan) },
    keys: layoutKeyCount(), central: model.central, periph: model.periph,
  };
`);

const F_DEFAULT = { trackball:true, macros:true, combos:true, layers:true, layersN:10, trackpadlive:false, liveFeed:true };
const F_TP      = { ...F_DEFAULT, trackpadlive:true };
const side = (std, ext, extDev) => ({ std, ext, extDev });

/* One config per PATTERN-MATRIX group (central = right throughout), i.e. one
 * row of each `left = X/Y` family, chosen to also exercise every consolidated
 * snippet at least once. `dial` needs the config repo's feat branch and is
 * therefore not in the docker set (there is no snippet to build against on
 * master). */
export const CONFIGS = [
  { name:'g01-bare',        central:'right', sides:{ left: side('none','none','none'),  right: side('ball','none','none') } },
  { name:'g02-pExtPad',     central:'right', sides:{ left: side('none','fpc','pad'),    right: side('ball','none','none') }, features:F_TP },
  { name:'g03-pExtEnc',     central:'right', sides:{ left: side('none','fpc','encoder'),right: side('ball','none','none') } },
  { name:'g04-pBall',       central:'right', sides:{ left: side('ball','none','none'),  right: side('pad','none','none') } },
  { name:'g05-pBallExtEnc', central:'right', sides:{ left: side('ball','fpc','encoder'),right: side('ball','none','none') } },
  { name:'g06-cExtPadLive', central:'right', sides:{ left: side('pad','none','none'),   right: side('ball','led','pad') },  features:F_TP },
  { name:'g07-pStdEnc',     central:'right', sides:{ left: side('encoder','none','none'),right:side('ball','none','none') } },
  { name:'g08-pEncExtPad',  central:'right', sides:{ left: side('encoder','fpc','pad'), right: side('ball','none','none') }, features:F_TP },
  { name:'g09-cExtEnc',     central:'right', sides:{ left: side('none','none','none'),  right: side('ball','led','encoder') } },
  { name:'g10-ledBoth',     central:'right', sides:{ left: side('pad','led','none'),    right: side('ball','led','none') } },
  { name:'g11-sw4Periph',   central:'right', configRepo:'feat', sides:{ left: side('switch4','none','none'), right: side('ball','none','none') } },
  { name:'g12-centralLeft', central:'left',  sides:{ left: side('ball','led','pad'),    right: side('encoder','none','none') }, features:F_TP },
  /* 「ダブルボール＋ダブル拡張パッド」（ユーザー決定 2026-09-20）: peripheral の半身に
   * ボール(標準FFC, reg0) ＋ 拡張パッド(reg1) の2台。central の受け口は
   * input-split-listener(reg0, config リポ) ＋ torabo-split-recv(reg1, ext_FW)。
   * ライブ設定 ON/OFF の2本を出す: OFF 版は旧 reg1 双子 snippet と devicetree を
   * 1:1 で突き合わせるための対照（旧方式には reg1 のライブ設定が存在しなかった）。 */
  { name:'g13-dblBallDblPad', central:'right', sides:{ left: side('ball','led','pad'), right: side('ball','led','pad') }, features:F_TP },
  { name:'g13x-dblNoLive',    central:'right', sides:{ left: side('ball','led','pad'), right: side('ball','led','pad') } },
  /* the real hardware: what tako-custom's build.yaml describes */
  { name:'hw-tako',         central:'right', sides:{ left: side('encoder','led','pad'), right: side('ball','led','pad') },  features:F_TP },
];

function lines(cfg){
  const out = harness({ features:F_DEFAULT, ...cfg, features: cfg.features || F_DEFAULT });
  const errs = out.msgs.filter(m => m.k === 'err');
  if (errs.length) console.error(`# !! ${cfg.name}: ${errs.map(e=>e.t).join(' / ')}`);
  // parse genBuildYaml directly: it is the authoritative text users paste
  const blocks = out.build.split(/\n(?=  - board:)/).filter(b => b.includes('shield: torabo_tsuki_lp_'));
  return blocks.map(b => {
    const shield = /shield: (\S+)/.exec(b)[1];
    const snips = /snippet: "([^"]*)"/.exec(b)[1];
    const fm = /cmake-args: -DDTS_EXTRA_CPPFLAGS="([^"]*)"/.exec(b);
    const s = shield.endsWith('left') ? 'left' : 'right';
    const role = s === out.central ? 'c' : 'p';
    return `${cfg.name}-${role}${s[0]} | ${shield} | ${snips} | ${fm ? fm[1] : ''}`;
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--list')) {
    for (const c of CONFIGS) console.log(c.name);
  } else {
    console.log('# generated by tools/gen-matrix.mjs — name | shield | snippets | cppflags');
    for (const c of CONFIGS) for (const l of lines(c)) console.log(l);
  }
}
