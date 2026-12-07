# torabo-tsuki ファームウェアビルダー (v1)

**→ <https://tak-2025.github.io/torabo-tsuki_ext_FW/>**

ブラウザで開くだけで使えます（ビルド・インストール不要）。オフラインで使いたい場合は
[`index.html`](index.html) をダウンロードしてダブルクリックでも同じものが動きます（外部通信ゼロの単一 HTML）。

> **はじめての方へ** — 全体像・関連プロジェクトの入口は紹介ポータル
> **<https://tak-2025.github.io/torabo-fun/>**（[tak-2025/torabo-fun](https://github.com/tak-2025/torabo-fun)）にまとめてあります。

各サイドの**現物のハードウェア構成**（標準FFC・拡張基盤・拡張FFC に付けるデバイス）と、
使いたい**機能**（トラックボール/トラックパッド設定・マクロ・コンボ・ライブフィード・予約レイヤーなど）を
画面で選ぶと、fork に置き換える `build.yaml` / `boards/shields/torabo_tsuki_lp/<shield>.conf` / `config/west.yml`
を生成する**ビルド時の機能登録ジェネレータ**です。

## 使い方

1. 上記の URL をブラウザで開く。
2. 上から順に選ぶ:
   - **構成** — central（トラックボール／設定を統括する側）が左右どちらか。
   - **デバイス名** — ペアリング時に表示される BLE/USB 名。
   - **ハードウェア構成（各サイド）** — 標準FFC 1本 と（拡張基盤を付ければ）拡張FFC 1本に付ける現物。
     標準FFCは1デバイス排他（ボール/パッド/エンコーダは同じピンを奪い合う）。トラックボールは標準FFCのみ（拡張にSPIなし）。
     拡張基盤が FPC+LED なら拡張LEDの使用可否と制御方式（従来固定 / ライブ設定）も選べます。
   - **機能（central に登録）** — トラックボール設定・マクロ・コンボ・トラックパッドのライブ機能割当・
     ライブフィード（Torabo Float 用）・予約レイヤー枚数。
3. 右側に出る生成物を、fork の各ファイルへコピペで置き換える。
   **編集するのはこの3つだけです**（スニペットの実体は `torabo-tsuki_ext_FW` 側にあるので、fork にファイルを足す必要はありません）:
   - `build.yaml`（ルート）
   - `boards/shields/torabo_tsuki_lp/<central shield>.conf`
     — 左右電池残量のBLE中継設定（常時）・アルカリ電池の上限電圧1500mV・予約レイヤーの枚数申告・デバイス名・拡張LEDの実在フラグ・トラックパッドのデバイス素性メタ・
     （必要な構成のみ）USB トンネルの blob 上限。
     電池設定は常時出力し、その他は必要な構成のときだけ出ます（不要なら「追記は不要」と表示されます）。
   - `config/west.yml`（初回のみ）。**追記だけでは足りません。**`remotes:` への `tak-2025` 追加と
     `torabo-tsuki_ext_FW` の追記に加えて、**既存エントリの置き換えが 1〜2 か所**あります:

     ```yaml
     # zmk 本体 — 既存の  - name: zmk / remote: zmkfirmware / revision: v0.3  を削除して置き換え。
     # 常時有効の torabo-rpc-tunnel（RPC subsystem）と torabo-timing
     # （<zmk/torabo_timing.h> のフック）が zmk 本体側の実体を要求するため、上流 v0.3 では
     # 必ずビルドエラーになります。この fork が torabo.proto 入りの zmk-studio-messages も
     # 連れてくるので、messages を自分で書き足す必要はありません。
     - name: zmk
       remote: tak-2025
       revision: dev
       import: app/west.yml

     # IQS7211E ドライバ — トラックパッドを積む構成のみ。
     # 既存の  - name: zmk-driver-iqs7211e / remote: sekigon-gonnoc  を削除して置き換え。
     # press&hold 対応の fork（GPL-3.0 のまま）。上流のままだとビルドは通るのに
     # Studio の「長押し」割当だけが無反応になります。
     - name: zmk-driver-iqs7211e
       remote: tak-2025
       revision: torabo-tsuki
     ```

     > ⚠ **同名の project を2つ書かないこと。** 既存行を消さずに足すと west が
     > `Malformed manifest`（*used twice*）で落ちます。
4. push して GitHub Actions でビルド（ローカルに Zephyr / west の環境がある人は `west build` でも同じものが作れます）。

## このツールの位置づけ

