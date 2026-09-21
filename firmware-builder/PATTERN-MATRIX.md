# torabo-tsuki Hardware-Configuration Pattern Space — Firmware-Builder Spec

> 作成: 2026-07-11（Fable モデルで全空間を整理 → Opus レビュー済み）／
> 更新: 2026-08-29（§5 のバックログ4件がすべて実装済みになったため、`*` = MISSING 表記を解消）／
> 2026-09-19（§6 に 4方向スイッチを追加。§1〜§5 の 144 構成の外側の 5 個目の標準モジュール）／
> 2026-09-19（スニペット統合: 役割ごとの snippet 名を廃し、1本の snippet ＋ `-DTORABO_*` define に
> 置き換えた。**構成の数と分類は変えていない** — 変わったのは「どう書くか」だけ。§0 のトークン表に
> defines 列を足したので、§4 の 144 行はそのまま読める。§7 に公式ダイヤルを追加）／
> 2026-09-20（reg=1 の受け口を**統合方式で復活**: 新 snippet `torabo-split-recv` ＋
> `-DTORABO_SPLIT_RECV_REGS=2`。Group 5 / Group 8 の 24 構成が戻り、**再び 144/144**）。
> ビルダー UI のバリデーション＋buildability ロジックの **実装 source-of-truth**。
>
> **現状: 144 構成すべてが BUILDABLE-NOW です。** 以下の表に残る `MISSING` / `*` 付きトークン・
> `ENC` / `PEXT` / `REG1` の tier 列は、**当時の実装状況の記録**として残してあります
> （`index.html` の `MISSING_LABEL` は空で、ビルド不可バッジはどの構成でも出ません）。
> ただし **ビルドできる＝実機検証済みではありません** — 多くの構成は未実機検証です。

Authoritative enumeration of every valid hardware configuration for the torabo-tsuki split keyboard (ZMK, nRF52840 "bmp_boost"), the snippet composition each requires, and the missing-firmware backlog.

---

## 0. Conventions & legend

**Device codes:** `—` none · `B` trackball · `P` mini trackpad · `E` rotary encoder (EC11)
**Snippet tokens** — かつて `*` を付けていたものも **すべて実装済み**（2026-08 時点）。`*` は
以下の表・tier 列に歴史的記録として残っています。

**2026-09-19 のスニペット統合以降、トークンは「snippet 名」ではなく「snippet ＋ define」を指します。**
下の表の defines 列が、そのトークンが `build.yaml` の `cmake-args:` に足す `-D` です
（区切りは **セミコロン**。`-DDTS_EXTRA_CPPFLAGS="-DA=1;-DB=2"`）。

| Token | Snippet | defines | Status |
|---|---|---|---|
| `base` | `studio-rpc-usb-uart` + `split-central` (central side, always) | — | EXISTING |
| `tb` | `input-trackball` | — | EXISTING |
| `tpS` | `input-trackpad-mini` | — | EXISTING |
| `tpX` | `input-trackpad-ext` (central; listener built in) | `-DTORABO_PAD_EXT_ROLE=1;-DTORABO_PAD_EXT_REG=0;-DTORABO_PAD_EXT_KIND=1` | EXISTING |
| `lst` | `input-listener` (central-local pointing device) | — | EXISTING |
| `spl0` | `input-split` (hardcoded reg=<0>) | — | EXISTING |
| `rcv0` | `input-split-listener` (hardcoded reg=<0>) | — | EXISTING |
| `tpXspl` | `input-trackpad-ext`（peripheral 側。listener を持たず `zmk,input-split` で central へ転送。central は `rcv0` で受ける）| `-DTORABO_PAD_EXT_ROLE=2;-DTORABO_PAD_EXT_REG=0;-DTORABO_PAD_EXT_KIND=1` | EXISTING（実機検証済 2026-09-05）|
| `tpXdiy` | `input-trackpad-ext`（自作 00ref/v2 パッド。init blob だけ差し替え）| 上記 ＋ `-DTORABO_PAD_EXT_KIND=2` | EXISTING（現状 blob は公式と同値＝no-op）|
| `spl1` | `input-trackpad-ext`（peripheral 側・2台目。旧 `input-trackpad-ext-split-reg1`）| `-DTORABO_PAD_EXT_ROLE=2;-DTORABO_PAD_EXT_REG=1;-DTORABO_PAD_EXT_KIND=1` | EXISTING（2026-09-20 統合方式で復活・未実機検証）|
| `rcv1` | `torabo-split-recv`（central 受け口・reg 1。旧 `input-split-listener-reg1`）。⚠ 同じ半身に `input-split` が2本ある構成は fork zmk（tak-2025/dev、52fe6d1 以降）が必須 | `-DTORABO_SPLIT_RECV_REGS=2` | EXISTING（2026-09-20 新規・未実機検証）|
| `encS` | `input-encoder`（標準FFC の EC11。central 自身に載るならローカル、peripheral に載るなら central 側に受け口ビットを立てる）| 物理側 `-DTORABO_ENC_SLOTS=1` ／ central 受け口 `=4` | EXISTING（実機検証済 2026-09-06）|
| `encX` | `input-encoder`（拡張FPC の EC11。同じ snippet、ビットが違うだけ）| 物理側 `-DTORABO_ENC_SLOTS=2` ／ central 受け口 `=8` | EXISTING（実機検証済 2026-09-06）|
| `encRecv` / `encXRecv` | 旧 `input-encoder-recv` / `-ext-recv`。**`encS` / `encX` に吸収**（デバイスは `status=disabled`、`sensors` だけ okay にして keymap-sensors の LEN と sensor_index を central に確保する）| `-DTORABO_ENC_SLOTS=4`（標準）/ `=8`（拡張）。標準＋拡張の両方なら `=12` の1本 | EXISTING |
| `btn` | `torabo-rot-btn` — 回転デバイスの押しSW。**`kscan-gpio-direct` ではなく input 経路**（キー位置を消費しないので transform / keymap は無改造）。旧 6 本（`torabo-encoder-btn-local` / `-local-ext` / `-split` / `-split-ext` / `-recv` / `-recv-ext`）を 1 本に統合 | central 直付け `-DTORABO_ROT_BTN_STD=1`(P0.19) / `_EXT=1`(P0.29) ／ peripheral `=2`（split reg 2 / 3）／ central 受け口 `-DTORABO_ROT_BTN_PSTD=1` / `_PEXT=1`。使わないスロットも `=0` で必ず出す | EXISTING（実機検証済 2026-09-06）|
| `tpLive` | `torabo-trackpad-live` — トラックパッドのライブ設定。旧 `torabo-trackpad-live-ext` / `-split` を 1 本に統合。listener を張り替えるので `tpX` / `rcv0` / `rcv1` より**後**に置く | ビットマスク `-DTORABO_TP_LIVE=1`（central の拡張パッド・device 1）/ `2`（split reg0・device 0。reg0 がボールなら立てない）/ `4`（split reg1・device 2）。例: 両パッド `=3`、ダブルボール＋ダブル拡張パッド `=5` | EXISTING |
| `encLive` | `torabo-encoder-live` — 回転のライブ設定（central のみ）。`encS`/`encX` の静的 `sensor-bindings` をルーター behavior に差し替える | — | EXISTING |
| `LED` | `torabo-led-live` (central; rule table + GATT, drives both sides) ＋ `torabo-led-ext-periph` (peripheral display side) | — | EXISTING |
| `extRail` | `torabo-ext-rail` — gpio-hog that drives the extension power rail **P0.24 (/POW)** high, which is where the LED's common anode is fed from. Needed only on a half whose extension device is NOT a pad (a pad's driver raises the same pin via `power-gpios`; a hog there would collide) | — | **EXISTING**（2026-09-08 実装）|
| `dial` / `dialSplit` | `input-hires-dial` / `split-input-hires-dial` — 公式の高分解能ダイヤル。**config リポジトリの `feat/input-hires-dial` ブランチ側の snippet**（ext_FW には同梱しない）。§7 | — | EXISTING（config リポ側）|

