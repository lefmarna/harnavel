# Harnavel

[日本語](README.md) | **English**

**Build with AI agents. Run multiple apps safely at low cost.**

Harnavel is a shared Laravel 13 + Inertia React foundation that integrates an AI-agent harness, deterministic quality gates, defense-in-depth security, and Cloudflare + XServer operations for continuously developing and running multiple apps.
It is the author's personal foundation and changes whenever needed, with no compatibility or stability guarantees.

The **[user guide (Wiki)](https://github.com/lefmarna/harnavel/wiki/Harnavel-Guide)** covers the architecture and design rationale, local setup, derived-app creation, AI-agent workflows, and Cloudflare + XServer deployment and operations.

> UI copy and code comments are in Japanese, and the deployment target is XServer (a Japanese shared-hosting service) behind Cloudflare.

## Features

- **Harness Engineering and deterministic quality gates**: Combines `AGENTS.md`, shared skills, Laravel Boost MCP, an end-of-turn verification hook, and per-worktree isolation ([docs/worktree-development.md](docs/worktree-development.md)) with PHPStan `level: max` + custom rules, architecture and contract tests, test-first mutation testing ([docs/testing-as-spec.md](docs/testing-as-spec.md)), and automatic E2E screen coverage and CSP checks to keep AI output consistent.
- **Defense-in-depth security on shared hosting**: Integrates Cloudflare (Free / Zero Trust Free) WAF, DDoS protection, and Access with Apache-level origin protection ([TADR-0019](docs/adr/template/0019-cloudflare-in-front-of-xserver.md)), passkeys, session revocation, encrypted browser history, strict CSP, rate limiting, and daily automated vulnerability fixes ([TADR-0012](docs/adr/template/0012-security-header-baseline.md), [TADR-0016](docs/adr/template/0016-account-takeover-defenses.md), [TADR-0018](docs/adr/template/0018-audit-driven-security-fixes.md)).
- **Lifecycle cost performance for multi-app operations**: Targets XServer shared hosting (no long-running processes or SSR) behind Cloudflare's free tiers so multiple apps run with separate databases at low fixed cost ([docs/infrastructure.md](docs/infrastructure.md), [TADR-0006](docs/adr/template/0006-in-place-deployment.md)), while verified-build reuse and optional CircleCI offload curb CI spend ([docs/branches-and-ci.md](docs/branches-and-ci.md), [TADR-0015](docs/adr/template/0015-circleci-pull-request-checks.md)).
- **A foundation that evolves across apps**: Three-tier ownership (Shared, Hybrid, App-owned) lets improvements flow in both directions between the template and derived apps ([TADR-0003](docs/adr/template/0003-template-ownership.md)).

## Stack

| Layer          | Technology                                                             |
| -------------- | ---------------------------------------------------------------------- |
| Backend        | Laravel 13, PHP 8.5, Fortify                                           |
| Frontend       | React 19, Inertia v3, TypeScript                                       |
| Styling        | Tailwind CSS v4, Radix UI                                              |
| Testing        | Pest v5, Playwright, Vite+ (`vp test`)                                 |
| Infrastructure | Local: Docker (Nginx, MariaDB, Mailpit) / Deploy: Cloudflare + XServer |

## Quick start

You need Docker Compose, `mise`, `jq`, and `rsync` (unit tests use the last two). To let agents check a deployed environment's Cloudflare settings, also install the official CLI, [`cf`](https://developers.cloudflare.com/cf/get-started/), and [sign in read-only](docs/infrastructure.md#reading-the-settings-with-cf). Worktrees are created with Orca; plain `git worktree` works too.

```bash
git clone https://github.com/lefmarna/harnavel.git
cd harnavel
mise run setup
mise run dev:info
```

Open the printed URL and sign in as the seeded user (`test@example.com` / `Test1234`). To create a derived app, ask an agent in the cloned primary checkout to run [`project-docs-init`](.agents/skills/project-docs-init/SKILL.md); [Getting Started](https://github.com/lefmarna/harnavel/wiki/Getting-Started) has the steps.

## User guide

| Page                                                                                               | Contents                                                                     |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [Architecture and Design](https://github.com/lefmarna/harnavel/wiki/Architecture-and-Design)       | System diagram, harness philosophy, security boundaries, and lifecycle costs |
| [Getting Started](https://github.com/lefmarna/harnavel/wiki/Getting-Started)                       | Run it locally, create a derived app                                         |
| [Development Environment](https://github.com/lefmarna/harnavel/wiki/Development-Environment)       | Worktrees, ports, everyday commands, and pre-commit hooks                    |
| [Features and Customization](https://github.com/lefmarna/harnavel/wiki/Features-and-Customization) | Bundled auth, security baseline, and what a derived app replaces             |
| [Working with AI Agents](https://github.com/lefmarna/harnavel/wiki/Working-with-AI-Agents)         | Skills, MCP, end-of-turn hook, spec-driven development, and skill evaluation |
| [Testing and Quality](https://github.com/lefmarna/harnavel/wiki/Testing-and-Quality)               | Custom rules, mutation testing, E2E screen coverage & CSP checks, and CI     |
| [Cloudflare Setup](https://github.com/lefmarna/harnavel/wiki/Cloudflare-Setup)                     | Cloudflare + XServer pre-deploy setup, origin protection, and Access         |
| [Deployment and Operations](https://github.com/lefmarna/harnavel/wiki/Deployment-and-Operations)   | XServer prep, first deployment, SSL monitoring, and day-to-day operations    |
| [Verification Checklist](https://github.com/lefmarna/harnavel/wiki/Verification-Checklist)         | Post-deploy and post-change verification, including manual-only settings     |
| [Syncing with the Template](https://github.com/lefmarna/harnavel/wiki/Syncing-with-the-Template)   | Pull template improvements and feed reusable improvements back               |
| [Troubleshooting](https://github.com/lefmarna/harnavel/wiki/Troubleshooting)                       | Common errors and fixes                                                      |

## In-repository docs

These record design rationale and operational facts. AI agents read them, and derived apps inherit them.

- [AGENTS.md](AGENTS.md): entry point for AI agents
- [GLOSSARY.md](GLOSSARY.md): domain glossary
- [docs/testing-as-spec.md](docs/testing-as-spec.md): test responsibilities and mutation policy
- [docs/logging-guidelines.md](docs/logging-guidelines.md): logging and notification rules
- [docs/infrastructure.md](docs/infrastructure.md): Cloudflare and XServer facts and server settings
- [docs/worktree-development.md](docs/worktree-development.md): shared development environment and worktrees
- [docs/branches-and-ci.md](docs/branches-and-ci.md): branches, CI, dependency and vulnerability updates
- [docs/circleci.md](docs/circleci.md): CircleCI setup
- [docs/adr/README.md](docs/adr/README.md): decision records (ADR / Template ADR)

## License

Original code is under the [MIT License](LICENSE); third-party code and documents follow [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