- これは「どの機能をFWに**焼くか**」と「どのスニペットの組み合わせでビルドするか」を決めるもの。
  値（コンボ内容・速度・LEDルール・キーの効きなど）は焼いた後に **BLE / USB でライブ編集**します
  （[Torabo Studio](https://github.com/tak-2025/Torabo-Studio)）。
- 焼く機能そのものを変える／ハード構成を変えるときだけ**再ビルド＋再フラッシュ**が必要です。
- 構成に応じた overlay/CONFIG の組み合わせ（トポロジー）を自動で解決するので、手作業のスニペット選定を省けます。
  対応する物理パターンの全列挙・buildability の source-of-truth は [`PATTERN-MATRIX.md`](PATTERN-MATRIX.md)。

## ビルド可否バッジ（Tier）

出力の先頭に、選んだ構成がいまビルドできるかのバッジが出ます。

**UI で作れる構成はすべて BUILDABLE-NOW（今すぐ焼ける）です。**
バックログにあった未実装スニペット（拡張FFCエンコーダ・エンコーダボタンなど）はすべて
実装済みで、「FW未実装に依存（ビルド不可）」バッジが出る組み合わせはもうありません
（バッジの仕組みは、将来また未実装の依存が増えたときのために残してあります）。

> **2026-09-20: 「peripheral にポインティングデバイス2台」は作れます（統合方式）。**
> 2026-09-19 にいったん削除した reg=1 の双子スニペット（`input-trackpad-ext-split-reg1` /
> `input-split-listener-reg1`）は復活させず、統合スニペットの define で受け口を用意しました:
> peripheral 側は `input-trackpad-ext` ＋ `-DTORABO_PAD_EXT_REG=1`、central 側は
> `torabo-split-recv` ＋ `-DTORABO_SPLIT_RECV_REGS=2`（reg 0 は従来どおり config リポジトリの
> `input-split-listener`）。これで「ダブルボール＋ダブル拡張パッド」が選べます。
>
> ⚠ **同じ半身に `input-split` が2本ある構成は、フォーク版 zmk（`tak-2025/dev`、52fe6d1 以降）が必須です。**
> 上流 zmk は GATT 探索の途中で接続パラメータを書き換えるため、MTU 23 のまま2本目が購読されず、
> そのポインティングが**ビルドは通ったまま**無反応になります。ビルダーの `west.yml` 出力は
> 既にこの fork を指しています。

> ⚠ **ビルドできる＝実機検証済み、ではありません。** 多くの構成は**未実機検証**です。
> 検証状況は [`PATTERN-MATRIX.md`](PATTERN-MATRIX.md) を参照してください。

## 対応している機能・構成（v1）

v0 から拡張され、以下が実装済みです（いずれも `default n`、スニペットで個別に ON/OFF）:

- **ポインティングデバイス** — トラックボール／ミニトラックパッド（標準FFC・拡張FFC）。
  central 直結・peripheral からの split 中継（拡張パッドの split エクスポート含む）に対応。
  peripheral 1 台につきポインティングは **2 個まで**（標準FFC = reg 0、拡張FPC = reg 1）。
  2 個構成は central 側に `torabo-split-recv`（`-DTORABO_SPLIT_RECV_REGS=2`）が付き、
  フォーク版 zmk が必須です（上記の警告を参照）。
- **4方向スイッチ** — sekigon 公式モジュール（`zmk-driver-kscan-4-direction-switch`）を
  **左右どちらの標準コネクタにも**。上下左右＋押し込みの5接点が、キーマトリクスの末尾に
  5キーの行として増えます（L 66→71 / M 52→57 / S 44→49）。
  他のモジュールと違い **キー数が変わる**ので、`keymap.keymap` の1レイヤーのキー数を合わせ、
  UI の「キーボードサイズ」も実機に合わせてください（予約レイヤーへは `-DTORABO_RL_KEYS=<n>` が出ます）。
  キーボード全体で1個まで（増える行は row 5 ただ1行で、左右が同じ位置を奪い合うため）。
  **snippet の実体は config リポジトリ側**（`snippets/kscan-4-direction-switch/` と
  `snippets/kscan-4-direction-switch-central/`）にあります — 公式実装は GPL-3.0、ext_FW は MIT のため
  同梱せず、ビルダーは名前を書くだけです。ドライバ指定は `config/west.yml` 出力に含まれます。
- **ロータリーエンコーダ（EC11）** — 回転（標準/拡張FFC）＋ボタン押下を、central 直結・peripheral split の両方で。
  回転は ZMK 標準の sensor 経路、ボタンは input 経路に乗るため keymap/transform の改造は不要。レイヤーごとの割当は Studio でライブ編集。
- **高分解能ダイヤル（公式）** — sekigon 公式 `zmk-driver-hires-dial` を使う方式。
  **config リポジトリの `feat/input-hires-dial` ブランチを選んだときだけ**選択肢に出ます
  （snippet `input-hires-dial` / `split-input-hires-dial` は config リポ側にあり、ext_FW には同梱しません）。
  押しSWがマトリクスに1キー増えるので、キー数は L 66→67 / M 52→53 / S 44→45（4方向スイッチと併用なら +6）。
  回転・押下の割当は **Studio のキーマップ編集**で行います（専用タブはありません）。EC11 とは併用できません。
- **トラックボール／トラックパッド設定** — レイヤー/軸ごとの move・scroll・速度・離散エンコーダ役割・慣性スクロール（coast）などを BLE / USB でライブ設定。
- **拡張ステータスLED** — ルール設定式（`torabo-led-live`＋相手側に `torabo-led-ext-periph`）。Studio の LED タブでライブ編集。
- **カスタムマクロ（`&dmac`）／ダイナミックコンボ** — NVS 保存＋ライブ編集。
- **ライブフィード（`torabo-live-feed`）** — キー押下・レイヤー状態を PC の [Torabo Float](https://github.com/tak-2025/Torabo-Float) オーバーレイへ push（BLE NOTIFY／トンネル対応 FW なら USB でも）。central 専用・未購読時ゼロコスト。
- **予約レイヤー** — 空レイヤーを N 枚（1〜10、既定 10）追加（ZMK Studio の実行時 add_layer 用の空き枠）。
  枚数は `build.yaml` の `cmake-args`（本体）と `.conf` の `CONFIG_TORABO_RESERVED_LAYERS`（申告用）に
  同じ値で出力されます。**両方必要**です。
  1枚あたりのキー数は `cmake-args` の `-DTORABO_RL_KEYS=<n>` で渡ります（UI の「キーボードサイズ」＋
  4方向スイッチ（+5）＋公式ダイヤル（+1）の有無で 44/45/49/50/52/53/57/58/66/67/71/72 のいずれか）。
  keymap の1レイヤーのキー数と一致しないと **ビルドは通ったまま**実機でキーがずれます。
  なお `cmake-args` の `-D` が複数になるときは `-DDTS_EXTRA_CPPFLAGS="-DA=1;-DB=2"` のように
  **セミコロン区切り**で出ます。CMake のリストとして 1 要素ずつ cpp の引数になるためで、
  空白区切りだと先頭の `-D` しか効きません。

## スニペット名 ＋ define（2026-09-19〜）

「どのコネクタに、どの役割でデバイスが載っているか」は、**スニペット名ではなく
`cmake-args` の `-DTORABO_*`** が表します。以前は役割ごとに名前が分かれていました
（`input-encoder` / `-ext` / `-recv` / `-ext-recv` の 4 本など）が、ビルダーは今
1 本のスニペット ＋ 値を出します:

| スニペット | define | 旧スニペット |
|---|---|---|
| `input-encoder` | `TORABO_ENC_SLOTS`（1 STD / 2 EXT / 4 PSTD / 8 PEXT のビットマスク）| `input-encoder` / `-ext` / `-recv` / `-ext-recv` |
| `torabo-rot-btn` | `TORABO_ROT_BTN_STD` / `_EXT`（0 なし・1 central 直付け・2 peripheral split）／ `_PSTD` / `_PEXT`（central 受け口）／ `_EXT_PIN`（29）| `torabo-encoder-btn-local(-ext)` / `-split(-ext)` / `-recv` |
| `input-trackpad-ext` | `TORABO_PAD_EXT_ROLE`（1 central / 2 peripheral）／ `_REG`（0/1 split スロット）／ `_KIND`（1 公式 / 2 自作）| `input-trackpad-ext` / `-split` / `-split-reg1` / `-diy` |
| `torabo-split-recv` | `TORABO_SPLIT_RECV_REGS`（1 reg0 / 2 reg1 のビットマスク。ビルダーは reg1 ぶん＝2 だけ出す）| `input-split-listener-reg1` |
| `torabo-trackpad-live` | `TORABO_TP_LIVE`（1 自分の拡張パッド / 2 split reg0 / 4 split reg1 のビットマスク）| `torabo-trackpad-live-ext` / `-split` |

旧スニペットは段階 1 のあいだ残っています（reg=1 の 2 本は削除し、上表の統合方式に置き換え済み）ので、
既存の `build.yaml` はそのままビルドできます。ただし**ビルダーは新方式しか出しません**。
値の意味と完全な対応表は [`../docs/COMPATIBILITY.md` §14](../docs/COMPATIBILITY.md)。

## config リポジトリの種類（master / feat）

UI の先頭で、キーボード本体（config リポジトリ）が上流 `master` か
`feat/input-hires-dial` かを選びます。ext_FW 自体はどちらでも動きます。違うのは
**config リポ側にしか無い snippet** の有無です。

| | master | feat/input-hires-dial |
|---|---|---|
| 公式ダイヤル（`input-hires-dial` / `split-input-hires-dial`）| 選べない | 選べる |
| 4方向スイッチ | **central 側のみ**（相手側レイアウト snippet `kscan-4-direction-switch-central` が無いため）| 左右どちらでも |

**チェックボックスに出ない「常時有効」の3つ**（構成によらず必ず出力されます）:

- **機能記述子（`torabo-caps`）** — 「このFWは何ができるか」を read-only GATT で自己申告。
  Torabo Studio が接続時に読み、**存在する機能のタブだけ**を表示する。
- **USB トンネル（`torabo-rpc-tunnel`）** — 独自設定を Studio RPC にも流す汎用トンネル。
  これがあると **USB 接続でも全タブが読み書きでき**、USB 接続の Torabo Float にライブフィードが届く。
  BLE GATT は無変更のまま並存。載っている機能のぶんだけ自動で口が開きます。central 専用。
  トンネルは機能ごとの **READ 全長をそのまま1個の blob に載せる**（切り詰めない）ので、
  blob バッファは「一番長い機能の READ 長」以上でなければ、その機能の READ だけが恒久エラーになります。
  ビルダーは選んだ構成から各機能の READ 長を見積もり、`CONFIG_ZMK_STUDIO_TORABO_TUNNEL_BLOB_MAX_SIZE`
  の既定 2048 B を超える構成のときだけ、512 B 単位に切り上げた値を理由コメント付きで conf に出力します
  （足りる構成では**何も出しません**）。見積り式は FW の実体と同じもので、効くのは実質トラックパッドだけです
  — `6 + 台数 × (5 + 総レイヤー数 × 38)`（`tp_wire_len_for()`、READ は常に v3・最大レイヤー数で返る）。
  総レイヤー数は keymap の基本レイヤー（ビルダーからは見えないので 10 枚を前提）＋予約レイヤー枚数。
  パッド 3 台以上でこの既定を超えます（例: 4 台・20 レイヤーで 3066 B → `=3072` を出力）。
  次に長いのはマクロの 1964 B 固定で、これは既定に収まります。
- **タイミング／タップ反応（`torabo-timing` ＋ peripheral の `torabo-timing-split`）** —
  `&mt` / `&lt` の tapping-term・flavor・quick-tap・require-prior-idle と positional 系、
  および kscan のデバウンスを Studio からライブ調整。central に本体、peripheral に受け側を
  対で出力するので、デバウンスは**左右どちらの半身にも**効きます。

後ろ2つは **zmk 本体の fork（`tak-2025/zmk` の `dev`）が必須**です。ビルダーの `config/west.yml`
出力にその置き換えも含まれています。

## 仕組み（拡張ポイント）

`index.html` 内の **snippet レジストリ**（`SNIP` / トポロジー合成ロジック）と buildability 分類器で全出力が決まります。
これは [`PATTERN-MATRIX.md`](PATTERN-MATRIX.md) §0/§2/§3 と一対一で対応しており、機能や配線を増やすときは
両方を合わせて更新します。ロジックは将来 Torabo Studio 側のタブへ移植できる構造です。

## v1 時点の注意

- **UI で作れる構成はすべてビルドできますが、多くは未実機検証です。**
  特に peripheral 側の拡張FFCエンコーダ（PEXT 受け口）と公式ダイヤルは実装のみで、
  実機での確認が済んでいません。詳細は [`PATTERN-MATRIX.md`](PATTERN-MATRIX.md)。
- **保存した設定（localStorage）は 2026-09-19 に一度リセットされます。** スニペット統合で
  選択肢と出力が変わったため、保存キーの版を v2 に上げました。前の選択は復元されません。
- マクロの `&dmac N` 配置は手動（keymap 編集は別途）。トラックボール/パッド/エンコーダ/LED/予約レイヤーは keymap 改造不要。
- **4方向スイッチだけは keymap の改造が必要です。** 1レイヤーあたり末尾に 5 キー（上/下/左/右/押し込み）を足してください。
  また 4方向スイッチは **実機未検証**です（P0.19/18/16/20 の実配線と、LEFT = UP+DOWN の2本組み合わせの意味が未確認）。
- **コンボは keymap に `combos{}` を書かないこと。** ダイナミックコンボ（`torabo-combos`）を使う構成では、
  純正の `combos{}` ブロックと二重所有になりビルド不能・競合の原因になります。値は焼いた後 BLE / USB で編集します。
- **デバイス名を変えたら再ペアリングが必要です。** ホストは旧名をキャッシュするため、各ホストで既存のペアリングを
  削除してから再ペアリングしてください（再ビルド＋再フラッシュも必要）。16文字を超える名前は広告パケットに収まらず、
  一部ホストで表示が切れることがあります（27文字超は `CONFIG_BT_DEVICE_NAME_MAX` も自動出力）。
- **生成AIを用いて作成しており、動作を保証しません。** 各自の構成で必ず動作確認のうえご利用ください。
