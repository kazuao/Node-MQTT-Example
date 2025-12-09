# CocoaMQTT 最小動作確認計画（iPad + Node.js）

作成日: 2025-12-08 JST

## 目的（最小ゴール）

- iPad（Swift / CocoaMQTT）で **MQTT 接続・Subscribe・Publish・受信** ができることを確認する
- **バックグラウンド常時接続要件は対象外**（前景中の動作確認に限定）

## 成功条件（Definition of Done）

1. iPad アプリがブローカーへ接続できる（ConnAck を受け取れる）
2. iPad が `demo/push` を Subscribe できる
3. Node.js から `demo/push` に Publish したメッセージを iPad が受信できる
4. iPad から `demo/echo` に Publish したメッセージを Node.js が受信できる

---

## 全体アーキテクチャ（最小構成）

- **MQTT Broker**（ローカル / LAN 内）
- **バックグラウンド（テストクライアント）**：Node.js（Subscribe/Publish できればよい）
- **フロントエンド**：iPad アプリ（CocoaMQTT）

---

## フェーズ 0：前提整理（30 分）

- 対象端末：iPad **実機** or **Simulator**
- ブローカー配置：Mac / 別サーバ / LAN 内 PC
- 通信方式：まずは **TCP（1883）/ 認証なし**で疎通優先（TLS は後回し）

**事前切り分け（推奨・15 分）**

- まずは同一マシン上で Node.js クライアント同士で publish/subscribe してブローカー疎通を確認（ネットワーク由来の問題を排除）

**決めるもの**

- Broker の `host` / `port`
  - host は環境ごとに差し替えられる形（CLI 引数・環境変数・設定ファイルなど）で運用する
  - port は **1883 で確定**（Node/iPad 双方で同一設定を持つ）
- Topic 2 本：
  - `demo/push`（Node → iPad）
  - `demo/echo`（iPad → Node）
- QoS：まずは **QoS0**（または QoS1）で固定

---

## フェーズ 1：MQTT ブローカー起動（1〜2 時間）

### Mosquitto をローカル起動

- インストール例：`brew install mosquitto`
- 起動例：`/opt/homebrew/sbin/mosquitto -c /opt/homebrew/etc/mosquitto/mosquitto.conf`
- CLI 疎通確認例：
  - サブスクライブ：`mosquitto_sub -h <host> -p 1883 -t demo/push`
  - パブリッシュ：`mosquitto_pub -h <host> -p 1883 -t demo/push -m "hello"`

**Mosquitto 手順詳細**

1. インストール（Homebrew）：`brew install mosquitto`
2. 設定確認：`/opt/homebrew/etc/mosquitto/mosquitto.conf` に `allow_anonymous true` があるか確認（なければ追記）
3. 起動：`/opt/homebrew/sbin/mosquitto -c /opt/homebrew/etc/mosquitto/mosquitto.conf`（常駐なら `brew services start mosquitto`）
4. リッスン確認：`lsof -i :1883` で `LISTEN` を確認
5. 疎通テスト（別ターミナル 2 本）
   - sub：`mosquitto_sub -h 127.0.0.1 -p 1883 -t demo/push`
   - pub：`mosquitto_pub -h 127.0.0.1 -p 1883 -t demo/push -m "hello"`
6. Node クライアント実行：`.env` の `BROKER_HOST` を `127.0.0.1`（iPad 実機なら Mac の LAN IP）に設定し、`node client.js` を実行

**成果物**

- ブローカーの接続先が確定（host/port）
- ローカルから publish/subscribe が通る（最低 1 手段でよい）

---

## フェーズ 2：トピック設計の固定（30 分）

- `demo/push`：Node から iPad に送る
- `demo/echo`：iPad から Node に送る

ルール（最小）

- 文字列を **完全一致**させる（大小文字や `/` を含めて）

---

## フェーズ 3：Node.js クライアント（最小）作成（1〜2 時間）

### 役割

- 起動時にブローカーへ接続
- `demo/echo` を Subscribe → 受信したらログ出力
- `demo/push` に Publish（手動トリガ or 定期）

**実装方針**

- “動けば OK” なので HTTP サーバ化は不要（CLI のような常駐プロセスで十分）

**準備と実行例（ノンコーディング手順のメモ）**

