# Request rate limiting

The portal uses MongoDB-backed counters in production and preview. Local development uses in-memory counters. [Security release](https://github.com/Hachiiki/AICSPortal/pull/117) · [Limiter source](../src/lib/rate-limit.ts)

The proxy applies budgets to API and document requests. Next.js build assets and other static assets bypass the proxy matcher and can be served by the CDN. The proxy has separate sign-in, scheduled-cleanup and health tiers. The response returns `429` with `Retry-After` when it reaches a budget.

| Proxy tier | Requests | Window |
| --- | ---: | --- |
| Sign-in | 100 | 5 min |
| API reads | 300 | 5 min |
| API writes | 120 | 5 min |
| Notification cleanup | 12 | 5 min |
| API health | 120 | 1 min |
| Document requests | 300 | 1 min |

The proxy keys authenticated requests by an account identity when available. It uses Vercel's ingress address or the address supplied by the sole trusted Caddy ingress for other requests. Invalid or absent addresses share an unknown-IP budget. MongoDB bucket IDs are HMACs, and expired buckets have a TTL index. Instances can cache an existing denial locally until its authoritative window expires.


Separate route checks allow ten sign-in attempts per client and username, ten password-change attempts per campus and account, ten profile upload grants, and 30 material upload grants per 15 minutes. An unavailable shared request store returns a temporary 503 before the proxy admits the request.

## Verification and issue history

Request-security tests exercise the ingress policy, tier selection and local limiter. The security release exercised shared counters against a disposable MongoDB database. Issues [#71](https://github.com/Hachiiki/AICSPortal/issues/71) and [#77](https://github.com/Hachiiki/AICSPortal/issues/77) still describe the previous implementation. The code addresses both findings through trusted ingress and shared counters. The October design and its original 21 checks remain in Git history.
