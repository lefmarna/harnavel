# Harnavel

**日本語** | [English](README.en.md)

**AI エージェントと開発し、安全に、低コストで複数のアプリを運用する。**

Harnavel（ハーナベル）は、Laravel 13 と Inertia React のアプリを AI エージェントと開発し、Cloudflare と XServer で運用するためのテンプレートです。手元の開発環境、自動検査、セキュリティ対策、デプロイまでをひとまとめに備えています。作者個人の開発基盤として随時更新しているため、互換性や安定性は保証しません。

セットアップや運用の手順は **[利用ガイド（Wiki）](https://github.com/lefmarna/harnavel/wiki)** にまとめています。

## 特徴

- **AI エージェントに安心して実装を任せられる**: プロンプトだけに頼らず、開発環境と自動検査で品質を支えるハーネスエンジニアリングを採用しています。守らせたい設計のルールを静的解析やテストによる決定論的な検査に置き換え、失敗があればエージェント自身に直させる流れと、worktree ごとに環境を分けて並行開発できる構成を備えています（[AI エージェントとの開発](https://github.com/lefmarna/harnavel/wiki/AIエージェントとの開発)、[テストと品質チェック](https://github.com/lefmarna/harnavel/wiki/テストと品質チェック)）。検査を通ってもバグがないことは保証しないため、人のレビューと併用します。
- **共有ホスティングでも多層で安全に運用できる**: Cloudflare、Web サーバー、Laravel、CI の各層に防御を分けており、共有ホスティングの制約があっても安心してアプリを公開できます。Cloudflare を通らない直接アクセスの拒否に加え、パスキーを含む認証やアカウント乗っ取り対策、日々の脆弱性修正まで最初から備えています（[同梱機能とカスタマイズ](https://github.com/lefmarna/harnavel/wiki/同梱機能とカスタマイズ)、[Cloudflare のセットアップ](https://github.com/lefmarna/harnavel/wiki/Cloudflareのセットアップ)）。
- **複数のアプリを低い固定費で運用できる**: 常駐プロセスや SSR を使わない構成のため、XServer の 1 契約と Cloudflare の無料プランで、データベースを分けて複数のアプリを動かせます。CI でも検査済みのビルドを再利用し、必要に応じて重いテストを CircleCI へ移せるため、インフラだけでなく CI の費用も抑えられます（[設計思想とアーキテクチャ](https://github.com/lefmarna/harnavel/wiki/設計思想とアーキテクチャ)）。
- **作ったあともテンプレートの改善を取り込める**: このテンプレートから派生アプリを作ったあとも、Laravel の更新やセキュリティ対策、AI エージェント向けの改善を取り込み続けられます。ファイルの役割を 3 つに分けているため、アプリ固有の変更を残したまま更新でき、ほかのアプリにも役立つ改善はテンプレートへ戻せます（[テンプレート更新の取り込み](https://github.com/lefmarna/harnavel/wiki/テンプレート更新の取り込み)）。

## 技術構成

| Layer          | Technology                                                             |
| -------------- | ---------------------------------------------------------------------- |
| Backend        | Laravel 13, PHP 8.5, Fortify                                           |
| Frontend       | React 19, Inertia v3, TypeScript                                       |
| Styling        | Tailwind CSS v4, Radix UI                                              |
| Testing        | Pest v5, Playwright, Vite+ (`vp test`)                                 |
| Infrastructure | Local: Docker (Nginx, MariaDB, Mailpit) / Deploy: Cloudflare + XServer |

## クイックスタート

必要なツールは Docker Compose、`mise`、`jq`、`rsync` です（`jq` と `rsync` は単体テストで使います）。デプロイした環境の Cloudflare 設定をエージェントに確認させる場合は、公式 CLI の [`cf`](https://developers.cloudflare.com/cf/get-started/) も入れ、[読み取り専用でログイン](docs/infrastructure.md#reading-the-settings-with-cf)します。worktree の準備を自動化したい場合は Orca を使えます（`git worktree` でも作成できます）。

```bash
git clone https://github.com/lefmarna/harnavel.git
cd harnavel
mise trust
mise run setup
mise run dev:info
```

表示された URL を開き、確認用ユーザー（`test@example.com` / `Test1234`）でログインできます。派生アプリを作るときは、最初に clone したフォルダ（主 checkout）でエージェントに [`project-docs-init`](.agents/skills/project-docs-init/SKILL.md) を依頼します。詳しい手順は「[はじめに](https://github.com/lefmarna/harnavel/wiki/はじめに)」を参照してください。

## 利用ガイド

| ページ                                                                                             | 内容                                                                                |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| [設計思想とアーキテクチャ](https://github.com/lefmarna/harnavel/wiki/設計思想とアーキテクチャ)     | 全体構成、ハーネスエンジニアリング、多層セキュリティ、費用、SEO の考え方            |
| [はじめに](https://github.com/lefmarna/harnavel/wiki/はじめに)                                     | 手元で動かす手順と、派生アプリを作る手順                                            |
| [開発環境とコマンド](https://github.com/lefmarna/harnavel/wiki/開発環境とコマンド)                 | 環境の構成、worktree での並行開発、よく使うコマンド、コミット前フック               |
| [同梱機能とカスタマイズ](https://github.com/lefmarna/harnavel/wiki/同梱機能とカスタマイズ)         | 最初から入っている認証やセキュリティ機能、共有ホスティングの制約、差し替える場所    |
| [AI エージェントとの開発](https://github.com/lefmarna/harnavel/wiki/AIエージェントとの開発)        | 設定と MCP、応答終了フック、同梱スキル、稼働環境の調査、効果の計測                  |
| [テストと品質チェック](https://github.com/lefmarna/harnavel/wiki/テストと品質チェック)             | 検査コマンド、独自の規約チェック、ミューテーションテスト、E2E の自動検査、CI の動き |
| [Cloudflare のセットアップ](https://github.com/lefmarna/harnavel/wiki/Cloudflareのセットアップ)    | 初回デプロイ前に行うドメイン、HTTPS、秘密ヘッダー、Access の設定手順                |
| [デプロイと運用](https://github.com/lefmarna/harnavel/wiki/デプロイと運用)                         | 初回デプロイの準備、デプロイとリリースの流れ、障害対応や証明書更新などの日々の運用  |
| [動作確認チェックリスト](https://github.com/lefmarna/harnavel/wiki/動作確認チェックリスト)         | 自動検証できない設定を含め、デプロイ前後や設定変更後に確かめる項目                  |
| [テンプレート更新の取り込み](https://github.com/lefmarna/harnavel/wiki/テンプレート更新の取り込み) | テンプレートの更新を派生アプリに取り込む手順と、改善をテンプレートに戻す方法        |
| [トラブルシューティング](https://github.com/lefmarna/harnavel/wiki/トラブルシューティング)         | 開発環境、テスト、デプロイ、Cloudflare や証明書でよくあるエラーと直し方             |

## リポジトリ内のドキュメント

設計判断の理由と運用上の前提を記録した資料です。AI エージェントも参照し、派生アプリに引き継がれます。

- [AGENTS.md](AGENTS.md): AI エージェント向けの入口と規則
- [GLOSSARY.md](GLOSSARY.md): ドメイン用語集
- [docs/testing-as-spec.md](docs/testing-as-spec.md): テストの役割分担とミューテーションテストの方針
- [docs/logging-guidelines.md](docs/logging-guidelines.md): ログと通知の運用ルール
- [docs/infrastructure.md](docs/infrastructure.md): Cloudflare と XServer の運用前提とサーバー設定
- [docs/worktree-development.md](docs/worktree-development.md): 共有の開発環境と worktree の管理
- [docs/branches-and-ci.md](docs/branches-and-ci.md): ブランチ運用、CI、依存関係や脆弱性の更新
- [docs/circleci.md](docs/circleci.md): CircleCI の設定
- [docs/adr/README.md](docs/adr/README.md): 設計判断の記録（ADR / Template ADR）

## ライセンス

独自コードは [MIT License](LICENSE)、第三者由来のコードと文書は [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) に従います。