- 依存準備（pnpm 推奨）：`corepack enable pnpm`（初回のみ）→ `pnpm init -y && pnpm add mqtt dotenv`
- 設定手段（Node 側）：`.env` に接続先を記述（例）
  ```
  BROKER_HOST=192.168.x.x   # Mac の LAN IP
  BROKER_PORT=1883          # 固定
  PUBLISH_INTERVAL=5s       # 任意（必要なら）
  ```
  - `client.js` の先頭で `require('dotenv').config()` を呼んで .env を読み込む前提。
- 実行方法の一例：`.env` を置いたディレクトリで `node client.js --interval 5s`（`PUBLISH_INTERVAL` を使う実装なら `--interval` は省略可）
- ログに `connected` / `subscribed demo/echo` / `message demo/echo <payload>` が出れば OK

**成果物**

- Node を起動すると Subscribe 状態になり、送受信がログで確認できる

---

## フェーズ 4：iPad アプリ（CocoaMQTT）最小実装（2〜4 時間）

### CocoaMQTT 導入（SPM）

- ライブラリ URL：`https://github.com/emqx/CocoaMQTT.git`（CocoaMQTT）
- 手順：Xcode > Project > Package Dependencies > `+` > 上記 URL を入力 → Add Package → 追加を確認
- 対応 OS：iOS 12 以上（既定設定で OK）

### 最小構成で用意するファイル

- `AppDelegate.swift` / `SceneDelegate.swift`：テンプレートのまま
- `Info.plist`：ブローカーが ws/http なら ATS 例外を追加（MQTT/TCP だけなら通常不要）
- `Config.plist` または `Config.swift`：`host` / `port` / `clientId` / `topic` を外出し
- `MQTTService.swift`：CocoaMQTT の生成・接続・subscribe/publish・デリゲート受け渡しのラッパ
- `MQTTViewModel.swift`：UI とサービスの橋渡し（状態管理、受信メッセージ保持）
- `Main.storyboard` もしくは `ContentView.swift`：接続ボタン、トピック入力、送信フィールド、ログ表示を最低限配置
- （任意）`LogStore.swift`：送受信ログをリングバッファで保持

### 実装順（重要）

1. SPM で CocoaMQTT 導入
2. 接続情報（host/port/clientId）を設定
   - host は plist / UserDefaults / 設定画面などで外部設定できる形にする
   - port は 1883 固定（host とセットで同一箇所に設定項目を用意）
3. `connect()` 実行
4. **接続完了イベント（ConnAck）後**に `demo/push` を Subscribe
5. UI（ボタン等）で `demo/echo` に Publish
6. 受信イベントでログ出力（画面表示は任意）

**成果物**

- iPad 側で connect/subscribe/publish/受信が確認できる

---

## フェーズ 5：E2E 疎通テスト（1 時間）

### テストケース

1. Node → `demo/push` に Publish → iPad 受信
2. iPad → `demo/echo` に Publish → Node 受信
3. ブローカー再起動後の挙動確認（まずは手動再接続で OK）

**ログ確認ポイント**

- ConnAck 受信ログ（iPad）
- `subscribe demo/push` 成功ログ（iPad）
- `publish demo/push` / 受信 payload ログ（iPad 側）
- `publish demo/echo` / 受信 payload ログ（Node 側）

**成果物**

- 成功条件 1〜4 が満たされる

---

## フェーズ 6：任意の改善（必要になったら）

- QoS を 1 にして挙動確認（重複の可能性を理解し、必要なら冪等処理）
- retain の検討（状態通知に有効、イベントには通常不要）
- 認証/TLS（運用要件がある場合はセキュリティ担当等の専門家に確認）
- keepalive/timeout の初期値確認（例：keepalive 60s、接続ロス検出の実験）
- 自動再接続 ON/OFF の挙動比較（UI トリガーで再接続するか、ライブラリに任せるか）

---

## ありがちな落とし穴（最初にチェック）

- iPad 実機からは **localhost に接続できない**（Mac 上のブローカーは Mac の LAN IP を使う）
- 同一 Wi-Fi でもファイアウォール等で 1883 が閉じていると接続できない
- まずブローカー単体で疎通確認してからアプリに進む（切り分け効率が良い）
