# Project rules

A Laravel + Inertia React starter template.

- PHP/Composer/Artisan: Docker `app`. Node/pnpm/mise: host.
- Develop/Production: Cloudflare in front of XServer shared hosting; no queue workers, SSR, or long-running processes (`docs/infrastructure.md`).
- Behavior changes start with failing tests; keep only tests with durable spec or regression value (`docs/testing-as-spec.md`). Omit one-off verification tests and config/tooling/CI wiring checks except TADR-0001.
- Generic improvements belong in the template. Code shared with it keeps its names and structure, so apps stay consistent through it.
- README and code comments: Japanese; docs: English.
- Write comments and docs only when an agent would err without them: non-obvious constraints or rationale that code, tests, git history, and autonomous judgment cannot supply.
- Do not hand-edit generated docs or Boost skills (Kiro exception: TADR-0008).
- Validation (as relevant): `mise run test`, `mise run mutate --min=100`, `mise run verify:backend:full` (backend + mutation + E2E).
- Run local Playwright serially within each worktree; runs share its E2E database.
- Before finishing, audit every comment, doc edit, and test you added, and delete any that fails the comment/doc or durable-test rules above.

References: `GLOSSARY.md`, `docs/adr/`, `docs/branches-and-ci.md`, `docs/logging-guidelines.md`, `docs/generated/boost.md`.
