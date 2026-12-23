# Runtime investigation from local agents

Read-only credentials are the safety boundary: XServer's server-scoped API key and a `cf` profile
limited to read scopes. Wrappers or MCP servers would add maintenance without strengthening it. The
`cf` profile also leaves out Transform Rules, whose read scope exposes the origin secret of
[TADR-0019](0019-cloudflare-in-front-of-xserver.md), so agents judge that rule only by its effect.
An explicitly invoked `runtime-investigate` skill keeps operational detail out of ordinary sessions.
Remote writes stay out of scope.

Release stamps and production log-access routes are rejected to avoid production machinery for
occasional diagnostics; local agents hold no SSH keys and correlate existing delivery and Discord
evidence instead, accepting an undetermined live commit when evidence is incomplete.
