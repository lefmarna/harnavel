# Branches and CI

`main` is Production and `develop` is the Develop environment for the next release. Each Worktree
branches from `develop` (or `main` in apps without `develop`) and merges through a pull request.
Push freely and open a draft pull request early: checks start when it is marked ready and rerun on
each later push, while Vite+ commit hooks cover the gap locally.

## How delivery avoids retesting

Pull request checks are advisory. Only `delivery` gates deployment
([TADR-0015](adr/template/0015-circleci-pull-request-checks.md)). Merging changes the commit SHA,
and other Worktrees can move the base before the merge. To reuse a build, `delivery` matches the
pushed Git tree and checks the producing run because any branch can choose any artifact name.

For builds that skipped E2E on GitHub Actions, `delivery` also needs a readable
[CircleCI](circleci.md) E2E record for that tree. Both checks assume trusted collaborators who
can already push to `develop`. Wait for CircleCI before merging to avoid a full quality run on
GitHub Actions. The deployment audit runs even when the build is reused.

A direct push to `develop` rarely has a build to reuse, so it costs that full run. Private
repositories share 2,000 minutes a month, and each job is billed as at least one minute, so keep
short steps in an existing job unless they need separate permissions from untrusted code.

A release pull request whose merge result has the same tree as `develop` skips `quality`, because
`delivery` already verified that tree before deploying `develop`.

A failed `delivery` started by a bot keeps one issue per branch, since no one else is notified.
Rerun or fix the delivery rather than closing the issue: the next successful deployment closes it.

## Mutation testing and releases

Mutation testing never gates a deployment, and a full run grows with the codebase. It runs on pull
requests into `main`; pull requests into `develop` rely on local `mise run mutate:changed` runs.
Keep the release pull request a draft until releasing, because a ready one reruns `mutation` on
every push to `develop`, and never enable automatic head-branch deletion, which would delete
`develop` on the release merge.

## Dependency updates

Mend Renovate Community Cloud opens routine update pull requests. Composer and npm updates that
would rewrite a declaration wait on the Dependency Dashboard, because shared constraints belong to
`update-laravel-packages`. GitHub Free cannot auto-merge in private repositories, so Renovate
merges a pull request itself once every reported check passes. A check that never starts, such as a
missing CircleCI E2E run, does not hold the merge. Apps with `develop` add
`"baseBranchPatterns": ["develop"]`, so updates reach Production through the release pull request.
Renovate reads its configuration from the default branch, so changes take effect at release.

GitHub Actions are updated only in the template, because apps share its workflows and separate
updates would drift. A `matchRepositories` rule in the shared `renovate.json` turns them off in every
other repository, and apps receive the new versions through template merges.

Lock file maintenance refreshes indirect dependencies only when approved, because it skips the
release-age wait and moves 0.x packages within their ranges. pnpm keeps its default one-day release
age, because a longer one also rejects lockfiles holding a newer vulnerability fix.

## Vulnerability fixes

`security` ([TADR-0018](adr/template/0018-audit-driven-security-fixes.md)) fixes vulnerable
dependencies on `main` and `develop` and keeps one issue per branch for what needs a person. A
protected branch rejects its fast-forward, so merge `security-fix/<branch>` through a pull request.
A release carrying an advisory only `develop` has stops at `delivery`, so resolve the `develop`
issue first. Fix the cause rather than closing the issue: the next scan closes it.

A failed `security-fix` is retried after three days, or at the next scan once its branch moves. For a
flaky failure, rerun the failed run linked from the issue instead of waiting.

Dependabot alerts stay enabled as an independent notice, and Dependabot security updates stay off.
