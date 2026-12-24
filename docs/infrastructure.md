# External infrastructure state

Production facts outside repository configuration and the constraints they impose.

## XServer toolchain and web layers

- **Composer PHARs**: provisioned manually at `~/opt/bin/composer-<version>` in Develop and
  Production before repository configuration selects that version; `delivery` verifies the binary
  and version without installing it.
- **Web layers**: Cloudflare's proxy fronts vendor-managed nginx, which fronts Apache
  (`.htaccess`). Production web-layer behavior belongs in `.htaccess`; `.docker/nginx/` is local
  only.
- **Subdomain directories**: a subdomain's document root (Develop included) sits inside
  Production's and inherits its `.htaccess` authorization unless its own authorizes requests.

## Server environment settings

Delivery excludes `.env` and `.user.ini` and never writes them, so set these before an environment's
first deploy. Later `.env` changes take effect on the next deploy's `config:cache`.

| Setting                 | Value                        | Reason                                                                                                          |
| ----------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `APP_ENV`               | `production` or `develop`    | Production-only behavior and the debug check key on these names.                                                |
| `APP_DEBUG`             | `false`                      | Boot refuses `true` in both environments, because error pages would expose environment values and traces.       |
| `APP_URL`               | canonical HTTPS origin       | Trusted hosts and generated links come from it; another host serving the app must be added to `trustHosts`.     |
| `SESSION_SECURE_COOKIE` | `true`                       | Pins the `Secure` flag independently of HTTPS detection; an empty value turns it off.                           |
| `LOG_LEVEL`             | `info`                       | `debug` is local-only (`docs/logging-guidelines.md`).                                                           |
| PHP `display_errors`    | `Off`, per domain on XServer | Errors raised before Laravel handles them, such as at startup, reach the response where `APP_DEBUG` cannot act. |

## Cloudflare

