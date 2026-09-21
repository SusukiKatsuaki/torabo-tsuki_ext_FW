# スニペット一覧

`build.yaml` の各エントリの `snippet:` に足す部品の一覧。**どれを足すと何が起きるか**の早見表です。

スニペットには2種類あります。

- **機能スニペット** — 機能を有効化して使うもの（マクロ・トラックボール・LED など）。主に **central**（本体を統括し、ホスト／アプリと話す側）に足す。
- **配線スニペット** — デバイスを物理的に繋ぐ土台（I2C・GPIO の overlay）。**トポロジー別**で、単体では「機能」になりません。トラックパッド／エンコーダ／LED は「機能＋配線」の**組**で使います（§4）。

> 構成（central はどちら側か・各側のデバイス）に応じた正しい組み合わせは、
> [firmware-builder](https://tak-2025.github.io/torabo-tsuki_ext_FW/) が自動で選びます。この一覧は手で組む人・中身を知りたい人向けです。

**この一覧のスニペットは全部 `torabo-tsuki_ext_FW` に入っていて、`config/west.yml` がこのモジュールを参照した時点で自動的に使えるようになります。**
fork 側にスニペットのファイルをコピーする必要はありません。fork 後に編集するのは次の3ファイルだけです。

| ファイル | いつ編集するか |
|---|---|
| `build.yaml`（ルート） | 毎回（どのスニペットで焼くか） |
| `boards/shields/torabo_tsuki_lp/<central shield>.conf` | 予約レイヤー枚数・デバイス名など、ビルダーが出したときだけ |
| `config/west.yml` | 初回のみ（モジュール参照と、zmk 本体／ドライバの fork 指定） |

### スニペット名 ＋ `-DTORABO_*`（2026-09-19〜）

「どのコネクタに、どの役割で載っているか」は **スニペット名ではなく define** で表します
（以前は `input-encoder` / `-ext` / `-recv` / `-ext-recv` のように役割ごとに名前が分かれて
いました）。値は `build.yaml` の `cmake-args` で渡します:

```yaml
    cmake-args: -DDTS_EXTRA_CPPFLAGS="-DTORABO_ENC_SLOTS=1;-DTORABO_ROT_BTN_STD=2;-DTORABO_ROT_BTN_EXT=0;-DTORABO_ROT_BTN_PSTD=0;-DTORABO_ROT_BTN_PEXT=0"
```

⚠ 区切りは **セミコロン**、値は二重引用符で囲む。`DTS_EXTRA_CPPFLAGS` は CMake の
*リスト*なので、空白で繋ぐと全体が 1 引数になり **先頭の `-D` しか効きません**（ビルドは
通ってしまいます）。

⚠ 同じスニペットを 1 ビルドに 2 回は当てられません。「標準にも拡張にも載っている」は
ビットマスク 1 値（`-DTORABO_ENC_SLOTS=3`）で表します。

define の全一覧・値の意味・**旧スニペット名からの対応表**は
[`../docs/COMPATIBILITY.md` §14](COMPATIBILITY.md) に。

⚠ `torabo-rpc-tunnel` を載せる構成（＝ビルダーが出す構成すべて）は、**zmk 本体も fork
（`tak-2025/zmk` の `dev`）に差し替える**必要があります。トンネルの RPC subsystem は
zmk 本体側にあり、上流 v0.3 には存在しないためです。ビルダーの `config/west.yml` 出力が
そのぶんも含んだ形になっているので、そのまま貼り替えてください。既存の
`- name: zmk / remote: zmkfirmware` は**消してから**入れること（同名 project が2つあると
west が Malformed manifest で落ちます）。この fork の `app/west.yml` が `torabo.proto` 入りの
`zmk-studio-messages` fork も連れてくるので、messages を自分で書き足す必要はありません。

---

## 1. 早見表

| snippet | 種別 | 側 | 何をする | 依存 / 排他 |
|---|---|---|---|---|
| `torabo-macros` | 機能 | central | カスタムマクロ `&dmac N`（NVS＋BLEライブ編集）。`dmac` behavior を定義 | — |
| `torabo-combos` | 機能 | central | ダイナミックコンボ（NVS＋BLEライブ編集） | keymap に `zmk,combos` を置かない |
| `torabo-trackball` | 機能 | central | トラックボール設定＋オートマウスレイヤー。listener を `ztc_pointer`/`ztc_temp_layer` に差し替え | — |
| `torabo-trackpad-config` | 機能 | central | トラックパッド設定の**ストア＋GATT のみ**（入力経路の差し替えなし） | 実挙動は別 overlay 依存 |
| `torabo-trackpad-live` | 機能＋配線 | central | パッドのライブ設定。`-DTORABO_TP_LIVE=` **1** 自分の拡張パッド（device 1）/ **2** split reg0 で届く相手側パッド（device 0）/ **4** split reg1 で届く相手側の2台目＝拡張パッド（device 2）のビットマスク。`tp_pointer`/`tp_keys` を配線 | 土台に `input-trackpad-ext` / `input-split-listener` / `torabo-split-recv`。**それらより後**に置く |
| ~~`torabo-trackpad-live-ext` / `-split`~~ | — | — | **旧名（段階1では残置）**。`torabo-trackpad-live` に統合 | → `TORABO_TP_LIVE` |
| `torabo-trackpad` | 機能（固定） | central | ライブ設定なしの**固定 overlay** トラックパッド（音量/スクロール層をハードコード） | 土台に `input-trackpad-ext` |
| `torabo-encoder-live` | 機能 | central | ロータリーエンコーダのライブ設定（回転 behavior＋ボタン processor） | ボタン配線スニペットと併用 |
| `torabo-led-live` | 機能 | central | 拡張LED をルール表で左右別に設定。両LEDを制御し peripheral 分を split で押し込む | 相手側に `torabo-led-ext-periph` |
| `torabo-timing` | 機能 | central | `&mt`/`&lt` の hold-tap パラメータと kscan デバウンスをライブ調整 | zmk fork の `<zmk/torabo_timing.h>` 必須。相手側に `torabo-timing-split` |
| `torabo-timing-split` | 機能 | peripheral | central が送るデバウンス値を自分の kscan に反映（受け側だけ） | 相手側に `torabo-timing` |
| `torabo-reserved-layers` | 機能 | central | 空の予約レイヤーを N 枚追加（Studio が実行時に確保）。無いと LAYER「+」が押せない | 枚数は build.yaml の `cmake-args` |
| `torabo-caps` | 機能（裏方） | central | 機能記述子。FW が構成を自己申告し、アプリがタブを出し分ける | — |
| `torabo-live-feed` | 機能（裏方） | central | 押下キー/レイヤーを BLE NOTIFY で配信（Torabo-Float 用オーバーレイ） | — |
| `torabo-rpc-tunnel` | 機能（裏方） | central | 独自設定を Studio RPC にも流す汎用トンネル。**USB 接続でも全タブが使える** | — |
| `input-trackpad-ext` | 配線 | パッド側 | 拡張トラックパッド（IQS7211E＋スクロール慣性）。`-DTORABO_PAD_EXT_ROLE=1` central ローカル（listener 同梱）/ `=2` peripheral split。`_REG=0|1` split スロット。`_KIND=1` 公式 mini / `=2` 自作 | `ROLE=2` の相手側に `input-split-listener` |
| ~~`input-trackpad-ext-split` / `-split-reg1` / `-diy`~~ | — | — | **旧名**（`-split` は段階1では残置、`-split-reg1` は削除済）。`input-trackpad-ext` に統合 | → `TORABO_PAD_EXT_*`（reg1 は `_REG=1` ＋ central に `torabo-split-recv`）|
| `torabo-split-recv` | 配線 | central | peripheral が split で出す pointing の受け口。`-DTORABO_SPLIT_RECV_REGS=` **1** reg0（config リポの `input-split-listener` と同じ物なのでビルダーは出さない）/ **2** reg1（2台目＝相手の拡張パッド）のビットマスク | reg0 の受け口（`input-split-listener`）より後、`torabo-trackpad-live` より前 |
| ~~`input-split-listener-reg1`~~ | — | — | **旧名（2026-09-19 に削除）**。`torabo-split-recv` に統合 | → `TORABO_SPLIT_RECV_REGS=2` |
| `input-encoder` | 配線 | 両側 | EC11 回転（sensor 経路なので keymap の `sensor-bindings` で割当）。`-DTORABO_ENC_SLOTS=` **1** 自分側の標準FFC / **2** 自分側の拡張FPC / **4** 相手の標準FFC を central で受ける / **8** 相手の拡張FPC（OR 可）| 相手が peripheral なら central にも同じ snippet を受け口ビットで |
| ~~`input-encoder-ext` / `-recv` / `-ext-recv`~~ | — | — | **旧名（段階1では残置）**。`input-encoder` に統合 | → `TORABO_ENC_SLOTS` |
| `torabo-rot-btn` | 配線 | 両側 | 回転デバイスの押しSW。`-DTORABO_ROT_BTN_STD=`0/1/2（なし/central 直付け P0.19/peripheral split reg 2）、`_EXT=`0/1/2（拡張。ピンは `_EXT_PIN=29`、split は reg 3）、`_PSTD=`0/1・`_PEXT=`0/1（central 受け口）。**4つとも必ず書く** | central 側は `torabo-encoder-live`。**pointing の split より先に置く** |
| ~~`torabo-encoder-btn-local(-ext)` / `-split(-ext)` / `-recv`~~ | — | — | **旧名（段階1では残置）**。`torabo-rot-btn` に統合 | → `TORABO_ROT_BTN_*` |
| `torabo-led-ext-periph` | 配線 | peripheral | peripheral 側の拡張LED。ルールは持たず central の描画を受ける | central に `torabo-led-live` |
| `torabo-ext-rail` | 配線 | 任意（LEDのある半身） | 拡張レール **P0.24 (/POW)** を gpio-hog で上げっぱなしにする。LED のアノード電源 | **拡張パッドと同居禁止**（パッドの `power-gpios` と衝突） |
| `torabo-logdiag` | ユーティリティ | 任意 | 起動ログ取りこぼし対策（大バッファ＋ログ処理遅延）。zmk-usb-logging と併用 | — |

---

## 2. 機能スニペット

BLE でライブ編集する機能は、それぞれ暗号化 GATT サービスを1本持ちます（caps=`e1f4a000` / trackpad=`e1f4ac00` / encoder=`e1f4ad00` / led=`e1f4ae00` / live-feed=`e1f4af00` / timing=`e1f4b000`。macros/combos/trackball も専用サービスあり）。

- **`torabo-macros`** — `&dmac N` で呼ぶ NVS 保存マクロ。中身は Studio の「マクロ」タブから BLE 書き込み（再フラッシュ不要）。`&dmac` はレンジ metadata 付きなので、キーへの割当も Studio 上で完結する（keymap の手編集は不要）。
- **`torabo-combos`** — キー位置の同時押しで behavior を発火するコンボを NVS 保存＋ライブ編集。位置コンボの唯一の所有者なので、keymap に `zmk,combos` ノードを置かないこと（二重所有になる）。
- **`torabo-trackball`** — レイヤー/軸ごとの move/scroll/向き/速度と temp-layer（オートマウスレイヤー）をライブ設定。pointing listener を `ztc_pointer` / `ztc_temp_layer` に差し替える。fail-open なので不正設定でも動きが止まらない。
- **`torabo-trackpad-config`** — トラックパッド設定のストアと GATT だけを有効化（入力経路は差し替えない）。ライブ配線込みで使うなら `torabo-trackpad-live` を使う。
- **`torabo-trackpad-live`** — トラックパッドのライブ設定＋入力配線。ビットマスク `-DTORABO_TP_LIVE=` **1** が自分の拡張パッド（device 1・`&pointing_listener_ext` を張り替え）、**2** が split reg0 で届く相手側パッド（device 0・`&pointing_device_split_listener`）、**4** が split reg1 で届く相手側の2台目＝拡張パッド（device 2・`&pointing_device_split_listener_1`）。OR して使う（両パッド＝`3`、ダブルボール＋ダブル拡張パッド＝`5`）。reg0 がボールの構成ではビット 2 を立てない（ボールはトラックボール側の経路）。device 番号ごとに `CONFIG_ZMK_TRACKPAD_CONFIG_DEV<n>_META` が要る（ビルダーが同時に出す）。listener を張り替えるので、**`input-trackpad-ext` / `input-split-listener` / `torabo-split-recv` より後**に置くこと。v2 ワイヤは1 MTU を超えうるので prepared write（`CONFIG_BT_ATT_PREPARE_COUNT`）も有効化。旧 `torabo-trackpad-live-ext` / `-split` の統合版（旧名は段階1のあいだ残置）。
- **`torabo-trackpad`** — ライブ設定を使わない固定 overlay 版。レイヤー2＝音量、レイヤー3＝縦スクロール等をハードコード。
- **`torabo-encoder-live`** — ロータリーエンコーダのレイヤーごとの CW/CCW/押し込みをライブ割当。回転は sensor 経路・ボタンは input 経路に乗るため keymap 編集は不要。**`torabo-rot-btn` と必ず併用**（§4）。
- **`torabo-led-live`** — 拡張LED を「Xが起きたら色C・パターンP」のルール表で左右別に設定。central が全ルールを保持し、自分のLEDを駆動しつつ peripheral 分を split で押し込む。`CONFIG_ZMK_HID_INDICATORS` も有効化（Caps Lock 表示用）。
- **`torabo-timing`** — キーの「効き」を決める数値をライブ調整。`&mt`（mod_tap）と `&lt`（layer_tap）の tapping-term / flavor / quick-tap / require-prior-idle と positional 系（hold-trigger-key-positions ほか）、および matrix kscan のデバウンス（press/release）。設定は**ノード単位**なので、`&mt` を使う全キーにまとめて効きます。tak-2025/zmk fork の `<zmk/torabo_timing.h>` フック（`__weak`＝既定は従来動作）に強実装を与える形なので、このスニペットを外せば挙動は完全に元通り。デバウンスは相手側に **`torabo-timing-split`** を付ければ左右両方に効きます（付けない場合は central 側のみ）。
- **`torabo-timing-split`** — `torabo-timing` の相方で、**peripheral 行に付けます**。キースキャンは各半身がローカルに回すため、これが無いと central に書いたデバウンス値は反対側に届きません。受け側だけの薄いスニペットで、保存も設定画面も持ちません（central が接続のたびに送り直すので、正は常に1つ）。リンクが繋がるまでの数秒だけ、この半身は devicetree の値で走ります。
- **`torabo-reserved-layers`** — 空の予約レイヤーを N 枚（1〜10、既定10）追加。ZMK Studio が実行時に `add_layer` で確保できる空き枠で、**これが無いと Studio の LAYER「+」が押せません**。枚数は `build.yaml` で指定します:
  ```yaml
    - board: bmp_boost
      shield: torabo_tsuki_lp_right
      snippet: "... torabo-reserved-layers"
      cmake-args: -DDTS_EXTRA_CPPFLAGS="-DTORABO_RESERVED_LAYERS=6"
  ```
  `conf` の `CONFIG_TORABO_RESERVED_LAYERS` は **枚数を作りません**（アプリへ枚数を申告する `torabo-caps` 用）。Zephyr は devicetree を Kconfig より先に処理し、DTS の前処理に `autoconf.h` を渡さないため、overlay の中では `CONFIG_*` が常に未定義になるからです。ビルダーは両方を揃えて出力します。
- **`torabo-caps`** — 「このFWは何ができるか」（バージョン・搭載機能・各機能のワイヤ版・機能ビット）を read-only GATT で自己申告する裏方。アプリは接続時にこれを読み、存在するタブだけを表示する。書き込むものは無い。
  - **相乗り（2026-09-05）**: BLE のバッファ/スタック 7 値（`CONFIG_BT_L2CAP_TX_BUF_COUNT=16` ほか）もこの `.conf` の末尾に入っています。「Studio を BLE で繋いだまま左右 split が張られていると右 central がフリーズする」件の対処で、central に必ず入るスニペットがこれしか無いためです。理由と各値の意味は conf 内のコメントと `docs/COMPATIBILITY.md` §7 に。RAM を約 11KB 使います。`CONFIG_BT_CTLR_DATA_LENGTH_MAX` は **244 が上限**（251 にすると Studio の RPC 応答が ATT MTU 超過で落ちます）。
- **`torabo-live-feed`** — 押下キーとレイヤーを BLE NOTIFY で配信し、デスクトップオーバーレイ Torabo-Float がリアルタイム表示する。クライアントが購読中のみ発火するので未接続なら無コスト。central 専用（レイヤー状態と全体キー位置を知るのは central だけ）。
- **`torabo-rpc-tunnel`** — 独自設定（トラックボール/トラックパッド/マクロ/コンボ/エンコーダ/LED/ライブフィード）を、BLE GATT サービスに加えて **Studio RPC の土管にも流す**。ワイヤは GATT と 1 バイトも変わらないので、アプリ側のコーデックはそのまま使い回せる。これが入っていると **USB 接続でも全タブが読み書きでき**、USB 接続の Torabo-Float にライブフィードが届く。
  - 入れるのは central だけ（RPC の実体は central にしかない）。GATT 側は無変更のまま残るので、既存の BLE クライアントには一切影響しない。
  - この 1 行だけで足りる。各機能の口は `CONFIG_ZMK_*_TUNNEL`（`default y`、このスニペットに `depends on`）なので、載っている機能のぶんだけ自動で開き、載っていない機能は勝手に消える。
  - `torabo-caps` の記述子に `RpcTunnel`（機能 id 9）が増え、アプリはこれを見て経路の有無を判定する。
  - コスト実測（トラックボール central）: FLASH +約1KB / RAM +約6KB（読み出し用 2KB のステージングバッファと、リクエストをその場でデコードするぶん大きくした RPC スレッドスタック）。

---

## 3. 配線スニペット（トポロジー別の土台）

デバイスをハードに繋ぐだけの overlay。単体では機能になりません。

### トラックパッドの土台
- **`input-trackpad-ext`** — 拡張トラックパッド（IQS7211E）を I2C1（SDA P0.17 / SCL P0.21 / RDY P0.31 / POW P0.24）で接続。スクロール慣性込み。役割と種別は define で選びます:

  | define | 値 | 意味 |
  |---|---|---|
  | `TORABO_PAD_EXT_ROLE` | 1 | central 側。listener 同梱でそのまま動く |
  | | 2 | peripheral 側。listener を持たず `zmk,input-split` で central へ送る（central は `input-split-listener`）|
  | `TORABO_PAD_EXT_REG` | 0 | split スロット 0（`ROLE=2` のときだけ意味を持つ）|
  | | 1 | split スロット 1。同じ半身に標準FFCのボール/パッドもある「2台構成」用。**central 側は `torabo-split-recv` に `-DTORABO_SPLIT_RECV_REGS=2`** を付けて受ける。⚠ 同じ半身に `input-split` が2本ある構成は fork zmk（tak-2025/dev、52fe6d1 以降）が必須 |
  | `TORABO_PAD_EXT_KIND` | 1 | 公式 mini パッド（`mini_trackpad_iqs7211e_init`）|
  | | 2 | 自作 00ref/v2 パッド。現状 blob は公式と同値＝no-op（Azoteq ツールで生成したら差し替える）|

  旧 `input-trackpad-ext-split`（段階1では残置）/ `-split-reg1`（削除済）/ `-diy`（残置）はこれに統合されました。

- **`torabo-split-recv`** — central 側の受け口。peripheral が `zmk,input-split` で出す
  pointing を受けます。どのスロットを受けるかはビットマスクで指定します:

  | define | 値 | 意味 |
  |---|---|---|
  | `TORABO_SPLIT_RECV_REGS` | 1 | reg 0。**config リポジトリの `input-split-listener` と同じノード**なので、ビルダーはこのビットを出しません（reg 0 の所有者を1つに保つ）。ext_FW だけで完結させたいときの逃げ道 |
  | | 2 | reg 1。peripheral に pointing が2台ある構成（標準FFC のボール/パッド ＋ 拡張パッド）の2台目。旧 `input-split-listener-reg1` と同じノード名・同じ input-processors |

  順序は `input-split-listener`（reg 0）→ `torabo-split-recv`（reg 1）→
  `torabo-trackpad-live`。回転デバイスの押しSW（reg 2/3）は `torabo-rot-btn` が受け、
  **pointing より先**に置きます。

  > ⚠ **同じ半身に `input-split` が2本ある構成は fork zmk が必須**（tak-2025/dev、52fe6d1 以降）。
  > 上流 zmk は GATT 探索の途中で接続パラメータを書き換えるため、MTU 23 のまま2本目の
  > characteristic が購読されず、そのポインティングが**ビルドは通ったまま**無反応になります
  > （真因確定 2026-09-06）。ビルダーの `west.yml` 出力は既に `tak-2025` remote の
  > `revision: dev` を指しています。

### エンコーダの回転配線
- **`input-encoder`** — EC11（`alps,ec11` ＋ `zmk,keymap-sensors`）。ZMK 標準の sensor 経路なので、torabo-tsuki 独自の機構ではありません。どのコネクタに載っているかは `-DTORABO_ENC_SLOTS` のビットで指定します:

  | ビット | 値 | 意味 | ノード |
  |---|---|---|---|
  | STD | 1 | 自分側の標準FFC（A=P0.18 / B=P0.16）| `status="okay"` |
  | EXT | 2 | 自分側の拡張FPC（A=P0.17 / B=P0.21）| `status="okay"` |
  | PSTD | 4 | 相手側の標準FFC を central で受ける | `status="disabled"` ＋ `sensors` 枠だけ確保 |
  | PEXT | 8 | 相手側の拡張FPC を central で受ける | 〃 |

  OR して 1 本で表します（例: 標準＋拡張の 2 個なら `=3`）。peripheral に載せたら、
  central 側にも同じ snippet を受け口ビット（4 / 8）で載せてください — `sensor_index` は
  グローバルなので、両半身で本数と並びが一致している必要があります。

### 回転デバイスのボタン配線
**回転**は `torabo-encoder-live` が扱い、**押しSW**は `torabo-rot-btn` が GPIO を定義します。
1 本で全トポロジーをカバーし、4 つの define で使い分けます（**使わないスロットも `=0` と明記**）:

| ボタンの位置 | ピン | define | split スロット | central 側で必要 |
|---|---|---|---|---|
| central（標準） | P0.19 | `-DTORABO_ROT_BTN_STD=1` | — | — |
| central（拡張） | P0.29 | `-DTORABO_ROT_BTN_EXT=1`（`_EXT_PIN=29`）| — | — |
| peripheral（標準） | P0.19 | `-DTORABO_ROT_BTN_STD=2` | reg 2 | `-DTORABO_ROT_BTN_PSTD=1` |
| peripheral（拡張） | P0.29 | `-DTORABO_ROT_BTN_EXT=2` | reg **3** | `-DTORABO_ROT_BTN_PEXT=1` |

⚠ **`torabo-rot-btn` は pointing の snippet より前に置くこと。** ZMK の central は
`zmk,input-split` を devicetree 順に購読するので、reg=0 の pointing が先に見つかると
あとから来た reg=2 が購読されず、ボタンが一切届きません（実機確認 2026-09-06: 順を
入れ替えただけで左のボタンが動いた）。

⚠ `_EXT_PIN=31` は公式ダイヤルの押しSW用で **実測されていません**。ビルダーは出しません。

### LED（peripheral 側）
- **`torabo-led-ext-periph`** — peripheral 側の拡張LED（GPIO P1.11/P1.10/P1.02）。ルールは持たず、central が `torabo-led-live` で描画した (色, パターン) を split で受けて光る。

### 拡張レールの電源（LED を光らせる前提）
- **`torabo-ext-rail`** — 拡張レール **P0.24 (/POW)** を gpio-hog（`output-high`, `NRF_GPIO_DRIVE_H1`）で起動時から上げっぱなしにする。LED の共通アノードはこのレールから給電されているので、High でないとカソード側（P1.11/P1.10/P1.02）を叩いても光らない。
  - 拡張**パッド**を載せた半身では**不要**。パッドのドライバが `power-gpios = <&gpio0 24 (GPIO_ACTIVE_HIGH | NRF_GPIO_DRIVE_H1)>` で自分の電源としてレールを上げるため、LED もついでに光る（FFC を抜いていても光るのはこのため）。
  - **⚠ 拡張パッドと同じ半身に載せてはいけない。** パッドのドライバが同じ P0.24 を要求するため、hog と所有権が衝突する。
  - 拡張が **EC11 エンコーダ**（`input-encoder-ext` は機械式で P0.24 を使わない）や **デバイス無し**（LED 基盤だけ）の半身では、誰もレールを上げないので**これが必須**（実機確認 2026-09-08: 右central＝標準トラックボール＋拡張エンコーダ＋LED基盤 で LED が点かなかった）。
  - `CONFIG_GPIO_HOGS=y` を同梱。これが無いと hog ノードは黙って無視される。

---

## 4. 「機能＋配線」の組で使うもの

トラックパッド・エンコーダ・LED は、**機能スニペット単体では動きません**。物理配線とセットです。

- **トラックパッド** = 土台（`input-trackpad-ext` ＋ `-DTORABO_PAD_EXT_*`）＋ 機能（`torabo-trackpad` か `torabo-trackpad-live` ＋ `-DTORABO_TP_LIVE`）
- **エンコーダ** = 配線（`input-encoder` ＋ `-DTORABO_ENC_SLOTS`）＋ 回転のライブ設定（`torabo-encoder-live`、central のみ）＋ ボタン配線（`torabo-rot-btn` ＋ `-DTORABO_ROT_BTN_*`）
- **拡張LED** = central（`torabo-led-live`）＋ peripheral 側があれば（`torabo-led-ext-periph`）＋ **拡張パッドが載っていない半身には `torabo-ext-rail`**（アノード電源 P0.24 を上げる者が他に居ないため）

この組み合わせと左右の割り当ては構成ごとに変わります。手で間違えやすいので、迷ったら
[firmware-builder](https://tak-2025.github.io/torabo-tsuki_ext_FW/) に生成させてください（対応パターンは
[`firmware-builder/PATTERN-MATRIX.md`](../firmware-builder/PATTERN-MATRIX.md)）。

---

## 5. ユーティリティ

- **`torabo-logdiag`** — 起動直後のログ取りこぼし対策。ドライバの早期初期化（例: IQS7211E は POST_KERNEL で ~0.5–1.5s）は USB CDC 接続前に走り、既定 1KB のログバッファから溢れる。ログバッファを 32KB に拡大し、ログ処理スレッドを 8 秒遅延させて、ホストがポートを開くまで何も捨てない。`zmk-usb-logging` と併用。
