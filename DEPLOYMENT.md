# Weather Command V5.1 — Workers deployment

Canonical frontend: public/. Backend: worker.js. Previous folders are retained for rollback only.

Cloudflare Workers Builds: root directory `/` (repository root), no build command, deploy command `npx wrangler deploy`. Production branch main. Test `/`, `/home.js`, `/compare.js`, and `/api/weather?url=https%3A%2F%2Fapi.weather.gov%2Fpoints%2F38.1741%2C-85.7365`. Confirm actual observation timestamps and upstream data. Not approved for operational deicing decisions. Open-Meteo free access is noncommercial; verify licensing before workplace use.
