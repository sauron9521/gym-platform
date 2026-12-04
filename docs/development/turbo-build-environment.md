# Build-time environment inputs

Turborepo hashes `LANDING_SITE_URL`, `LANDING_ALLOW_INDEXING`, `NEXT_PUBLIC_UMAMI_WEBSITE_ID` and `NEXT_PUBLIC_UMAMI_SCRIPT_URL` for the `build` task. The Landing app uses these public inputs for canonical metadata, search indexing (PR #209) and optional analytics (PR #212). Reusing an old `.next` output could publish stale URLs, indexing rules or analytics settings.

`OVRANTO_API_INTERNAL_URL` and the transitional `GYM_API_INTERNAL_URL` are both global environment dependencies for the authenticated Next.js build. Both affect task hashes; conflicting origins fail closed, and canonical-only or legacy-only configurations are supported outside fixed Docker images. Never assume a runtime change can alter a compiled rewrite. Expo's `EXPO_PUBLIC_*` variables are framework-inferred by Turborepo; do not put server secrets under `EXPO_PUBLIC_*`.

The root build task currently hashes these Landing-specific values for all workspaces, which can invalidate unrelated builds. App-specific task configuration can be evaluated separately if these unnecessary rebuilds become measurable.

Production values are not required in PR CI. After changing build inputs, run `pnpm test:tooling`, `pnpm format:check` and the affected app's production build. Cache correctness does not replace release-time validation of the real domain, indexability or analytics provider.

The four Next.js standalone build flags now prefer OVRANTO_ATHLETE_STANDALONE, OVRANTO_WEBSITE_STANDALONE, OVRANTO_TRAINER_STANDALONE and OVRANTO_ADMIN_STANDALONE. Legacy GYM_WEB_STANDALONE, GYM_LANDING_STANDALONE, GYM_TRAINER_STANDALONE and GYM_ADMIN_STANDALONE remain readable; explicit conflicting values reject configuration. Both aliases are hashed for build and typecheck. LANDING_ENABLE_I18N_ROUTES is also hashed for build because it changes locale publication and sitemap output. No public route or indexing policy changed.
