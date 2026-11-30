# Development, preview and production

Use [the environment template](../example.env.local) for variable names and leave real values outside Git. Each environment needs its own MongoDB credentials and sign-in secret.

| Setting | Local development | Vercel Preview | Production |
| --- | --- | --- | --- |
| Runtime classification | `next dev` defaults to development | Vercel preview always classifies as staging | Vercel production always classifies as production. Self-hosted `next start` defaults to production. |
| `MONGODB_URI` | Disposable local database or designated QA server | QA cluster | Production cluster |
| `MONGODB_DB` | Set explicitly for local work. The development fallback is `aics_portal`. | Required explicitly. Use the preview database. The app rejects `aics_portal` in staging. | Set explicitly. Vercel production falls back to `aics_portal`. Self-hosted production requires the variable. |
| `AUTH_SECRET` | Required, at least 32 bytes | Required, at least 32 bytes | Required, at least 32 bytes |
| Demo sign-in | Both `next dev` and `NEXT_PUBLIC_ENABLE_DEV_DEMO=true` are required | Disabled | Disabled |

Outside Vercel, `APP_ENV=staging` or `APP_ENV=production` overrides the runtime classification. Vercel's production and preview classifications take precedence. [Resolution code](../src/lib/env.ts)

## Optional providers

- Email verification needs `APP_PUBLIC_ORIGIN`, `RESEND_API_KEY`, and `EMAIL_VERIFICATION_FROM` for a verified sender. A preview deployment needs its own matching origin if testing live delivery.
- Cloudinary profile and material uploads require the three signed presets named in the template. Announcement images use the portal's own image endpoint.
- Vercel notification cleanup uses `CRON_SECRET`. The admin cleanup action uses its signed-in session.
- Start Caddy replicas with the same build, database, and signing secret. Enable `TRUST_CADDY_PROXY=1` only where Caddy is the sole ingress and supplies the client address. [Caddy configuration](../Caddyfile)

Run `npm ci` and `npm run dev` for the local workflow. The lockfile and package engine specify the dev branch's toolchain. The [active CI workflow](../.github/workflows/ci.yml) runs lint, typecheck, build, dependency audit, authorization tests, and the development browser job. [The CI copy](ci-workflow.yml) mirrors it.
