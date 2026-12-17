# Project rules

A Laravel + Inertia React starter template.

- PHP/Composer/Artisan: Docker `app`. Node/pnpm/mise: host.
- Develop/Production: Cloudflare in front of XServer shared hosting; no queue workers, SSR, or long-running processes (`docs/infrastructure.md`).
- Behavior changes start with failing tests; keep only durable specs, no one-off or config/CI wiring checks except TADR-0001 (`docs/testing-as-spec.md`).
- Run tests with `mise run test`, plus `mise run mutate:changed` after touching `mutates()` classes or their specs.
- Generic improvements belong in the template; code shared with it keeps its names and structure.
- README and code comments: Japanese; docs: English. Keep only those an agent would err without.
- Leave Kiro skills and `docs/generated/specs.md` unedited (TADR-0008).

References: `GLOSSARY.md`, `docs/adr/`, `docs/branches-and-ci.md`, `docs/logging-guidelines.md`, `docs/generated/boost.md`.
