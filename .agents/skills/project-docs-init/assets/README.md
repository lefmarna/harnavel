<!-- app:overview:start -->

# {{PROJECT_NAME}}

{{PROJECT_OVERVIEW}}
<!-- app:overview:end -->

## 技術構成

| Layer          | Technology                                                             |
| -------------- | ---------------------------------------------------------------------- |
| Backend        | Laravel 13, PHP 8.5, Fortify                                           |
| Frontend       | React 19, Inertia v3, TypeScript                                       |
| Styling        | Tailwind CSS v4, Radix UI                                              |
| Testing        | Pest v5, Playwright, Vite+ (`vp test`)                                 |
| Infrastructure | Local: Docker (Nginx, MariaDB, Mailpit) / Deploy: Cloudflare + XServer |

## セットアップ

必要なツールは Docker Compose、`mise`、`jq`、`rsync` です（`jq` と `rsync` は単体テストで使います）。worktree の準備を自動化したい場合は Orca も使えます（`git worktree` でも開発できます）。デプロイした環境の Cloudflare 設定を確認する場合は、公式 CLI の [`cf`](https://developers.cloudflare.com/cf/get-started/) を入れて[読み取り専用でログイン](docs/infrastructure.md#reading-the-settings-with-cf)します。

Docker を起動してから、リポジトリを clone してセットアップを実行します。

```bash
git clone <リポジトリの URL>
cd <リポジトリのフォルダ>
mise trust
mise run setup
mise run dev:info
```

表示された Web の URL をブラウザで開き、画面が表示されれば準備完了です。フロントエンドを編集するときは `pnpm dev` を起動します（開く URL はそのままです）。

<!-- app:development:start -->
{{APP_DEVELOPMENT_NOTES}}
<!-- app:development:end -->

## worktree で開発する

作業ごとにブランチと worktree を作って進めます。分岐元は `develop`（`develop` がない場合は `main`）です。ブランチ運用や CI の詳細は [docs/branches-and-ci.md](docs/branches-and-ci.md) を参照してください。

- **`git worktree` を使う場合**: 最初に clone したフォルダ（メイン worktree）から worktree を作り、そのフォルダで `mise trust` と `mise run setup` を実行します。作業を終えて片付けるときは、先に追加 worktree で `mise run worktree:remove` を実行してから `git worktree remove` でフォルダを削除します。
- **Orca を使う場合**: メイン worktree を Orca に登録しておくと、worktree の作成時に `mise run setup`、アーカイブ時に `mise run worktree:remove` が自動で実行されます。

作業時は次の点に注意してください。ポートの割り当てや共有しないファイルのルールは [docs/worktree-development.md](docs/worktree-development.md) にまとめています。

- メイン worktree には共有データベースのデータがあるため、移動したり削除したりしないでください。
- ブラウザの Cookie はポートごとに分かれません。worktree ごとにブラウザのプロファイルを分けてください。
- `mise run worktree:remove` は、その worktree のデータベースとコンテナを削除します。残したいデータがあれば先に退避してください。

## 主なコマンド

すべてのタスク一覧は `mise tasks` で確認できます。

| コマンド                  | 内容                                                                                            |
| ------------------------- | ----------------------------------------------------------------------------------------------- |
| `mise run up`             | この worktree のコンテナを起動します（共有の MariaDB と Mailpit も一緒に起動します）            |
| `mise run dev:info`       | この worktree の接続先 URL とデータベース名を表示します                                         |
| `pnpm dev`                | フロントエンドの開発サーバー（Vite）を起動します                                                |
| `mise run test`           | バックエンドのテスト（Pest）を実行します                                                        |
| `pnpm fix`                | フロントエンドの Lint 自動修正とコード整形を行います                                            |
| `mise run verify:backend` | PHP の整形（Pint）、静的解析（Larastan）、テストをまとめて実行します                            |
| `pnpm types:check`        | TypeScript の型をチェックします                                                                 |
| `pnpm test:e2e`           | ブラウザでの E2E テスト（Playwright）を実行します                                               |
| `pnpm lint:docs`          | Markdown ファイル内のリンク切れを確認します                                                     |
| `mise run down`           | この worktree のコンテナを停止して削除します（データベースのデータは残ります）                  |
| `mise run infra:stop`     | 共有の MariaDB と Mailpit を停止します（先にすべての worktree で `mise run down` を実行します） |

## ドキュメント

- [AGENTS.md](AGENTS.md): AI エージェント向けの入口とルール
- [GLOSSARY.md](GLOSSARY.md): ドメイン用語集
- [docs/testing-as-spec.md](docs/testing-as-spec.md): テストの役割分担とミューテーションテストの方針
- [docs/logging-guidelines.md](docs/logging-guidelines.md): ログと通知の運用ルール
- [docs/infrastructure.md](docs/infrastructure.md): Cloudflare と XServer の運用前提とサーバー設定
- [docs/worktree-development.md](docs/worktree-development.md): 共有の開発環境と worktree の管理
- [docs/branches-and-ci.md](docs/branches-and-ci.md): ブランチ運用、CI、依存関係や脆弱性の更新
- [docs/circleci.md](docs/circleci.md): CircleCI の設定
- [docs/adr/README.md](docs/adr/README.md): 設計判断の記録（ADR / Template ADR）
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md): 第三者由来のコードと文書のライセンス

<!-- app:notices:start -->
{{APP_NOTICES}}
<!-- app:notices:end -->
