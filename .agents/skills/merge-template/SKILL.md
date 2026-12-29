---
name: merge-template
description: Resolve conflicts from pulling the template repository according to the app-specific versus template-aligned decision rules. Use only when the user explicitly invokes this skill; never activate implicitly for ordinary merge or conflict work.
---

# Merge Template

Integrate `git pull <remote> <branch>` changes and resolve conflicts by applying
[TADR-0003](../../../docs/adr/template/0003-template-ownership.md). Read
[Dependency reconciliation](references/dependency-reconciliation.md) before pulling or resuming a
merge.

## Ownership

- **Shared** (prefer the template): template-origin framework, auth/settings foundations, test
  infrastructure, architecture rules, CI actions, reusable workflows, Template ADRs, testing policy,
  and the vendored skills in `.claude/skills/` and `.agents/skills/`.
- **Hybrid** (take template-origin changes, keep app content): `README.md`, `AGENTS.md`,
  `docs/infrastructure.md`, `.htaccess`, `.htaccess.develop`, `delivery.yml`, `mise.toml`,
  `knip.jsonc`, `phpstan.neon.dist`, `renovate.json`, dependency manifests, architecture tests, and
  other files mixing shared scaffolding with app behavior.
- **App-owned** (preserve the app): domain behavior, presentation, branding, environment values,
  lockfiles, `GLOSSARY.md`, flat App ADRs with the App ADRs index in `docs/adr/README.md`, and
  app-specific routes or deployment layout.

Special cases:

- **README**: the shared baseline is the latest `.agents/skills/project-docs-init/assets/README.md`,
  not Harnavel's root README. Keep the pre-pull bodies of the `app:overview`, `app:development`, and
  `app:notices` blocks and take all other text from the scaffold, even when git merged README cleanly
  or only the scaffold changed. A legacy README without markers gets them now: move its product
  description, features, usage, environment values, extra commands, app docs links, and notices
  into the matching blocks. App text later found outside the blocks moves into them rather than
  being dropped; compare with the pre-pull scaffold to tell local additions from shared text being
  updated. Delete `README.en.md`, Harnavel's English introduction: git adds it without a conflict on
  the first pull and reports a modify/delete conflict on later ones.
- **Calibration points**: shared specs reach app pages only through `home` in `config/fortify.php`,
  `HOME_URL`, `REGISTERED_URL`, `PROTECTED_PATH`, and `SETTINGS_PATHS` in `e2e/support/auth.ts`, and
  `getProtectedPage()` and `settingsUrl()` in `tests/Pest.php`, and `replaceSiteDescription()` in
  `tests/Feature/SeoMetaContractTest.php`. Keep the app's values, and assert through them
  (`config('fortify.home')`, never a literal route).
- **App name**: `VITE_APP_NAME` and `public/manifest.webmanifest` carry it. `config/app.php` keeps the
  template's fallback names, and `composer.json` its `name` and `description`.
- **Placeholders**: the welcome and dashboard pages, `resources/js/navigation.ts`, the logo, and
  copy in `lang/*/pages.php` are the app's to replace; shared specs read copy through `pageCopy()`.
  Keep the `home` route name and the names of state-changing auth and settings routes shared specs
  call.
- **Migrations**: a template change that folds or drops migrations arrives as resolved deletions,
  not conflicts. An app whose production database cannot be rebuilt restores its applied migrations
  from `git status` before committing.
- **Dependencies**: align shared requirements, keep app-specific consumers and constraints, and
  reconcile lockfiles from the pre-pull app lockfiles per the dependency reference, including when
  git merged them cleanly. Template lockfiles and routine full updates are not part of a merge.
- **Delivery, Cloudflare, and analysis**: keep the app's hostnames, app-specific `delivery.yml`
  excludes/steps/secrets, and app-owned `.htaccess` routing or deployment layout rules that do not
  weaken shared protections. Take the template's Cloudflare/XServer baseline hunk by hunk
  ([TADR-0019](../../../docs/adr/template/0019-cloudflare-in-front-of-xserver.md),
  [docs/infrastructure.md](../../../docs/infrastructure.md)) across `delivery.yml`, `.htaccess*`,
  `public/.htaccess`, `public/index.php`, and `docs/infrastructure.md`, removing legacy Basic auth
  (`.htpasswd`) or middleware-based IP/secret handling. `delivery.yml` checks neither the ACME path
  nor non-canonical hosts, so the operator checks them by hand. Read every hunk of the files
  `check-merge.mjs` lists as `hostingChanges`. When one changes how the servers answer requests (in
  `docs/infrastructure.md`, only the Cloudflare settings; in `delivery.yml`, the rsync excludes and
  target) or drops or loosens a `delivery.yml` routing or Access check, report these as required
  follow-ups, naming the hunks that trigger them: (1) before deploy when Access is enabled,
  anonymous requests to `/`, `/up`, and a static file redirect to Access login on every Transform
  Rule host while Zero Trust has only the `/.well-known/acme-challenge/*` Bypass (`Include
  Everyone`) exception active; and (2) after deploy on every environment host, an unauthenticated
  `http://` request to a probe file the operator places temporarily under
  `/.well-known/acme-challenge/` returns its expected body under the new `.htaccess` and WAF rules.
  Other `delivery.yml` changes, such as retries or failure notifications, need neither. Keep
  `parseModelCastsMethod: true` with the app's PHPStan paths and ignores, and the app's `mutates()`
  selections under the shared 100% score.
