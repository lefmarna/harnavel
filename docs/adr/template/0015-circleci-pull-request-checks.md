# Pull request E2E and mutation testing on CircleCI

GitHub Free's 2,000 private-repository minutes are shared across the account and dominated by pull
request E2E. Opted-in repositories therefore run pull request E2E and mutation testing on
CircleCI's free plan while lint, Pest, builds, and deployments stay on GitHub Actions. CircleCI was
chosen over Cloud Build because its free plan stops instead of billing when credits run out, skips
draft pull requests natively, and keeps setup short with service containers.

GitHub Free cannot require checks on private repositories, so
[`delivery`](../../branches-and-ci.md#how-delivery-avoids-retesting) verifies E2E by Git tree.
Cloud Storage records with OIDC through Workload Identity Federation avoid a full-account CircleCI
API token at the cost of maintaining CircleCI and a billing-linked Google Cloud project.

E2E and deployed assets can come from separate builds of the same tree. A changed base or exhausted
CircleCI credits can force a full GitHub Actions run, keeping deployment possible in either case.
