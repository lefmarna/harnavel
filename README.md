# Harnavel

**日本語** | [English](README.en.md)

**AI エージェントと開発し、安全に、低コストで複数アプリを運用する。**

Harnavel（ハーナベル）は、AI エージェント向けのハーネス、決定論的な品質検証、多層セキュリティ、Cloudflare + XServer の運用基盤を統合した Laravel 13 + Inertia React の共通開発基盤です。
作者個人の開発基盤として随時更新しており、互換性や安定性は保証しません。

**[利用ガイド（Wiki）](https://github.com/lefmarna/harnavel/wiki)** に、設計思想からローカル起動・派生アプリの作成、AI エージェントとの開発、Cloudflare + XServer の設定と配備・運用手順までをまとめています。

## 特徴

- **ハーネスエンジニアリングと決定論的な品質検証**: `AGENTS.md`・共有スキル・Laravel Boost MCP・応答終了フック・worktree ごとの環境分離（[docs/worktree-development.md](docs/worktree-development.md)）に加え、PHPStan `level: max` ＋独自ルール、アーキテクチャ・契約テスト、失敗するテスト起点のミューテーションテスト（[docs/testing-as-spec.md](docs/testing-as-spec.md)）、E2E の画面網羅・CSP 違反検査で AI の出力品質を機械的に支えます。
- **共有ホスティングでの多層セキュリティ**: Cloudflare（Free / Zero Trust Free）の WAF・DDoS 保護・Access と Apache 層のオリジン保護（[TADR-0019](docs/adr/template/0019-cloudflare-in-front-of-xserver.md)）、パスキー・セッション失効・ブラウザ履歴暗号化・CSP・レート制限・日次脆弱性修復（[TADR-0012](docs/adr/template/0012-security-header-baseline.md)、[TADR-0016](docs/adr/template/0016-account-takeover-defenses.md)、[TADR-0018](docs/adr/template/0018-audit-driven-security-fixes.md)）を統合しています。
- **複数アプリ運用を見据えたコストパフォーマンス**: 常駐プロセスや SSR を使わない XServer 共有ホスティング＋Cloudflare 無料プラン前提の構成により、複数アプリを DB 分離して低固定費で運用できます（[docs/infrastructure.md](docs/infrastructure.md)、[TADR-0006](docs/adr/template/0006-in-place-deployment.md)）。検証済みビルドの再利用や任意の CircleCI オフロード（[docs/branches-and-ci.md](docs/branches-and-ci.md)、[TADR-0015](docs/adr/template/0015-circleci-pull-request-checks.md)）により CI コストも抑えます。
- **進化し続ける共通基盤**: 共有・混在・アプリ固有の 3 区分で責務を分離し、テンプレートと派生アプリの間で汎用改善を双方向に共有します（[TADR-0003](docs/adr/template/0003-template-ownership.md)）。

## 技術構成

| Layer          | Technology                                                             |
| -------------- | ---------------------------------------------------------------------- |
| Backend        | Laravel 13, PHP 8.5, Fortify                                           |
| Frontend       | React 19, Inertia v3, TypeScript                                       |
| Styling        | Tailwind CSS v4, Radix UI                                              |
| Testing        | Pest v5, Playwright, Vite+ (`vp test`)                                 |
| Infrastructure | Local: Docker (Nginx, MariaDB, Mailpit) / Deploy: Cloudflare + XServer |

## クイックスタート

前提環境は Docker Compose、`mise`、`jq`、`rsync` です（`jq` と `rsync` は単体テストで使います）。配備した環境の Cloudflare 設定をエージェントに確認させる場合は、公式 CLI の [`cf`](https://developers.cloudflare.com/cf/get-started/) も入れ、[読み取り専用でログイン](docs/infrastructure.md#reading-the-settings-with-cf)します。worktree の作成には Orca を使います（`git worktree` でも代用できます）。

```bash
git clone https://github.com/lefmarna/harnavel.git
cd harnavel
mise run setup
mise run dev:info
```

表示された URL を開き、確認用ユーザー（`test@example.com` / `Test1234`）でログインできます。派生アプリを作るときは、clone した主 checkout でエージェントに [`project-docs-init`](.agents/skills/project-docs-init/SKILL.md) を依頼します。手順はガイドの「[はじめに](https://github.com/lefmarna/harnavel/wiki/はじめに)」を参照してください。

## 利用ガイド

| ページ                                                                                             | 内容                                                       |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| [設計思想とアーキテクチャ](https://github.com/lefmarna/harnavel/wiki/設計思想とアーキテクチャ)     | 全体構成図、ハーネス・多層セキュリティ・コスト設計         |
| [はじめに](https://github.com/lefmarna/harnavel/wiki/はじめに)                                     | 手元で動かす、派生アプリを作る                             |
| [開発環境とコマンド](https://github.com/lefmarna/harnavel/wiki/開発環境とコマンド)                 | worktree、ポート、日々使うコマンド、コミット前フック       |
| [同梱機能とカスタマイズ](https://github.com/lefmarna/harnavel/wiki/同梱機能とカスタマイズ)         | 認証・セキュリティ基盤などの同梱機能と差し替える場所       |
| [AI エージェントとの開発](https://github.com/lefmarna/harnavel/wiki/AIエージェントとの開発)        | スキル、MCP、応答終了フック、仕様駆動開発、スキル評価      |
| [テストと品質チェック](https://github.com/lefmarna/harnavel/wiki/テストと品質チェック)             | 独自ルール、ミューテーション、E2E 画面網羅・CSP 検査、CI   |
| [Cloudflare のセットアップ](https://github.com/lefmarna/harnavel/wiki/Cloudflareのセットアップ)    | Cloudflare + XServer の事前設定とオリジン保護・Access 構成 |
| [デプロイと運用](https://github.com/lefmarna/harnavel/wiki/デプロイと運用)                         | XServer 初回準備、初回配備、SSL 監視と日々の運用           |
| [動作確認チェックリスト](https://github.com/lefmarna/harnavel/wiki/動作確認チェックリスト)         | 自動検証できない設定を含む配備後・変更後の確認手順         |
| [テンプレート更新の取り込み](https://github.com/lefmarna/harnavel/wiki/テンプレート更新の取り込み) | テンプレートの改善を取り込み、汎用改善を還元する           |
| [トラブルシューティング](https://github.com/lefmarna/harnavel/wiki/トラブルシューティング)         | よくあるエラーと対処                                       |

## リポジトリ内のドキュメント

設計判断の理由と運用上の前提を記録した資料です。AI エージェントも参照し、派生アプリに引き継がれます。

- [AGENTS.md](AGENTS.md): AI エージェント向けの起点
- [GLOSSARY.md](GLOSSARY.md): ドメイン用語集
- [docs/testing-as-spec.md](docs/testing-as-spec.md): テストの責務分担とミューテーション方針
- [docs/logging-guidelines.md](docs/logging-guidelines.md): ログと通知の運用ルール
- [docs/infrastructure.md](docs/infrastructure.md): Cloudflare・XServer の運用前提とサーバー設定
- [docs/worktree-development.md](docs/worktree-development.md): 共有開発環境と worktree の管理
- [docs/branches-and-ci.md](docs/branches-and-ci.md): ブランチ運用・CI・依存関係と脆弱性の更新
- [docs/circleci.md](docs/circleci.md): CircleCI 連携設定
- [docs/adr/README.md](docs/adr/README.md): 設計判断の記録（ADR / Template ADR）

## ライセンス

独自コードは [MIT License](LICENSE)、第三者由来のコードと文書は [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) に従います。