**Tier codes:** `BN` = BUILDABLE-NOW · `ENC` = needs-encoder-FW · `PEXT` = needs-peripheral-extension-FW · `REG1` = needs-reg1-twin. Tiers combine (`ENC+PEXT` etc.).
**⚠ 2026-08-29 現在、`ENC` / `PEXT` / `REG1` の依存はすべて実装済みで、実効的には全 144 構成が `BN` です。** 以下の tier 列は当時の記録です。
**Dep codes:** `E-std` = `encS*`+`btn*` · `E-ext` = `encX*`+`btn*` · `X-split` = `tpXspl*` (+ central receive wiring) · `reg1` = `spl1*`+`rcv1*`.

**Symmetry:** all tables below fix **central = RIGHT, peripheral = LEFT**. The `central = LEFT` case is the identical table with the left/right columns swapped; the builder should canonicalize to (centralSide, peripheralSide) before lookup.

---

## 1. Slot model & valid per-side device sets

### 1.1 Per-side model

```
Side = {
  standardDevice : none | ball | pad | encoder | switch4  // standard FFC: P0.18/P0.16, IRQ/MOTION P0.20, PUSH P0.19 (encoder button lands here), POW P0.08
                                                      // switch4 = 4-direction switch; see §6 (it changes the key matrix, so it sits outside the 144-pattern space below)
  extenderType   : none | fpc | fpc-led               // extension FFC add-on board
  extensionDevice: none | pad | encoder               // extension FFC: P0.17/P0.21, MOTION P0.29 (encoder button lands here), RDY/CS P0.31, POW P0.24
}
```

### 1.2 Validation rules (hard constraints)

