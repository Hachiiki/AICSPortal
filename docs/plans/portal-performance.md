# AICS Portal performance

- Audit the portal entry points, assets, rendering and data fetching, API queries and indexes, and hosting settings against the requested optimizations. Record the production-build Lighthouse baseline.
- Fix measured bottlenecks and missing optimizations. Keep authorization and data freshness intact. Verify the existing CDN, compression, minification and connection reuse before changing configuration.
- Compare production builds with Lighthouse and browser checks using local fixtures. Run lint, typecheck, the production build, relevant regression tests, and independent review before marking the PR ready.

## Audit and implementation

| Area | Finding and change |
| --- | --- |
| Images | The 1.87 MB SVG logo was used at up to 96 CSS px. Its 192 px PNG is 13.3 kB. The ID background uses lossless WebP at its original size, and the campus JPEG was recompressed. Older asset URLs redirect. Off-screen images defer their load. Announcement uploads already use Sharp to limit dimensions and convert to WebP. |
| JavaScript and CSS | Next.js minifies production JS and CSS and already splits PDF exports on demand. The SPA entry previously imported every role screen. The sign-in view now renders on the server when there is no session cookie. Portal code and secondary views load in separate chunks. |
| Rendering and input | The workspace has loading fallbacks for authentication and secondary views. Directory search debounces filtering. Portal search builds its index after the first query. Faculty prefetch runs once per session and irrelevant role requests are skipped. Telemetry libraries load after analytics consent. |
| Caches and compression | Vercel provides the CDN and response compression. Public assets have a one-day cache policy. Authenticated API responses stay private. The server caches branch schedule data and the admin dashboard calculation. Admin writes expire dashboard data through a Next cache tag. Under Caddy, admin stats read directly so replicas see the same database updates. |
| MongoDB | The app already pools connections through a shared driver client. The new indexes cover grade batches, inbox, outbox, attendance, and announcement reads. Exact grade batches share a lookup while keeping conditional writes and audit records. The outbox sends only the selected groups to the app. |
| Pagination | Admin enrollment renders 25 rows per page. Its existing API still returns the full collection to calculate the totals. Faculty outbox pagination now groups, clamps, and selects its page in MongoDB. |
| Load balancing | Vercel provides routing and autoscaling on the hosted app. Self-hosted Caddy supports multiple private Next.js upstreams, active health checks, and gzip/zstd. |

## Index rollout

Run `node scripts/apply-performance-indexes.mjs` from the dev checkout with `MONGODB_URI` and `MONGODB_DB` injected for the intended database. The migration adds five non-unique indexes and can be run again. The original rollout called for applying the indexes first. [The production release](https://github.com/Hachiiki/AICSPortal/pull/120) verified the new query paths with the existing indexes and allows the five new indexes to roll out independently. The repository records local execution. Production Atlas confirmation is an operator check. The production release process ports runtime changes to `main` and keeps the migration on the dev branch.

## Comparison method

Compare the `f3ae523` baseline with the candidate using production builds of Next.js 16.4.6 and the same localhost environment. Run three Lighthouse mobile sign-in audits per build and report medians. Use seeded accounts to check authenticated views, query plans, cache invalidation, pagination, and grade writes. Hosted speed will also depend on region, database latency, and concurrent traffic.
