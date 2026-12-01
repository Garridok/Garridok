### Antonio Garrido · full-stack developer in Huelva, Spain

I build [**SafeOnuba**](https://safeonuba.com), a connected-worker safety platform for industrial sites: wearables and phones that report position, SOS and falls, and a live control-room panel with geofences, alerts, and evacuation roll call.

Most of my work lives in private repositories, so the numbers below are generated from the API by a [small script](scripts/stats.mjs) in this repo. Aggregates only.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/stats-dark.svg">
  <img src="assets/stats-light.svg" alt="Commit, pull request and language statistics, private repositories included" width="840">
</picture>

#### What I'm working on

- **Panel** — Next.js (App Router), TypeScript, Tailwind, MapLibre. Real-time map, zone editor, alert triage, evacuation and roll call.
- **Database as the engine** — Postgres on Supabase with PostGIS, row-level security, and `pg_cron`. Alert rules, geofence checks and data retention run in SQL, with a test suite that rebuilds the schema from zero in CI.
- **Devices** — Kotlin and Jetpack Compose for Wear OS and Android: offline-first queue on disk, adaptive GPS sampling, fall detection, kiosk mode.
- **Public API** — Hono and OpenAPI, signed webhooks, per-client sandbox.
- **Ops and security** — GitHub Actions, three environments on a VPS behind nginx, CSP, MFA and Entra ID sign-in, pre-pentest hardening.

#### Also

Client work at ConectaK (web and mobile, React Native). Earlier: Terraform and CI/CD on Azure.

[safeonuba.com](https://safeonuba.com)