1. **Bus exclusivity:** at most ONE device per connector (all devices contend for the connector's pin pair). Max 2 devices per side.
2. **No trackball on extension** — extension FFC has no SPI. `extensionDevice ∈ {none, pad, encoder}` only.
3. **Extension device requires an extender:** `extensionDevice ≠ none` ⇒ `extenderType ≠ none`.
4. `extenderType ≠ none` with `extensionDevice = none` is **legal** (passthrough / LED-only).
5. `extenderType = fpc-led` adds the LED snippets (docs/SNIPPETS.md §3/§4): the central gets `torabo-led-live` (rule table + GATT, drives both sides), and a peripheral with `extenderType = fpc-led` additionally gets `torabo-led-ext-periph` (receives (color, pattern) from the central over split). The legacy fixed-behaviour `torabo-status-led-ext` was removed in favour of this one path.
5a. **The LED needs its rail raised.** The LED array's common anode is fed from that half's extension power rail **P0.24 (/POW)**. A half with `extensionDevice = pad` gets it for free — the pad's driver claims the same pin as its `power-gpios` (which is why such a half lights even with the FFC unplugged, verified 2026-08-29). A half with `extensionDevice ∈ {encoder, none}` has nobody raising it, and its LED stays dark (verified 2026-09-08). So: **`extenderType = fpc-led` AND `extensionDevice ≠ pad` ⇒ that half also gets `torabo-ext-rail`** (a gpio-hog on P0.24). Conversely it must **never** be emitted for a half with `extensionDevice = pad` — the hog and the pad driver would both claim the pin. This is per-half, on the central and on the peripheral alike.
6. Encoder is allowed on BOTH connectors (confirmed decision). It uses only GPIO (no POW rail) — which is exactly why an LED on the same half needs `torabo-ext-rail` (rule 5a).
7〜10. **4方向スイッチ（`standardDevice = switch4`）の制約は §6.3 にまとめてある。** 標準コネクタ専用・キーボード全体で1個・両半身のレイアウトが同時に変わる・keymap と予約レイヤーのキー数を合わせる、の4点。§1.3 以降の列挙（144 構成）は `switch4` を含まない。

### 1.3 Enumeration of valid per-side states

4 standard × 7 extension states (`none/none`, `{fpc, fpc-led} × {none, pad, encoder}`) = **28 valid states per side**. Collapsing extenderType (it never affects buildability; it only gates rules 3–5) gives the **12 canonical device sets** used everywhere below:

| Set | std | ext | Notes |
|---|---|---|---|
| S1 | — | — | Keys-only side. Legal. |
| S2 | — | P | **Odd but legal** — extension pad, empty standard connector |
| S3 | — | E | **Odd but legal** — extension encoder, empty standard |
| S4 | B | — | |
| S5 | B | P | Two pointing devices on one side |
| S6 | B | E | |
| S7 | P | — | |
| S8 | P | P | Double pad on one side |
| S9 | P | E | |
| S10 | E | — | |
| S11 | E | P | |
| S12 | E | E | **Odd but legal** — double encoder one side; composite kscan must carry both buttons (P0.19 + P0.29) |

Invalid (builder must reject): trackball in `ext`; any `ext` device with `extenderType = none`; >1 device per connector.

---

## 2. Role-aware snippet composition table

Every (device × connector × role) cell. "Central adds" = fragments that go on the **central** side because of a **peripheral** device.

| Device | Conn | Role | Fragments on that side | Central adds | Status |
|---|---|---|---|---|---|
| — always — | — | central | `base` = `studio-rpc-usb-uart` + `split-central` | — | EXISTING |
| — LED — | ext (extender=FPC+LED) | central | `torabo-led-live` （＋ `extensionDevice ≠ pad` なら `torabo-ext-rail`）| — | EXISTING |
| — LED — | ext (extender=FPC+LED) | peripheral | `torabo-led-ext-periph` （＋ `extensionDevice ≠ pad` なら `torabo-ext-rail`）| `torabo-led-live` | EXISTING |
| Trackball | standard | central | `tb` + `lst` | — | EXISTING |
| Trackball | standard | peripheral | `tb` + `spl0` | `rcv0` | EXISTING |
| Trackball | extension | any | **INVALID** (no SPI on extension) | — | n/a |
| Mini pad | standard | central | `tpS` + `lst` | — | EXISTING |
| Mini pad | standard | peripheral | `tpS` + `spl0` | `rcv0` | EXISTING |
| Mini pad | extension | central | `tpX` = `input-trackpad-ext` `-DTORABO_PAD_EXT_ROLE=1` — listener built in | — | EXISTING |
| Mini pad | extension | peripheral | `tpXspl` = `input-trackpad-ext` `-DTORABO_PAD_EXT_ROLE=2;-DTORABO_PAD_EXT_REG=0` | `rcv0` | EXISTING（実機検証済）|
| Encoder | standard | central | `input-encoder` `-DTORABO_ENC_SLOTS=1` + `encLive` + `torabo-rot-btn` `-DTORABO_ROT_BTN_STD=1` (P0.19) | — | EXISTING（実機検証済 2026-09-06）|
| Encoder | standard | peripheral | `input-encoder` `-DTORABO_ENC_SLOTS=1` (split sensor) + `torabo-rot-btn` `-DTORABO_ROT_BTN_STD=2` (P0.19 → split reg 2) | `input-encoder` `-DTORABO_ENC_SLOTS=4`（sensor-index/LEN reservation on the central。No reg slot: ZMK relays sensors natively）＋ `encLive` ＋ `torabo-rot-btn` `-DTORABO_ROT_BTN_PSTD=1` | EXISTING（実機検証済 2026-09-06）|
| Encoder | extension | central | `input-encoder` `-DTORABO_ENC_SLOTS=2` + `encLive` + `torabo-rot-btn` `-DTORABO_ROT_BTN_EXT=1;-DTORABO_ROT_BTN_EXT_PIN=29` | — | EXISTING（実機検証済 2026-09-06）|
| Encoder | extension | peripheral | `input-encoder` `-DTORABO_ENC_SLOTS=2` (split sensor) + `torabo-rot-btn` `-DTORABO_ROT_BTN_EXT=2;-DTORABO_ROT_BTN_EXT_PIN=29` (P0.29 → split reg **3**) | `input-encoder` `-DTORABO_ENC_SLOTS=8` ＋ `encLive` ＋ `torabo-rot-btn` `-DTORABO_ROT_BTN_PEXT=1` | EXISTING（未実機検証）|
| — 2nd peripheral pointing dev — | ext pad | peripheral | `spl1` = `input-trackpad-ext` `-DTORABO_PAD_EXT_ROLE=2;-DTORABO_PAD_EXT_REG=1`（標準FFC 側の ball/pad が reg 0 を取っているとき）| `rcv0` ＋ `rcv1` = `torabo-split-recv` `-DTORABO_SPLIT_RECV_REGS=2` | EXISTING（2026-09-20 統合方式・未実機検証。fork zmk 必須）|

> **§2 の補足（2026-08-29）** — エンコーダのライブ設定 `torabo-encoder-live` は、回転が
> central・peripheral どちらにあっても **central に1つだけ**載ります（ストア／GATT／回転ルーターは
> ホストと話す側にしか置けないため）。ボタンも同様に、peripheral 側にあれば central が
> `torabo-encoder-btn-recv` で受けます。実装の正は `index.html` の `buildModel()` です。

**Reg-slot assignment rule (peripheral pointing devices only; encoders never consume a slot):**
standard-connector pointing device → reg <0>; extension pad → reg <0>（標準スロットに pointing が無いとき）。
extension pad → reg <1>（標準スロットにも pointing があるとき）。
**reg <1> は 2026-09-19 にいったん廃止したが、2026-09-20 に統合方式で復活**
（peripheral = `input-trackpad-ext` `-DTORABO_PAD_EXT_REG=1` ／ central = `torabo-split-recv`
`-DTORABO_SPLIT_RECV_REGS=2`。旧 `input-trackpad-ext-split-reg1` / `input-split-listener-reg1`
のファイルは復活させない）。回転デバイスの
押しSW は reg <2>（標準FFC）／ reg <3>（拡張FPC）を使う — pointing より**必ず先**に devicetree へ出すこと。

> ⚠ **同じ半身に `input-split` が2本ある構成は fork zmk（tak-2025/dev、52fe6d1 以降）が必須。**
> 上流 zmk は GATT 探索の途中で接続パラメータを書き換えるため、MTU 23 のまま2本目の
> characteristic が購読されず、そのポインティングがビルドは通ったまま無反応になります
> （真因確定 2026-09-06）。

---

## 3. Buildability classifier

**Input:** `left: Side`, `right: Side`, `centralSide ∈ {left, right}`. Canonicalize: `C` = central side config, `Pф` = peripheral side config.

**Algorithm:**

1. **Validate** both sides against rules 1.2. Reject invalid.
2. **Snippet list, central side:** start with `base`; + `LED` if `C.extenderType = fpc-led`; + central fragment for `C.standardDevice` and `C.extensionDevice` (table §2, role=central); + one receiver (`rcv0` / `rcv1*`) per peripheral **pointing** device per the reg-slot rule.
3. **Snippet list, peripheral side:** peripheral fragments for `Pф.standardDevice` and `Pф.extensionDevice` (table §2, role=peripheral), with `spl0`/`spl1*`/`tpXspl*` per the reg-slot rule.
   **Ordering rule (hardware-verified 2026-09-06):** the encoder button split (`torabo-encoder-btn-split*`, reg=2) must come BEFORE any pointing split (`spl0`/`tpXspl*`, reg=0). ZMK's central keeps a reg=0 input slot permanently "pending" (`app/src/split/bluetooth/central.c`, `input_slot_is_pending` tests `!reg`), so if reg=0 is discovered first the later reg=2 characteristic is never subscribed and the button never arrives. Snippet order = overlay order = DT node order = GATT discovery order; the builder emits the button first.
4. **Missing-dep set `M`:**
   - any encoder on any side/connector → add `E-std` and/or `E-ext` (each includes `btn*`);
   - `Pф.extensionDevice = pad` → add `X-split`;
   - `Pф` has **two pointing devices** (std ∈ {B,P} AND ext = P) → add `reg1`.
   Note: encoders never trigger `reg1` (sensor path, not input-split).
5. **Tiers** (non-exclusive; a config carries every matching tag):
   - **BUILDABLE-NOW** ⇔ `M = ∅`
   - **needs-encoder-FW** ⇔ `E-std ∈ M` or `E-ext ∈ M`
   - **needs-peripheral-extension-FW** ⇔ `X-split ∈ M`
   - **needs-reg1-twin** ⇔ `reg1 ∈ M`

---

## 4. Complete enumerated pattern table

Fixed: **central = RIGHT** (swap columns for central = LEFT — identical results). 12 left sets × 12 right sets = **144 configurations**, grouped by left set. Central side implicitly includes `base` (+`LED` when its extender is FPC+LED — tier-neutral). Extender type is collapsed per §1.3.

Right-side snippet contribution is identical in every group:

| rightStd/rightExt | R adds | R deps |
|---|---|---|
| —/— | — | — |
| —/P | `tpX` | — |
| —/E | `encX*·btn*` | E-ext |
| B/— | `tb·lst` | — |
| B/P | `tb·lst·tpX` | — |
| B/E | `tb·lst·encX*·btn*` | E-ext |
| P/— | `tpS·lst` | — |
| P/P | `tpS·lst·tpX` | — |
| P/E | `tpS·lst·encX*·btn*` | E-ext |
| E/— | `encS*·btn*` | E-std |
| E/P | `encS*·btn*·tpX` | E-std |
| E/E | `encS*·btn*·encX*·btn*` | E-std, E-ext |

### Group 1 — left = —/— (rows 1–12) · L adds: nothing

| # | Lstd | Lext | Rstd | Rext | Snippets (beyond base) | Missing deps | Tier |
|---|---|---|---|---|---|---|---|
| 1 | — | — | — | — | — | — | BN |
| 2 | — | — | — | P | R:tpX | — | BN |
| 3 | — | — | — | E | R:encX*·btn* | E-ext | ENC |
| 4 | — | — | B | — | R:tb·lst | — | BN |
| 5 | — | — | B | P | R:tb·lst·tpX | — | BN |
| 6 | — | — | B | E | R:tb·lst·encX*·btn* | E-ext | ENC |
| 7 | — | — | P | — | R:tpS·lst | — | BN |
| 8 | — | — | P | P | R:tpS·lst·tpX | — | BN |
| 9 | — | — | P | E | R:tpS·lst·encX*·btn* | E-ext | ENC |
| 10 | — | — | E | — | R:encS*·btn* | E-std | ENC |
| 11 | — | — | E | P | R:encS*·btn*·tpX | E-std | ENC |
| 12 | — | — | E | E | R:encS*·btn*·encX*·btn* | E-std, E-ext | ENC |

### Group 2 — left = —/P (rows 13–24) · L adds: `tpXspl0*`; R adds `rcv0` · base deps {X-split}

| # | Lstd | Lext | Rstd | Rext | Snippets | Missing deps | Tier |
|---|---|---|---|---|---|---|---|
| 13 | — | P | — | — | L:tpXspl0* · R:rcv0 | X-split | PEXT |
| 14 | — | P | — | P | L:tpXspl0* · R:rcv0·tpX | X-split | PEXT |
| 15 | — | P | — | E | L:tpXspl0* · R:rcv0·encX*·btn* | X-split, E-ext | PEXT+ENC |
| 16 | — | P | B | — | L:tpXspl0* · R:rcv0·tb·lst | X-split | PEXT |
| 17 | — | P | B | P | L:tpXspl0* · R:rcv0·tb·lst·tpX | X-split | PEXT |
| 18 | — | P | B | E | L:tpXspl0* · R:rcv0·tb·lst·encX*·btn* | X-split, E-ext | PEXT+ENC |
| 19 | — | P | P | — | L:tpXspl0* · R:rcv0·tpS·lst | X-split | PEXT |
| 20 | — | P | P | P | L:tpXspl0* · R:rcv0·tpS·lst·tpX | X-split | PEXT |
| 21 | — | P | P | E | L:tpXspl0* · R:rcv0·tpS·lst·encX*·btn* | X-split, E-ext | PEXT+ENC |
| 22 | — | P | E | — | L:tpXspl0* · R:rcv0·encS*·btn* | X-split, E-std | PEXT+ENC |
| 23 | — | P | E | P | L:tpXspl0* · R:rcv0·encS*·btn*·tpX | X-split, E-std | PEXT+ENC |
| 24 | — | P | E | E | L:tpXspl0* · R:rcv0·encS*·btn*·encX*·btn* | X-split, E-std, E-ext | PEXT+ENC |

### Group 3 — left = —/E (rows 25–36) · L adds: `encX*·btn*` · base deps {E-ext}

| # | Lstd | Lext | Rstd | Rext | Snippets | Missing deps | Tier |
|---|---|---|---|---|---|---|---|
| 25 | — | E | — | — | L:encX*·btn* | E-ext | ENC |
| 26 | — | E | — | P | L:encX*·btn* · R:tpX | E-ext | ENC |
| 27 | — | E | — | E | L:encX*·btn* · R:encX*·btn* | E-ext | ENC |
| 28 | — | E | B | — | L:encX*·btn* · R:tb·lst | E-ext | ENC |
| 29 | — | E | B | P | L:encX*·btn* · R:tb·lst·tpX | E-ext | ENC |
| 30 | — | E | B | E | L:encX*·btn* · R:tb·lst·encX*·btn* | E-ext | ENC |
| 31 | — | E | P | — | L:encX*·btn* · R:tpS·lst | E-ext | ENC |
| 32 | — | E | P | P | L:encX*·btn* · R:tpS·lst·tpX | E-ext | ENC |
| 33 | — | E | P | E | L:encX*·btn* · R:tpS·lst·encX*·btn* | E-ext | ENC |
| 34 | — | E | E | — | L:encX*·btn* · R:encS*·btn* | E-ext, E-std | ENC |
| 35 | — | E | E | P | L:encX*·btn* · R:encS*·btn*·tpX | E-ext, E-std | ENC |
| 36 | — | E | E | E | L:encX*·btn* · R:encS*·btn*·encX*·btn* | E-ext, E-std | ENC |

### Group 4 — left = B/— (rows 37–48) · L adds: `tb·spl0`; R adds `rcv0` · base deps {}

| # | Lstd | Lext | Rstd | Rext | Snippets | Missing deps | Tier |
|---|---|---|---|---|---|---|---|
| 37 | B | — | — | — | L:tb·spl0 · R:rcv0 | — | BN |
| 38 | B | — | — | P | L:tb·spl0 · R:rcv0·tpX | — | BN |
| 39 | B | — | — | E | L:tb·spl0 · R:rcv0·encX*·btn* | E-ext | ENC |
| **40** | **B** | **—** | **B** | **—** | L:tb·spl0 · R:rcv0·tb·lst | — | **BN ★ pure double-trackball** |
| 41 | B | — | B | P | L:tb·spl0 · R:rcv0·tb·lst·tpX | — | BN |
| 42 | B | — | B | E | L:tb·spl0 · R:rcv0·tb·lst·encX*·btn* | E-ext | ENC |
| 43 | B | — | P | — | L:tb·spl0 · R:rcv0·tpS·lst | — | BN |
| 44 | B | — | P | P | L:tb·spl0 · R:rcv0·tpS·lst·tpX | — | BN |
| 45 | B | — | P | E | L:tb·spl0 · R:rcv0·tpS·lst·encX*·btn* | E-ext | ENC |
| 46 | B | — | E | — | L:tb·spl0 · R:rcv0·encS*·btn* | E-std | ENC |
| 47 | B | — | E | P | L:tb·spl0 · R:rcv0·encS*·btn*·tpX | E-std | ENC |
| 48 | B | — | E | E | L:tb·spl0 · R:rcv0·encS*·btn*·encX*·btn* | E-std, E-ext | ENC |

### Group 5 — left = B/P (rows 49–60) · L adds: `tb·spl0·tpXspl1*`; R adds `rcv0·rcv1*` · base deps {X-split, reg1}

| # | Lstd | Lext | Rstd | Rext | Snippets | Missing deps | Tier |
|---|---|---|---|---|---|---|---|
| 49 | B | P | — | — | L:tb·spl0·tpXspl1* · R:rcv0·rcv1* | X-split, reg1 | PEXT+REG1 |
| 50 | B | P | — | P | + R:tpX | X-split, reg1 | PEXT+REG1 |
| 51 | B | P | — | E | + R:encX*·btn* | X-split, reg1, E-ext | PEXT+REG1+ENC |
| 52 | B | P | B | — | + R:tb·lst | X-split, reg1 | PEXT+REG1 |
| 53 | B | P | B | P | + R:tb·lst·tpX | X-split, reg1 | PEXT+REG1 |
| 54 | B | P | B | E | + R:tb·lst·encX*·btn* | X-split, reg1, E-ext | PEXT+REG1+ENC |
| 55 | B | P | P | — | + R:tpS·lst | X-split, reg1 | PEXT+REG1 |
| 56 | B | P | P | P | + R:tpS·lst·tpX | X-split, reg1 | PEXT+REG1 |
| 57 | B | P | P | E | + R:tpS·lst·encX*·btn* | X-split, reg1, E-ext | PEXT+REG1+ENC |
| 58 | B | P | E | — | + R:encS*·btn* | X-split, reg1, E-std | PEXT+REG1+ENC |
| 59 | B | P | E | P | + R:encS*·btn*·tpX | X-split, reg1, E-std | PEXT+REG1+ENC |
| 60 | B | P | E | E | + R:encS*·btn*·encX*·btn* | X-split, reg1, E-std, E-ext | PEXT+REG1+ENC |

("+ R:…" = row-49 snippets plus the listed right fragments.)

### Group 6 — left = B/E (rows 61–72) · L adds: `tb·spl0·encX*·btn*`; R adds `rcv0` · base deps {E-ext}

| # | Lstd | Lext | Rstd | Rext | Snippets | Missing deps | Tier |
|---|---|---|---|---|---|---|---|
| 61 | B | E | — | — | L:tb·spl0·encX*·btn* · R:rcv0 | E-ext | ENC |
| 62 | B | E | — | P | + R:tpX | E-ext | ENC |
| 63 | B | E | — | E | + R:encX*·btn* | E-ext | ENC |
| 64 | B | E | B | — | + R:tb·lst | E-ext | ENC |
| 65 | B | E | B | P | + R:tb·lst·tpX | E-ext | ENC |
| 66 | B | E | B | E | + R:tb·lst·encX*·btn* | E-ext | ENC |
| 67 | B | E | P | — | + R:tpS·lst | E-ext | ENC |
| 68 | B | E | P | P | + R:tpS·lst·tpX | E-ext | ENC |
| 69 | B | E | P | E | + R:tpS·lst·encX*·btn* | E-ext | ENC |
| 70 | B | E | E | — | + R:encS*·btn* | E-ext, E-std | ENC |
| 71 | B | E | E | P | + R:encS*·btn*·tpX | E-ext, E-std | ENC |
| 72 | B | E | E | E | + R:encS*·btn*·encX*·btn* | E-ext, E-std | ENC |

### Group 7 — left = P/— (rows 73–84) · L adds: `tpS·spl0`; R adds `rcv0` · base deps {}

Structurally identical to Group 4 with `tpS` in place of `tb` on the left:

| # | Lstd | Lext | Rstd | Rext | Snippets | Missing deps | Tier |
|---|---|---|---|---|---|---|---|
| 73 | P | — | — | — | L:tpS·spl0 · R:rcv0 | — | BN |
| 74 | P | — | — | P | + R:tpX | — | BN |
| 75 | P | — | — | E | + R:encX*·btn* | E-ext | ENC |
| 76 | P | — | B | — | + R:tb·lst | — | BN |
| 77 | P | — | B | P | + R:tb·lst·tpX | — | BN |
| 78 | P | — | B | E | + R:tb·lst·encX*·btn* | E-ext | ENC |
| 79 | P | — | P | — | + R:tpS·lst | — | BN ★ double-pad, both standard |
| 80 | P | — | P | P | + R:tpS·lst·tpX | — | BN |
| 81 | P | — | P | E | + R:tpS·lst·encX*·btn* | E-ext | ENC |
| 82 | P | — | E | — | + R:encS*·btn* | E-std | ENC |
| 83 | P | — | E | P | + R:encS*·btn*·tpX | E-std | ENC |
| 84 | P | — | E | E | + R:encS*·btn*·encX*·btn* | E-std, E-ext | ENC |

### Group 8 — left = P/P (rows 85–96) · L adds: `tpS·spl0·tpXspl1*`; R adds `rcv0·rcv1*` · base deps {X-split, reg1}

Structurally identical to Group 5 with `tpS` in place of `tb` on the left. Rows 85–96 map 1:1 onto rows 49–60: same right fragments, same missing deps, same tiers (`PEXT+REG1`, plus `ENC` when the right side has any encoder, i.e. rows 87, 90, 93, 94, 95, 96).

### Group 9 — left = P/E (rows 97–108) · L adds: `tpS·spl0·encX*·btn*`; R adds `rcv0` · base deps {E-ext}

Structurally identical to Group 6 with `tpS` in place of `tb` on the left. Rows 97–108 map 1:1 onto rows 61–72: all tier `ENC`; deps `E-ext` plus `E-std` when rightStd = E (rows 106–108).

### Group 10 — left = E/— (rows 109–120) · L adds: `encS*·btn*` · base deps {E-std}

| # | Lstd | Lext | Rstd | Rext | Snippets | Missing deps | Tier |
|---|---|---|---|---|---|---|---|
| 109 | E | — | — | — | L:encS*·btn* | E-std | ENC |
| 110 | E | — | — | P | + R:tpX | E-std | ENC |
| 111 | E | — | — | E | + R:encX*·btn* | E-std, E-ext | ENC |
| 112 | E | — | B | — | + R:tb·lst | E-std | ENC |
| 113 | E | — | B | P | + R:tb·lst·tpX | E-std | ENC |
| 114 | E | — | B | E | + R:tb·lst·encX*·btn* | E-std, E-ext | ENC |
| 115 | E | — | P | — | + R:tpS·lst | E-std | ENC |
| 116 | E | — | P | P | + R:tpS·lst·tpX | E-std | ENC |
| 117 | E | — | P | E | + R:tpS·lst·encX*·btn* | E-std, E-ext | ENC |
| 118 | E | — | E | — | + R:encS*·btn* | E-std | ENC |
| 119 | E | — | E | P | + R:encS*·btn*·tpX | E-std | ENC |
| 120 | E | — | E | E | + R:encS*·btn*·encX*·btn* | E-std, E-ext | ENC |

### Group 11 — left = E/P (rows 121–132) · L adds: `encS*·btn*·tpXspl0*`; R adds `rcv0` · base deps {E-std, X-split}

Note: the ext pad is the **only** peripheral pointing device (encoder consumes no reg slot) → it takes reg <0> and uses the EXISTING `rcv0`; **no reg1 needed**.

| # | Lstd | Lext | Rstd | Rext | Snippets | Missing deps | Tier |
|---|---|---|---|---|---|---|---|
| 121 | E | P | — | — | L:encS*·btn*·tpXspl0* · R:rcv0 | E-std, X-split | ENC+PEXT |
| 122 | E | P | — | P | + R:tpX | E-std, X-split | ENC+PEXT |
| 123 | E | P | — | E | + R:encX*·btn* | E-std, X-split, E-ext | ENC+PEXT |
| 124 | E | P | B | — | + R:tb·lst | E-std, X-split | ENC+PEXT |
| 125 | E | P | B | P | + R:tb·lst·tpX | E-std, X-split | ENC+PEXT |
| 126 | E | P | B | E | + R:tb·lst·encX*·btn* | E-std, X-split, E-ext | ENC+PEXT |
| 127 | E | P | P | — | + R:tpS·lst | E-std, X-split | ENC+PEXT |
| 128 | E | P | P | P | + R:tpS·lst·tpX | E-std, X-split | ENC+PEXT |
| 129 | E | P | P | E | + R:tpS·lst·encX*·btn* | E-std, X-split, E-ext | ENC+PEXT |
| 130 | E | P | E | — | + R:encS*·btn* | E-std, X-split | ENC+PEXT |
| 131 | E | P | E | P | + R:encS*·btn*·tpX | E-std, X-split | ENC+PEXT |
| 132 | E | P | E | E | + R:encS*·btn*·encX*·btn* | E-std, X-split, E-ext | ENC+PEXT |

### Group 12 — left = E/E (rows 133–144) · L adds: `encS*·btn*·encX*·btn*` (one composite kscan, both pins) · base deps {E-std, E-ext}

All 12 rows are tier `ENC`; deps = {E-std, E-ext} regardless of right side (right fragments per the right-contribution table). Rows 133–144 follow the standard right ordering (—/—, —/P, —/E, B/—, B/P, B/E, P/—, P/P, P/E, E/—, E/P, E/E).

### 4.x Tally (144 configs, central = right)

> **これは 2026-07 時点の集計です。** バックログ（§5）が全件完了した現在は
> **144/144 が BUILDABLE-NOW** で、下表の `ENC` / `PEXT` / `REG1` 行は「当時どの依存で
> 止まっていたか」の記録として読んでください。

| Tier | Count | Rows |
|---|---|---|
| BUILDABLE-NOW | 18 | Groups 1/4/7, rights without encoder |
| ENC only | 78 | Groups 3, 6, 9, 10, 12 fully + encoder-rights of groups 1/4/7 |
| PEXT only | 6 | Group 2, rights without encoder |
| ENC+PEXT | 18 | Group 2 encoder-rights (6) + Group 11 fully (12) |
| PEXT+REG1 | 12 | Groups 5/8, rights without encoder |
| ENC+PEXT+REG1 | 12 | Groups 5/8, encoder-rights |
| **Total** | **144** | |

---

## 5. Backlog — **すべて完了（144/144 BUILDABLE-NOW）**

> **進捗 (2026-08-29 時点): 4件すべて実装済み。未実装依存によるビルド不可構成はもうありません。**
> `index.html` の `MISSING_LABEL` は空オブジェクトで、ビルド不可バッジはどの構成でも出ません。
> **ただし、ほぼすべてが未実機検証（ビルド＆フラッシュでの確認が済んでいない）です。**

| Pri | Item | 成果物 | 状態 |
|---|---|---|---|
| 1a | 標準エンコーダ回転 | `input-encoder`（物理側）＋ `input-encoder-recv`（central 受け）。ZMK 公式テスト peripheral-encoder 準拠。`&layer_0` に静的既定 `sensor-bindings`（音量±）も注入 | ✅ 実装済（2026-07-11、未実機検証）|
| 1b | エンコーダ押しボタン | `torabo-encoder-btn-local` / `-local-ext` / `-split` / `-split-ext` ＋ central 受けの `-recv`。**`kscan-gpio-direct` ではなく input 経路**で実装したため、当初案にあった transform への1キー追加は**不要**になった | ✅ 実装済（未実機検証）|
| 1c | 拡張FFCエンコーダ | `input-encoder-ext` ＋ `input-encoder-ext-recv`（P0.17/21、ボタン P0.29）| ✅ 実装済（回転・ボタンとも右 central で実機検証済 2026-09-06）|
| 2 | 周辺拡張パッドの split エクスポート | `input-trackpad-ext-split`（reg=0）。central は既存 `input-split-listener` で受ける | ✅ 実装済（2026-07-12、未実機検証）|
| 3 | reg=<1> 版 | 旧 `input-trackpad-ext-split-reg1` ＋ `input-split-listener-reg1` は **2026-09-19 に削除**。**2026-09-20 に統合方式で復活**: peripheral 側は `input-trackpad-ext` ＋ `-DTORABO_PAD_EXT_REG=1`、central 側は新 snippet **`torabo-split-recv`** ＋ `-DTORABO_SPLIT_RECV_REGS=2`（reg 0 の受け口は config リポの `input-split-listener` のまま＝所有者を1つに保つ）。ライブ設定は `torabo-trackpad-live` の `TORABO_TP_LIVE` bit 4（device 2）。Group 5 / Group 8 の 24 構成が復帰し **144/144** に戻った | ✅ 実装済（2026-09-20、未実機検証。fork zmk 必須）|

> ※ これらの snippet は当初 fork 側（`torabo-tsuki-config/snippets/`）に置いていたが、
> fork 側の更新対象を増やさないため **2026-08-15 に `torabo-tsuki_ext_FW/snippets/` へ移設**した。

Notes:

- **2026-09-20**: 「144/144 BUILDABLE-NOW」に**戻りました**。2026-09-19 に reg=1 の双子を
  削除した時点で Group 5（左 = B/P、行 49–60）と Group 8（左 = P/P、行 85–96）の 24 構成が
  ビルド不可になりましたが、統合方式（`input-trackpad-ext` `-DTORABO_PAD_EXT_REG=1` ＋
  `torabo-split-recv` `-DTORABO_SPLIT_RECV_REGS=2`）で受け口を用意したので、いまは
  ビルダーも err を出しません（fork zmk 必須の notice は出ます）。
- 現在の未解決事項は **実装**ではなく **実機検証**です。特に拡張FFCエンコーダの peripheral 側・
  PEXT 受け口が未確認。拡張LEDのライブ設定は実機検証済み。
- Orthogonal, no backlog impact: extender FPC vs FPC+LED, central-side choice (pure left/right label swap)。
- **左 central 構成**はコード上の半身依存が無い一方、検証は右 central ビルドのみ。

### 5.1 常時出力される snippet（構成に依存しない）

ビルダーは物理構成にかかわらず、central 行に `torabo-caps` / `torabo-rpc-tunnel` /
`torabo-timing` を、peripheral 行に `torabo-timing-split` を必ず出力します。後ろ2つ
（トンネル・タイミング）は **zmk 本体を `tak-2025/zmk` の `dev` に差し替えること**が前提で、
`genWest()` はこれを検出して `config/west.yml` の zmk 置き換えを出力します。

---

## 6. 4方向スイッチ（`kscan-4-direction-switch`、2026-09-19 追加）

> §1〜§5 の 144 構成の外側にある **5 個目の標準モジュール**。他の全モジュールと違い、
> これだけは「どこに何が載っているかの申告」に留まらず **キーマトリクスそのものを増やす**ので、
> 別建てで記述する。

### 6.1 何者か

sekigon 公式の [`zmk-driver-kscan-4-direction-switch`](https://github.com/sekigon-gonnoc/zmk-driver-kscan-4-direction-switch)
を使う、上下左右＋押し込みの 5 接点モジュール。**snippet の実体は config リポジトリ側**
（`snippets/kscan-4-direction-switch/` と `snippets/kscan-4-direction-switch-central/`）にあり、
ext_FW には持ち込まない — 公式実装は GPL-3.0、ext_FW は MIT のため。ビルダーは
`build.yaml` にその名前を書き、`config/west.yml` にドライバ project を出すだけ。

### 6.2 配線とマトリクス

```
standardDevice = switch4    // 標準FFC: UP P0.19 / DOWN P0.18 / RIGHT P0.16 / PUSH P0.20
                            // （LEFT は UP+DOWN の同時押し = 2本の組み合わせ）
```

`kscan-composite` が本来のマトリクス `kscan0` の下に **row 5（5キー）を1行** 足す。
結果、物理レイアウトのキー数が両半身で増える:

| サイズ | 素のキー数 | ＋4方向スイッチ |
|---|---|---|
| L | 66 (12/12/14/14/14) | **71** (＋5) |
| M | 52 (12/12/14/14) | **57** (＋5) |
| S | 44 (10/10/12/12) | **49** (＋5) |

`TORABO_TSUKI_LP_MATRIX_COL_OFFSET`（左=0 / 右=7、各 shield の overlay が定義）で
composite の `col-offset` が決まるため、**左右どちらの標準コネクタにも置ける**。
この col-offset マクロ化と「専用 physical_layout を廃止して素のレイアウトを条件付きで伸ばす」
リファクタは、上流 `sekigon-gonnoc/zmk-keyboard-torabo-tsuki-lp` の `feat/input-hires-dial`
ブランチ（`46ea7ca3`）から 4方向に関わる範囲だけ取り込んだもの。

### 6.3 Validation rules（§1.2 への追加）

7. **4方向スイッチは標準コネクタ専用。** 拡張FFCには 4 本ぶんの GPIO が出ていないので
   `extensionDevice` には現れない。同じ半身の `standardDevice` はどのみち排他なので、
   ボール／パッド／エンコーダとは自動的に両立しない（ルール1 と同じ理屈）。
8. **キーボード全体で 1 個まで。** 増える行は row 5 ただ 1 行で、左右の 5 キーが同じ
   position を奪い合うため。2 個選ぶとビルダーは err を出す。
9. **両半身のレイアウトが同時に変わる。** スイッチが載っていない方の半身にも
   `kscan-4-direction-switch-central`（＝レイアウト／transform だけを 6 行に揃える
   snippet。上流の名前は `-central` だが、実体は「**相手側の半身**」用で、4方向が central に
   ある構成では peripheral 側に付く）を必ず出す。
10. **keymap と予約レイヤーのキー数を合わせること。** `keymap.keymap` の 1 レイヤーは
   §6.2 の表のキー数にする。予約レイヤー（`torabo-reserved-layers`）へはビルダーが
   `-DTORABO_RL_KEYS=<n>` を `cmake-args` に出す。数が合わないと **ビルドは通ったまま**
   実機でキーがずれる形で表面化するので、snippet 側は未知の値を `#error` にしている。

### 6.4 Snippet composition

| 半身 | 役割 | 追加される snippet |
|---|---|---|
| スイッチが載っている側 | central / peripheral どちらでも | `kscan-4-direction-switch`（kscan1 ＋ composite ＋ レイアウト拡張） |
| 反対側 | central / peripheral どちらでも | `kscan-4-direction-switch-central`（レイアウト／transform のみ） |

どちらも `chosen` の `zmk,kscan` と physical-layout を触るので、**ext_FW の入力系 snippet より
先**に並べる（ビルダーの `buildModel()` がそう組む）。

### 6.5 conf / west.yml への出力

- `CONFIG_TORABO_SLOT_LEFT_STD=3` または `CONFIG_TORABO_SLOT_RIGHT_STD=3`
  （`TORABO_CAPS_SLOT_SWITCH4`。Torabo Studio の FW情報タブが「4方向スイッチ」と表示する）
- `config/west.yml` に `- name: zmk-driver-kscan-4-direction-switch` / `remote: sekigon-gonnoc`
- `build.yaml` の `cmake-args` に `-DTORABO_RL_KEYS=<71|57|49>`（予約レイヤーを使う場合）

### 6.6 未確認事項

- 実機未検証（P0.19/18/16/20 の実配線、LEFT = UP+DOWN 2本組み合わせの意味）。
- S / M サイズでの `chosen zmk,physical-layout`（素の dtsi は L 固定）。

---

## 7. 公式の高分解能ダイヤル（`input-hires-dial`、2026-09-19 追加）

### 7.1 何者か

sekigon 公式の `zmk-driver-hires-dial` を使う光学ダイヤル。**snippet は config リポジトリの
`feat/input-hires-dial` ブランチ側**（`snippets/input-hires-dial/` と
`snippets/split-input-hires-dial/`）にあり、ext_FW には同梱しません（§6 と同じ線引き）。
ext_FW 側の役割は「ビルダーが選択肢として提示し、正しい `build.yaml` / `west.yml` を出す」ことだけです。

ext_FW 独自の回転機構（`torabo-dial` 系・ダイヤルタブ）とは**別物で、排他**です。main（公開）が
扱うダイヤルはこの公式方式だけです。

### 7.2 配線とキー数

| 項目 | 値 |
|---|---|
| バス | `i2c0` @ `0x75`（標準FFC。トラックボール/ミニパッド/EC11 と排他）|
| MOTION | P0.20 |
| POW | P0.08 |
| 押しSW | **P0.19** — `zmk,kscan-gpio-direct` ＋ `kscan-composite` で matrix の row5/col5 に**1キー増える** |
| 回転 | `zmk,keymap-sensors`（sensor_index 0）。割当は Studio の**キーマップ**編集のみ |

押しSWが1キー増えるため、物理レイアウトのキー数は **L 66→67 / M 52→53 / S 44→45**。
4方向スイッチ（+5）と同時なら **72 / 58 / 50**。`torabo-reserved-layers` の
`-DTORABO_RL_KEYS` はこの 12 値を受け付けます。

⚠ キー数が増えるのは**両方の半身**です。`input-hires-dial` と `split-input-hires-dial` の
どちらも `snippet.yml` で `DTS_EXTRA_CPPFLAGS: -DTORABO_TSUKI_LP_INPUT_HIRES_DIAL` を足すので、
適用された側の物理レイアウトが広がります。ダイヤルが peripheral にある構成では central に
`split-input-hires-dial` が載るので両方とも +1 になり、ダイヤルが central にある構成では
central だけが +1 になります（peripheral は自分の matrix しか持たないので追加は不要）。

### 7.3 Validation rules

1. **config リポジトリが `feat/input-hires-dial` のときだけ選べる**。ビルダーの
   「config リポジトリの種類」が `master` なら選択肢に出さず、state に残っていても err。
2. 標準コネクタ専用・キーボード全体で **1個**まで。
3. **EC11 ロータリーエンコーダとは併用不可** — どちらも `/sensors`（`zmk,keymap-sensors`）を
   張るのでノードが衝突する。
4. 4方向スイッチとは共存可（別々の半身に載せる。キー数は +6）。

### 7.4 Snippet composition

| ダイヤルの位置 | その半身 | 相手の半身 |
|---|---|---|
| peripheral | `input-hires-dial` | central に `split-input-hires-dial` |
| central | `input-hires-dial` | なし |

`chosen zmk,kscan` を触るので、ext_FW の snippet より**先**に置きます。

### 7.5 conf / west.yml への出力

- `CONFIG_TORABO_SLOT_{LEFT,RIGHT}_STD=4`（`TORABO_CAPS_SLOT_DIAL`）
- `config/west.yml` に `- name: zmk-driver-hires-dial` / `remote: sekigon-gonnoc` / `revision: master`
- `build.yaml` の `cmake-args` に `-DTORABO_RL_KEYS=<67|53|45|72|58|50>`（予約レイヤーを使う場合）

### 7.6 未確認事項

- 実機未検証（main 側の公式方式としては未フラッシュ）。
- `master` config リポでの 4方向スイッチ: 相手側レイアウト snippet が無いため、ビルダーは
  「4方向は central 側のみ」に制限します（peripheral に載せると central のレイアウトが
  合わなくなる）。この制限自体も実機未検証です。
