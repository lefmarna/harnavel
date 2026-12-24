---
name: runtime-investigate
description: Investigate a deployed environment on Cloudflare and XServer — which release is live, HTTP health, Cloudflare settings, web access and error logs, and Cron entries. Use only when diagnosing something already deployed; local development and local test failures are out of scope. Application logs are out of reach and every operation is read-only.
---

# Runtime Investigate

Answer what a deployed environment is doing now with the smallest remote query that settles the
question, and name the environment behind every finding. The XServer API key, limited to this
account's server, and `cf`'s `readonly` profile are read-only; when a task needs a change, report the
exact command or setting for a human to apply instead of looking for another route. If `xserver` is
not found, use `mise exec -- xserver …`, because non-interactive shells lack mise's shim path.

## 1. Resolve the environment and live commit

`main` deploys production and `develop` deploys develop; for any other branch, ask which is meant.

- **Live commit**: the `headSha` of the delivery attempt whose `Deploy to XServer via Rsync` step
  succeeded with the latest `completedAt` — not the newest run, and not the first success found
  working backwards.

  ```bash
  gh run list --workflow delivery.yml --branch <branch> --limit 1000 \
    --json attempt,conclusion,createdAt,databaseId,headSha,status,updatedAt,url
  ```

  - A branch-filtered listing caps at 1000 rows: exactly 1000 means it was cut short, so narrow it
    with `--created` or report the commit as undetermined. Deleted runs leave no row, so the result
    is evidence, not proof.
  - Re-running adds an attempt to the same run, and the listing and `gh run view` show only the
    latest, so read every attempt with `gh run view <id> --attempt <n> --json jobs`. An old run
    re-run after a newer deploy carries the newest `updatedAt` although an earlier attempt placed
    its files.
  - Walk runs by `updatedAt` descending; stop once the best `completedAt` beats every unexamined
    run's `updatedAt`.
  - Releases apply in place, so a failed rsync step may have replaced part of the tree, while a
    skipped one left the files alone. When nothing settles it, report the live commit as
    undetermined.
- **Hosts** come from the live commit, not the working tree: `git show <sha>:.htaccess` allows the
  production apex, and `git show <sha>:.htaccess.develop` the single develop host.

## 2. Query in order, stopping once answered

1. **Deployment state**: the delivery run above, which already verified the remote toolchain,
   migrations, and `/up`, plus a health check that cannot hang:

   ```bash
   curl -sS -o /dev/null -D - --connect-timeout 5 --max-time 10 https://<host>/up | grep -iE '^(HTTP/|cf-cache-status:)'
   ```

   Behind Cloudflare Access (Develop, or pre-launch Production) this redirects to the login
   instead, which is expected — never bypass `/up` in Access. A 200 shows current health only with a
   `cf-cache-status` of `DYNAMIC` or `BYPASS`, as in delivery's health check; otherwise, report the
   current health as unverified, and a cache status such as `HIT` or `MISS` also as Cloudflare
   caching `/up`, which delivery refuses. The service token exists only in delivery's secrets, and
   the delivery run shows health only at deploy time.

2. **Cloudflare settings**, when Cloudflare rather than the origin shaped the response (a 52x, a
   challenge, an unexpected login redirect or 401), the origin answers every page with 403,
   delivery's Cloudflare check failed, or the app (its log or Discord notification, not XServer's
   access log) records Cloudflare's addresses as its visitors': follow the matching parts of
   [Reading the settings with `cf`](../../../docs/infrastructure.md#reading-the-settings-with-cf).
3. **XServer web error log**, for failures the application never saw (500s without a Laravel entry,
   TLS, rewrite, or permission problems). It answers `{"domain": …, "log": "…"}`:

   ```bash
   xserver --format json server log error --domain <apex> --lines 50
   ```

4. **XServer access log**, for whether a request arrived, its status, and frequency: the same with
   `log access`.
5. **Cron**: `xserver --format json server cron list`, answering `{"crons": [...]}` for every site on
   the account.

## 3. Attribute and limit log lines

- XServer files a subdomain's web logs under its parent, so always pass the apex to `--domain`.
- **Access log**: only the first field, the serving host, assigns a line to an environment. Requests
  through Cloudflare record its edge as the client; `.htaccess` refuses every other request with
  403, ACME challenges aside
  ([TADR-0019](../../../docs/adr/template/0019-cloudflare-in-front-of-xserver.md)).
- **Error log**: the path `/home/<account>/<apex>/<site>/` names the site (`public_html` for the
  apex, the hostname for a subdomain); siblings such as `cache` belong to none.
- A hostname elsewhere in a line (referer, URI, PHP output) never attributes it. `--keyword` matches
  the whole line, so it can narrow to a subdomain but never to the apex.
- Start at `--lines 50`, prefer `--keyword` over more lines, and quote only the lines carrying the
  finding.
- `storage/logs/laravel-<date>.log` is unreachable from here. For a 5xx, ask the user for the
  Discord notification (request ID, environment, exception class, HTTP details, `file:line`, never
  the message) or the response's `X-Request-Id`, and correlate it with the code.

Done when the finding names the environment, the release it was checked against, and its evidence
source. A cause in application code goes back to normal development.
