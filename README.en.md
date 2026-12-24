# Harnavel

[日本語](README.md) | **English**

**Build with AI agents. Run multiple apps safely at low cost.**

Harnavel is a template for building Laravel 13 and Inertia React apps with AI agents and running them on Cloudflare and XServer. It brings together a local development environment, automated checks, security protections, and deployment in one setup. Because it is the author's personal foundation and changes as needed, it comes with no compatibility or stability guarantees.

Setup and operations steps are in the **[user guide (Wiki)](https://github.com/lefmarna/harnavel/wiki/Harnavel-Guide)**.

> UI copy and code comments are in Japanese, and the deployment target is XServer (a Japanese shared hosting provider) behind Cloudflare.

## Features

- **Delegate implementation to AI agents with confidence**: Rather than relying on prompts alone, Harnavel uses harness engineering—combining the development environment and automated checks to keep agent output reliable. Design rules and tests are built in as deterministic checks that feed failures back for the agent to fix, alongside isolated per-worktree environments for parallel work ([Working with AI Agents](https://github.com/lefmarna/harnavel/wiki/Working-with-AI-Agents), [Testing and Quality](https://github.com/lefmarna/harnavel/wiki/Testing-and-Quality)). Passing checks does not guarantee bug-free code, so combine them with human review.
- **Run safely on shared hosting with layered security**: Defenses are split across Cloudflare, the web server, Laravel, and CI so apps can run safely despite shared-hosting constraints. Out of the box, it blocks direct requests that bypass Cloudflare and includes authentication with passkeys, account-takeover protections, and daily automated vulnerability fixes ([Features and Customization](https://github.com/lefmarna/harnavel/wiki/Features-and-Customization), [Cloudflare Setup](https://github.com/lefmarna/harnavel/wiki/Cloudflare-Setup)).
- **Run multiple apps at low fixed cost**: Because it avoids long-running processes and SSR, a single XServer contract and Cloudflare's free plans can host multiple apps with separate databases. CI also reuses verified builds and lets you offload heavier tests to CircleCI when needed, keeping both hosting and CI costs down ([Architecture and Design](https://github.com/lefmarna/harnavel/wiki/Architecture-and-Design)).
- **Keep pulling in template improvements**: Even after you create a derived app from this template, you can keep pulling in Laravel updates, security improvements, and AI-agent tooling. Files are separated into three ownership tiers so updates merge cleanly without overwriting app-specific changes, and reusable improvements can flow back into the template ([Syncing with the Template](https://github.com/lefmarna/harnavel/wiki/Syncing-with-the-Template)).

## Stack

| Layer          | Technology                                                             |
| -------------- | ---------------------------------------------------------------------- |
| Backend        | Laravel 13, PHP 8.5, Fortify                                           |
| Frontend       | React 19, Inertia v3, TypeScript                                       |
| Styling        | Tailwind CSS v4, Radix UI                                              |
| Testing        | Pest v5, Playwright, Vite+ (`vp test`)                                 |
| Infrastructure | Local: Docker (Nginx, MariaDB, Mailpit) / Deploy: Cloudflare + XServer |

## Quick start

You need Docker Compose, `mise`, `jq`, and `rsync` (unit tests use the last two). To let agents inspect a deployed environment's Cloudflare settings, also install the official CLI, [`cf`](https://developers.cloudflare.com/cf/get-started/), and [sign in read-only](docs/infrastructure.md#reading-the-settings-with-cf). If you want to automate worktree setup, you can use Orca (plain `git worktree` works too).

```bash
git clone https://github.com/lefmarna/harnavel.git
cd harnavel
mise run setup
mise run dev:info
```

Open the printed URL and sign in as the seeded user (`test@example.com` / `Test1234`). To create a derived app, ask an agent in the initially cloned folder (the primary checkout) to run [`project-docs-init`](.agents/skills/project-docs-init/SKILL.md). See [Getting Started](https://github.com/lefmarna/harnavel/wiki/Getting-Started) for the full steps.

## User guide

| Page                                                                                               | Contents                                                                                              |
| -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| [Architecture and Design](https://github.com/lefmarna/harnavel/wiki/Architecture-and-Design)       | Overall layout, harness engineering, layered security, cost, and SEO rationale                        |
| [Getting Started](https://github.com/lefmarna/harnavel/wiki/Getting-Started)                       | How to run it locally and create a derived app                                                        |
| [Development Environment](https://github.com/lefmarna/harnavel/wiki/Development-Environment)       | Environment layout, parallel work with worktrees, everyday commands, and pre-commit hooks             |
| [Features and Customization](https://github.com/lefmarna/harnavel/wiki/Features-and-Customization) | Built-in auth and security features, shared-hosting constraints, and what to replace in a derived app |
| [Working with AI Agents](https://github.com/lefmarna/harnavel/wiki/Working-with-AI-Agents)         | Agent setup and MCP, stop hook, bundled skills, live-environment inspection, and measuring impact     |
| [Testing and Quality](https://github.com/lefmarna/harnavel/wiki/Testing-and-Quality)               | Check commands, custom convention rules, mutation testing, automated E2E checks, and CI behavior      |
| [Cloudflare Setup](https://github.com/lefmarna/harnavel/wiki/Cloudflare-Setup)                     | Pre-deploy steps for domains, HTTPS, the secret header, and Access                                    |
| [Deployment and Operations](https://github.com/lefmarna/harnavel/wiki/Deployment-and-Operations)   | First-deploy prep, deployment and release flow, and day-to-day operations including recovery and SSL  |
| [Verification Checklist](https://github.com/lefmarna/harnavel/wiki/Verification-Checklist)         | Checks before and after deploys or config changes, including settings automation cannot verify        |
| [Syncing with the Template](https://github.com/lefmarna/harnavel/wiki/Syncing-with-the-Template)   | How to pull template updates into a derived app and send improvements back                            |
| [Troubleshooting](https://github.com/lefmarna/harnavel/wiki/Troubleshooting)                       | Common errors and fixes across the dev environment, tests, deploys, Cloudflare, and certificates      |

## In-repository docs

These record design rationale and operational facts. AI agents read them, and derived apps inherit them.

- [AGENTS.md](AGENTS.md): entry point and rules for AI agents
- [GLOSSARY.md](GLOSSARY.md): domain glossary
- [docs/testing-as-spec.md](docs/testing-as-spec.md): test responsibilities and mutation testing policy
- [docs/logging-guidelines.md](docs/logging-guidelines.md): logging and notification rules
- [docs/infrastructure.md](docs/infrastructure.md): Cloudflare and XServer operating assumptions and server settings
- [docs/worktree-development.md](docs/worktree-development.md): shared development environment and worktree management
- [docs/branches-and-ci.md](docs/branches-and-ci.md): branching, CI, dependency updates, and vulnerability fixes
- [docs/circleci.md](docs/circleci.md): CircleCI setup
- [docs/adr/README.md](docs/adr/README.md): decision records (ADR / Template ADR)

## License

Original code is under the [MIT License](LICENSE); third-party code and documents follow [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
