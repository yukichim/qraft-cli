# 💻 Qraft CLI

> ターミナルから仕様管理・テスト結果登録・ドメイン知識の探索を行うコマンドラインツール

## インストール

```bash
# npm（グローバルインストール — 推奨）
npm install -g @qraft-cli/cli

# npx（インストール不要）
npx @qraft-cli/cli <command>

# モノレポ内からビルド
pnpm install
pnpm --filter @qraft-cli/cli build
```

## 初期設定

CLI の設定を初期化します。

```bash
qraft init
```

以下の情報を対話形式で入力します。

| 設定項目 | 説明 |
|----------|------|
| **API URL** | Qraft サーバーの URL（例: `https://your-qraft.vercel.app`） |
| **API Key** | API キー（`dlk_` で始まる文字列） |
| **Project ID** | 対象プロジェクトの UUID |

設定情報はローカルに保存され、以降のコマンドで自動的に使用されます。

## コマンド一覧

### `qraft init`

対話形式のセットアップウィザードです。接続確認を行い、設定を保存します。

```bash
qraft init
```

### `qraft specs [search]`

仕様書の一覧表示・検索を行います。

```bash
# 全仕様書の一覧
qraft specs

# キーワードで検索
qraft specs "authentication"

# タイプとステータスでフィルタ
qraft specs --type functional --status approved

# 結果件数を制限
qraft specs --limit 5
```

**オプション:**

| フラグ | 説明 |
|--------|------|
| `--type <type>` | 仕様タイプでフィルタ（例: `functional`, `technical`） |
| `--status <status>` | ステータスでフィルタ（`draft`, `review`, `approved`, `deprecated`） |
| `--limit <n>` | 最大取得件数 |

### `qraft test report`

テスト結果を JSON ファイルまたは標準入力から登録します。

```bash
# ファイルから登録
qraft test report --suite-id <uuid> --file results.json

# 標準入力から登録（テストランナーからのパイプ）
cat results.json | qraft test report --suite-id <uuid>

# メタデータ付きで登録
qraft test report \
  --suite-id <uuid> \
  --file results.json \
  --triggered-by ci \
  --github-run-id 12345
```

**オプション:**

| フラグ | 説明 |
|--------|------|
| `--suite-id <id>` | **（必須）** テストスイートの UUID |
| `--file <path>` | JSON 結果ファイルのパス |
| `--triggered-by <trigger>` | トリガー元（例: `ci`, `manual`） |
| `--github-run-id <id>` | GitHub Actions の Run ID |

**JSON フォーマット:**

```json
[
  {
    "testCaseId": "uuid",
    "status": "passed",
    "durationMs": 120,
    "errorMessage": null
  }
]
```

### `qraft glossary [search]`

ドメイン用語集の閲覧・検索を行います。

```bash
# 全用語の一覧
qraft glossary

# キーワードで検索
qraft glossary "payment"

# カテゴリでフィルタ
qraft glossary --category billing
```

**オプション:**

| フラグ | 説明 |
|--------|------|
| `--category <cat>` | 用語カテゴリでフィルタ |

### `qraft domain context <name>`

エンティティまたは用語のドメインコンテキストを完全に取得します。関連エンティティ・用語集・ビジネスルール・仕様書・テストが含まれます。

```bash
qraft domain context User
qraft domain context "Payment Method" --depth 2
```

**オプション:**

| フラグ | 説明 |
|--------|------|
| `--depth <n>` | 関連のたどる深さ |

## 設定ファイル

CLI の設定はホームディレクトリに保存されます。設定の作成・更新は `qraft init` を実行してください。

## ライセンス

[MIT](../../../LICENSE)
