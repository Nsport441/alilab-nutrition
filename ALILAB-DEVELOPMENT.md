# AliLab Nutrition — local development

This fork is based on NutriTrace v1.4.0 (upstream commit `e0954a41e96811e44fb318113457adf4a59b35ef`). The `alilab-dev` branch is the development line. Preserve upstream notices, LICENSE, LICENSES.md and attribution; review AGPL-3.0 obligations for each deployed revision, and provide the corresponding source to remote users. Upstream: https://github.com/TraceApps/nutritrace.

## Isolated local build

The upstream Dockerfile builds the Svelte/Vite frontend and serves it through Node/Express with SQLite. The AliLab Compose file uses the checked-out source, not the upstream prebuilt image. It creates its own project, network and named data volumes. The reference install on localhost:3001 is not used by this project.

From a clean checkout of the development branch:

```bash
cd ~/projects
git clone --branch alilab-dev https://github.com/Nsport441/alilab-nutrition.git alilab-nutrition-dev
cd alilab-nutrition-dev
git remote add upstream https://github.com/TraceApps/nutritrace.git
```

If the checkout already exists, use it instead of cloning again. Verify the current branch and local changes before pulling.

Generate separate local-only secrets once. Do not copy the reference instance's secrets or database:

```bash
if [ ! -e .env.local ]; then
  (
    umask 077
    set -C
    printf 'JWT_SECRET=%s\nTOKEN_ENC_KEY=%s\n' \
      "$(openssl rand -hex 48)" "$(openssl rand -base64 48)" > .env.local
  )
fi
chmod 600 .env.local
git check-ignore .env.local
```

The upstream ignore rules exclude .env.local from Git and .env files from the Docker build context.

Use the explicit AliLab Compose file for every development command:

```bash
docker compose --env-file .env.local -f compose.alilab-dev.yml config --quiet
docker compose --env-file .env.local -f compose.alilab-dev.yml up -d --build
docker compose --env-file .env.local -f compose.alilab-dev.yml ps
docker compose --env-file .env.local -f compose.alilab-dev.yml logs --tail=60
curl -i http://127.0.0.1:3002/api/health
```

Open http://127.0.0.1:3002 in a separate browser profile from the reference instance (localhost:3001). Complete a new setup with synthetic test data only. A fresh installation can return HTTP 503 with setup_required until setup completes; expect HTTP 200 and {"ok":true} afterwards. Verify the About page includes the AliLab attribution and source link.

This is loopback-only HTTP development: INSECURE_COOKIES is enabled for this environment only. Never use this configuration as a public deployment. Update checks are off to avoid offering an upstream replacement for the development build. No external AI keys or real health data should be used.

To stop, preserving data:

```bash
docker compose --env-file .env.local -f compose.alilab-dev.yml down
```

Do not add `-v` unless intentionally deleting the development database and uploads.

## Code map and next validation

- Frontend and routes: `src/App.svelte`, `src/routes/`.
- Translation registration: `src/i18n/index.js`; locale files: `src/i18n/*.json`.
- Backend: `server/index.js`, `server/routes/`, `server/db.js`.
- Nutrition calculation shared module: `src/lib/nutrition.js`.
- About and attribution: `src/routes/settings/About.svelte`.
- Tests: `scripts/*.test.js`; upstream scripts: `npm test`, `npm run i18n:check`.

Before public release: build and run, test persistence, authentication and cross-account isolation, verify nutritional calculations, implement Persian localization and RTL with approved brand assets, check licenses for assets/data, assess dependencies and secure HTTPS deployment. No production readiness is asserted.