- **E2E**: keep the app's dedicated E2E database; deleted E2E-only environment files and HTTP helper
  routes stay deleted. `e2e/global-setup.ts` stays shared; an app needing process setup points
  Playwright at an app-owned wrapper that calls its default export.
- **UI-bound E2E tests** (every `e2e/tests/accessible-names-*.spec.ts`, and any shared test that
  operates a UI the app may lay out differently): the app keeps the tests whose UI it has, meaning
  its pre-pull screens render it or this merge adds it to them, so a UI the merge breaks fails its
  test instead of losing it. Decide on each test the pull adds or changes, tracing the UI from the
  rendered page through its layout, since unused `components/ui/` files linger:
  - The app has the UI: keep the test, changing only names the app words differently.
  - The app has its own counterpart: rewrite the test in place for it.
  - The app has neither: delete the test.

  A kept test fails when its UI is missing: existing browser-support skips stay, but the UI's
  absence never skips a test or an assertion.
- **Translation keys** travel with their consumer: skip a template key whose screen, request, or
  mailable the app replaced or dropped, since in a bilingual app a parity test would enforce
  translating copy nobody renders.
- **Vendored skills**: each path stays byte-identical to the same path in the template, merged
  cleanly or not; take git's result verbatim. The two trees legitimately differ (frontmatter,
  pointer bodies, `agents/openai.yaml` sidecars), so never reconcile one against the other.

## Workflow

1. Start on a branch off `develop` (or `main` in apps without `develop`) that lands through a pull
   request, because a direct push
   [reruns the full quality suite](../../../docs/branches-and-ci.md#how-delivery-avoids-retesting).
   Resolve `REMOTE` (default `template`) and `BRANCH` (default `main`). Inspect `git status`,
   remotes, branch, and `MERGE_HEAD`, and preserve or recover the pre-pull README and dependency
   baselines.
2. Run `git pull --no-commit --no-ff <remote> <branch>` unless already pulled, so a conflict-free
   merge still stops before committing.
3. For each path in `git diff --diff-filter=U --name-only`, read both sides and nearby tests,
   classify each hunk as shared, hybrid, or app-owned, and remove dead code the resolution leaves.
4. Reconcile dependency inputs and required shared fixes per the dependency reference, README
   against the scaffold, UI-bound E2E tests against the app's screens, and the shared
   Cloudflare/XServer baseline per the Ownership rules, checking cleanly merged paths too.
   Regenerate Wayfinder output when its inputs changed, and `resources/js/types/page-props.ts` with
   `mise run page-props` instead of merging it by hand.
5. Run `node .agents/skills/merge-template/scripts/check-merge.mjs <remote>/<branch>` from the
   repository root, which also covers cleanly merged files, and repeat it until only deliberate
   entries remain:
   - `templateLeftovers`: app paths the template once deleted and still omits. Delete each leftover,
     or keep an app-owned path after checking its template history and current consumers.
   - `conflictMarkers`: finish the resolution.
   - `changedSkills`: restore with `git checkout <remote>/<branch> -- <path>`.
   - `hostingChanges`: decide the Cloudflare follow-ups per the Ownership rules. The list itself
     stays.
   - `droppedLines`: template lines this merge left out. Restore each unless the Ownership rules or a
     changed app design justify the omission, and report the ones kept out. Git treats a dropped line
     as merged, so no later pull raises it again. A first pull without shared history lists every
     shared line the app lacks.
   - `readme`: follow the README rule above.
6. Run relevant checks from `AGENTS.md`, starting narrowly. Stage resolved files, resolving a
   deletion with `rm` and `git add` (never `git rm`), review the staged diff, and stop before
   committing.

Report template choices, preserved app choices, deleted or consolidated tests, verification results,
dependency changes and their reasons, audit findings and maintenance follow-ups, and improvements
that should move upstream. Prefer the safer side for security and personal data, and move shared
tests only with the implementation they specify.

Tell the user to merge the pull request with a merge commit: squash and rebase drop the template's
history, so the next pull raises the same conflicts again.
