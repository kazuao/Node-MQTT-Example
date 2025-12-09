# dotenv で `.env` を暗号化して共有する手順

## 目的
- API キーやシークレットを平文の `.env` で配布せず、安全に共有するための手順をまとめる。

## 前提
- Node.js + pnpm 環境。
- 依存: 実行時に `dotenv`、暗号化用に `dotenv-vault`。
- `.gitignore` に `.env`、`.env.*`、`.env.me`、（必要なら）`.env.keys` を入れる。`.env.vault` と `.env.example` はコミットして構わない。

## 推奨: dotenv-vault を使う方法
1. 依存を追加  
   ```sh
   pnpm add dotenv
   pnpm add -D dotenv-vault
   ```
2. 初期化 (一度だけ)  
   ```sh
   pnpm dlx dotenv-vault new
   ```  
   `.env.vault` が作成され、`DOTENV_VAULT` が書き込まれる。
3. ログインして認証ファイルを作成 (初回のみ)  
   ```sh
   pnpm dlx dotenv-vault login
   ```  
   `.env.me` (CLI 用の認証情報) が生成される。Git には含めない。
4. 環境変数を更新したら暗号化を再生成  
   - `.env` や `.env.production` などを編集したら以下で再暗号化する。  
   ```sh
   pnpm dlx dotenv-vault build
   ```  
   これで `.env.vault` が最新化されるのでコミットする。
5. 復号キーの共有  
   ```sh
   pnpm dlx dotenv-vault keys
   ```  
   必要な環境 (development / production など) の `DOTENV_KEY` を安全な経路で共有する。  
   - v1.27 では `.env.keys` ファイルは自動生成されない。どうしてもファイルで控えたい場合だけ `pnpm dlx dotenv-vault keys > .env.keys` のようにリダイレクトする (推奨はしない)。
6. 実行時の読み込み  
   - `DOTENV_KEY` を設定して起動すると、dotenv (v16 以降) が `.env.vault` を自動復号する。  
   ```sh
   DOTENV_KEY="dotenv://:key_xxx@dotenv.org/vault/.env.vault?environment=development" \
     node -r dotenv/config index.js
   ```  
   - CI/CD では `DOTENV_KEY` をシークレットとして登録し、`.env.vault` をリポジトリから取得するだけで良い。
7. 内容を確認したいとき  
   - `DOTENV_KEY=... pnpm dlx dotenv-vault open` で復号後の内容を表示できる。どうしても平文ファイルが必要ならリダイレクトして `.env` を作成し、確認後はすぐ削除する。

## 受け取る側（利用者）の最小手順
1. 依存を入れる: `pnpm install`
2. 安全な経路でもらった `DOTENV_KEY` を環境変数に設定する（`.env.keys` や `.env.me` は不要）  
   - 例: `export DOTENV_KEY="dotenv://:key_xxx@dotenv.org/vault/.env.vault?environment=development"`
3. アプリを起動する  
   - 例: `DOTENV_KEY="dotenv://:key_xxx@dotenv.org/vault/.env.vault?environment=development" node -r dotenv/config index.js`
4. 中身を確認したい場合だけ `DOTENV_KEY=... pnpm dlx dotenv-vault open` を使う  
   - 環境変数を更新したい場合は、作成側と同じく `login` → `push`/`build` などの手順が必要
5. おまけ: 「original」など独自の環境を追加したい場合  
   - 例: `.env.original` を作成してから `pnpm dlx dotenv-vault build` を実行すると、`.env.vault` に `DOTENV_VAULT_ORIGINAL` が追加される。  
   - 復号するときは `environment=original` を含む `DOTENV_KEY` を共有・設定する。

## 簡易代替 (OpenSSL を使う場合)
- CLI を追加したくない場合の最低限の手順。
1. 暗号化  
   ```sh
   openssl aes-256-cbc -pbkdf2 -iter 100000 -salt \
     -in .env -out .env.enc
   ```  
   パスフレーズは別経路で共有。
2. 復号  
   ```sh
   openssl aes-256-cbc -d -pbkdf2 -iter 100000 \
     -in .env.enc -out .env
   ```
3. 実行時  
   - 復号後に `node -r dotenv/config index.js` のように通常通り読み込む。使用後は平文 `.env` を削除する。

## 運用メモ
- `.env` や復号済みファイルは Git に含めない。
- キー共有は 2 系統 (チャット + 電話など) の別経路で行う。
- 環境ごとにファイルを分けるより、`.env.vault` にまとめて `DOTENV_KEY` を切り替える方が管理しやすい。
- `.env.keys` を自動生成する旧手順は現行バージョンでは廃止されている。
