# AICS Portal performance

- Audit the portal entry points, assets, rendering and data fetching, API queries and indexes, and hosting settings against the requested optimizations. Record the production-build Lighthouse baseline.
- Fix measured bottlenecks and missing optimizations. Keep authorization and data freshness intact. Verify the existing CDN, compression, minification and connection reuse before changing configuration.
- Compare production builds with Lighthouse and browser checks using local fixtures. Run lint, typecheck, the production build, relevant regression tests, and independent review before marking the PR ready.