Required on Develop and Production ([TADR-0019](adr/template/0019-cloudflare-in-front-of-xserver.md)).
Delivery checks what it can on
`HEALTHCHECK_URL`'s host, but cannot see SSL/TLS mode (`Full (strict)` vs `Full`, or Configuration
Rule overrides), visitor IP settings, Bot Fight Mode, Always Use HTTPS behind Access, alternate
hosts (such as `www`), or the ACME Bypass application;
[read those with `cf`](#reading-the-settings-with-cf). Step-by-step dashboard setup, SSL
issuance/recovery, and verification procedures live in the
[Wiki](https://github.com/lefmarna/harnavel/wiki).

| Setting                                                                                                                     | Value                                                                                                                                                                                           | Reason                                                                                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DNS records of the environment's hosts                                                                                      | Always Proxied (apex or first-level subdomains)                                                                                                                                                 | The origin refuses requests without the zone's header; never switch to DNS only for SSL issuance or renewal. Free Universal SSL excludes deeper subdomains.                                           |
| Origin SSL certificate                                                                                                      | XServer 無料独自SSL (initial issuance and post-expiry recovery via 他社ネームサーバーでのDNS認証; routine renewal via ACME HTTP-01)                                                             | Provides the valid origin certificate Full (strict) requires without disabling Proxy or using paid add-ons; on DNS validation failure, fix DNS rather than disabling Proxy or lowering Full (strict). |
| SSL/TLS encryption mode                                                                                                     | Full (strict), and no Configuration Rule lowers it for the hosts                                                                                                                                | Flexible sends the secret over plain HTTP, and Full sends it to any certificate.                                                                                                                      |
| Always Use HTTPS                                                                                                            | On                                                                                                                                                                                              | The origin refuses plain HTTP requests, which carry no secret, before its own redirect.                                                                                                               |
| Request Header Transform Rule                                                                                               | Per environment, for `(http.host in {<the environment's hosts>} and ssl)`, set static `X-Cloudflare-Proxy-Secret` to the environment's secret                                                   | Each `.htaccess` accepts only the SHA-1 of its own environment's secret; Develop and Production never share a secret.                                                                                 |
| XServer サーバーキャッシュ and Xアクセラレータ                                                                              | Off for both environments' domains, サーバーキャッシュ first                                                                                                                                    | XServer warns that its cache can serve content `.htaccess` restricts to anyone; Cloudflare caches static files instead.                                                                               |
| Pseudo IPv4                                                                                                                 | Not "Overwrite headers"                                                                                                                                                                         | It replaces `CF-Connecting-IP` with an address that is not the visitor's.                                                                                                                             |
| Managed Transform "Remove visitor IP headers"                                                                               | Off                                                                                                                                                                                             | It removes `CF-Connecting-IP`, so per-IP limits count Cloudflare's edges.                                                                                                                             |
| Bot Fight Mode                                                                                                              | Off                                                                                                                                                                                             | It can challenge delivery's checks, and rules cannot exempt them.                                                                                                                                     |
| Access application (Develop; optional on pre-launch Production)                                                             | Every host the Transform Rule covers, with an Allow policy for its users and a Service Auth policy for delivery; public Production uses no Access in principle                                  | A covered host outside Access serves files to anyone, at least while a deploy replaces them; `/up` stays behind Access and is never bypassed.                                                         |
| ACME challenge Access exception (Access-protected hosts only)                                                               | Dedicated Access application scoped strictly to `/.well-known/acme-challenge/*` with a Bypass (`Include Everyone`) policy; no other Bypass, path application, or public override under the host | Allows XServer free SSL HTTP-01 validation without disabling proxy or Access; never widen to `/.well-known/*` or bypass `/up`.                                                                        |
| Access Managed OAuth, 401 Response for Service Auth policies, and the account's Return 401 response for non-browser traffic | Off                                                                                                                                                                                             | Delivery expects anonymous requests to redirect to the login, which each replaces with a 401.                                                                                                         |

GitHub environment secrets (separate per environment): `HEALTHCHECK_URL` (`https://<host>/up`),
`CLOUDFLARE_PROXY_SECRET` (generate with `openssl rand -hex 32`), and the Access service token
(`CLOUDFLARE_ACCESS_CLIENT_ID` / `CLOUDFLARE_ACCESS_CLIENT_SECRET`) in Develop (and Production only
while Access is enabled pre-launch).

Setup order (Develop first, so no private release is exposed during new setup or migration):

1. On an existing private/Develop site being migrated, keep existing access restrictions or
   temporarily close the origin (see below); origin secret protection takes effect only once
   `delivery` replaces `.htaccess`.
2. Apply the origin, Cloudflare, and (before routing traffic or lifting legacy restrictions) Access
   settings in the table above.
3. Add the GitHub environment secrets and run `delivery`, which validates routing, Access redirects,
   and secret handling before replacing `.htaccess` and lifting any temporary closure. Confirm logs
   record visitor IPs, alternate hosts (such as `www`) redirect to the canonical host, and
   `/.well-known/acme-challenge/` is reachable.

**Secret rotation and emergency origin closure**: to rotate a secret, update the GitHub secret and
Transform Rule, then run `delivery` via `workflow_dispatch`; close the origin first if leaked, since
the previous `.htaccess` accepts the old secret until `rsync` replaces it. To close the origin (on a
leak or broken `.htaccess`), replace `.htaccess` over SSH with `Require all denied`; delivery's
pre-check directory overrides it, so `delivery` can still deploy.

### Reading the settings with `cf`

Agents read these settings with Cloudflare's official CLI,
[`cf`](https://developers.cloudflare.com/cf/get-started/), through a read-only profile that a person
signs in to once per machine:

```bash
cf auth create readonly --scopes zone.read zone-settings.read dns.read config-settings.read \
  managed-headers.read bot-management.read account-settings.read access.read access-org.read \
  access-service-token.read
```

- **Pass `--profile readonly` to every command.** The profile from a plain `cf auth login` can write
  to every product. A missing `readonly` profile fails rather than falling back to it; ask the user
  to sign in.
- **First confirm that this prints `[true,false]`:**

  ```bash
  cf auth whoami --profile readonly | jq -c '[.authenticated, .profile.overridden]'
  ```

  `whoami` exits 0 even without the profile, and `CLOUDFLARE_API_TOKEN`, even from this repository's
  `.env`, and the older `CF_API_TOKEN` outrank it without failing; ask the user to sign in or to
  unset them.

- **The scopes leave out Transform Rules**, because reading one prints the environment's origin
  secret. Judge the rule by its effect on requests through Cloudflare: an uncached page from the app
  shows that it works, while a 403 from the origin means a missing or wrong secret, or an origin
  closed as described above. Where Access answers first, only delivery's check shows this.
- **A person makes the changes.** Report the setting, its current value, and the required one.
- If the sign-in reaches several accounts, set `CLOUDFLARE_ACCOUNT_ID` to the one that owns the zone
  (`account.id` in `cf zones list`).

Zone commands take `--zone <apex>`; the `zero-trust` ones read the account and take no zone.

| Command                                           | Expected                                                                                   |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `cf dns records list --name-exact <host>`         | `proxied` is `true`, for every web host                                                    |
| `cf zones settings get ssl`                       | `strict`                                                                                   |
| `cf rulesets entrypoint get http_config_settings` | 404, meaning no Configuration Rules, or no rule sets `action_parameters.ssl` for the hosts |
| `cf zones settings get always_use_https`          | `on`                                                                                       |
| `cf zones settings get pseudo_ipv4`               | Anything but `overwrite_header`                                                            |
| `cf managed-transforms list`                      | `remove_visitor_ip_headers` is not enabled                                                 |
| `cf bot-management get`                           | `fight_mode` is `false`                                                                    |
| `cf zero-trust access applications list`          | See below                                                                                  |
| `cf zero-trust organization get`                  | `warp_auth_non_browser_401` is not `true`                                                  |
| `cf zero-trust access service-tokens list`        | Delivery's token has an `expires_at` in the future                                         |

Access policies list users' email addresses, so select fields. The list covers the whole account; for
the environment's hosts, the only `bypass` belongs to the ACME application and has `everyone` as its
only selector, delivery's Service Auth policy reads as `non_identity`, and neither 401 field is
`true`. Without the `access.read` scope the list comes back empty instead of failing, so an empty
list for a host that redirects to `cloudflareaccess.com` means the profile lacks it:

```bash
cf zero-trust access applications list --profile readonly | jq '.[] | {
  name, uris: [.destinations[]?.uri],
  policies: [.policies[]? | {name, decision}
    + ({include, require, exclude} | map_values([.[]? | keys[]]))],
  service_auth_401_redirect, managed_oauth: .oauth_configuration.enabled}'
```

## Scheduler

The template requires one cron entry per environment:

```cron
0 * * * * cd "<deploy-directory>" && /usr/bin/php8.5 artisan schedule:run >> /dev/null 2>&1
```

Task constraints: [TADR-0017](adr/template/0017-hourly-scheduler.md). XServer shares one cron memo
list across the account (up to 127 full-width / 255 half-width chars); prefix memos with app and
environment and point to `routes/console.php` rather than listing tasks (e.g.,
`<app> 本番|開発: Laravel スケジューラ（毎時0分）。実行内容は routes/console.php`).

## Host runtime constraints

- **Background work**: XServer runs no queue worker or other long-running process. Work queued on the
  configured `sync` connection runs inside the request and ignores its delay, so wrap what can follow
  the response in `defer()`, and schedule the rest.
- **Response header size**: an 8–9 KB `Link` header from `AddLinkHeadersForPreloadedAssets` caused
  vendor-layer 500s (`Premature end of script headers`, nothing in Laravel logs). Treat any header
  line over 8 KB as unsafe. `@vite` already emits `<link rel="modulepreload">` tags, and Cloudflare
  can convert `Link` headers to Early Hints, so recheck before sending any.
- **Client address and HTTPS**: behind Cloudflare, XServer sees Cloudflare's edge IP and HTTPS
  terminates over Full (strict) ([TADR-0019](adr/template/0019-cloudflare-in-front-of-xserver.md)).
  Recheck after changing the host or if logged addresses collapse to Cloudflare or internal ranges.
- **OPcache**: XServer runs `cgi-fcgi` with `opcache.validate_timestamps=1`,
  `opcache.revalidate_freq=2`, and no preload. Delivery keeps maintenance mode active across that
  revalidation window; recheck after changing the host, PHP version, or `.user.ini`, or if deploys
  serve stale code.
