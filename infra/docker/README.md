# Local services for OVRANTO

This Docker Compose stack starts only **PostgreSQL 17**, **Redis 8**, and **Mailpit**.
All six applications (API, Athlete Web, Trainer Web, Admin, Landing and Mobile) run on your host using pnpm.

## Quick start

Install Node.js 24, the pnpm version pinned in root `package.json`, and Docker Engine/Desktop with Compose v2. On Linux, ensure your current user can access the Docker daemon; on Windows, use Linux containers.

From the monorepo root, create the ignored local environment files **only if they do not already exist**.

Linux/macOS (shell):

```sh
test -e infra/docker/.env || cp infra/docker/.env.example infra/docker/.env
test -e apps/api/.env || cp apps/api/.env.local.example apps/api/.env
```

Windows (PowerShell):

```powershell
if (-not (Test-Path infra/docker/.env)) { Copy-Item infra/docker/.env.example infra/docker/.env }
if (-not (Test-Path apps/api/.env)) { Copy-Item apps/api/.env.local.example apps/api/.env }
```

Customize the local PostgreSQL credentials in both files before starting services. Keep the database host/port, username and password aligned. Do not commit either file. The example credentials are not suitable for public networks or production.

For Admin and Trainer development, set the corresponding exact origins in `apps/api/.env` (preserving any other explicitly required local origins):

```dotenv
APP_URL=http://localhost:3000
ADMIN_APP_URL=http://localhost:3003
TRAINER_APP_URL=http://localhost:3004
CORS_ORIGINS=http://localhost:3000,http://localhost:3003,http://localhost:3004
```

Use each app's `.env.example` as a reference for its ignored local configuration. Web, Trainer and Admin use a server-only `OVRANTO_API_INTERNAL_URL` pointing to the trusted API origin; never expose it through `NEXT_PUBLIC_*`. The legacy `GYM_API_INTERNAL_URL` is supported during transition. Both nonblank values must be valid and agree; fixed Docker images and the pilot Compose supply both as http://api:3000 for rollback compatibility. Follow the [Admin guide](../../apps/admin/README.md) for existing authorized operator accounts and the [Mobile guide](../../apps/mobile/README.md) for emulator/physical-device networking and Expo Web origins. Keep Landing indexing disabled for local development.

Run the shared setup commands in either shell. Before migrating or seeding, confirm the actual `DATABASE_URL` points to the intended local development database, not test, shared staging or production. For legacy pre-reset databases, stop and follow the [migration history policy](../../docs/database-baseline-reset.md).

```sh
pnpm install --frozen-lockfile
pnpm db:up
pnpm --filter @ovranto/api db:generate
pnpm --filter @ovranto/api db:migrate:deploy
pnpm --filter @ovranto/api db:seed
pnpm dev
```

See the [application and port table](../../README.md#applications-and-local-development) for individual commands. Mailpit's inbox is at http://localhost:8025 and its SMTP listener defaults to 127.0.0.1:1025. Register a local user or request password recovery and inspect the message in Mailpit. Mailpit **does not send messages to real email recipients**.

**Note:** The init script creates `gym_app_test` for future local e2e runs
only when a new PostgreSQL data volume is first initialized.
It does **not** apply test migrations or run test seeds automatically.

## Commands

- `pnpm db:up` — start local services (PostgreSQL, Redis, Mailpit)
- `pnpm db:ps` — inspect containers
- `pnpm db:logs` — follow service logs
- `pnpm db:down` — stop containers while retaining data volumes
- `pnpm dev` — start all six application dev tasks using Turborepo
- `pnpm dev:api`, `pnpm dev:athlete`, `pnpm dev:website`, `pnpm dev:admin`, `pnpm dev:trainer`, `pnpm dev:mobile` — start separately

## Safety

Docker ports are bound to **127.0.0.1 only**, not all interfaces.
PostgreSQL, Redis, and Mailpit messages persist in named volumes.
There is **no** root script that destroys volumes or resets databases.
The example URLs are local-only; they must never be used for a public deployment.

If port 5432, 6379, 1025 or 8025 is already in use, modify the mapped port in
`infra/docker/.env`, and also update the corresponding API URL(s).
If you change `MAILPIT_SMTP_PORT`, update `SMTP_URL` in `apps/api/.env`.
The host-run API should use `smtp://127.0.0.1:1025`; only APIs running
inside the same Docker network should use `smtp://mailpit:1025`.
Use `NODE_ENV=development` for local Mailpit: production requires encrypted SMTP.
Do not add Resend API keys or any real mail credentials to the example env files.

On Windows, start Docker Desktop with the Linux container backend
before using these commands. The initialization shell script must use LF endings.

## DEP06 — Full-stack Compose pilot

The existing API-only production baseline and digest override are unchanged.
Layer `compose.full-stack.yaml` after `compose.prod.yaml` to add Landing,
Athlete Web, Trainer Web and Admin, with loopback-only ports, bounded
resources and a shared private API alias. Explicit Admin/Trainer origins
are required. This is not an approved production release: web images are
local pilots, Landing is non-indexable, and TLS/proxy and signed web artifacts
are pending DEP07/08. Do not combine the API-only digest override with this
pilot as a release manifest.

For a disposable rehearsal from the repository root (Docker Engine and
Compose supporting the `!reset` tag, Node 24):

```bash
node scripts/full-stack-rehearsal.mjs
```

The runner creates a random project, private temporary synthetic credentials,
an internal network, fresh PostgreSQL and Redis, and unique local image tags.
It validates isolation before any migration, explicitly runs the one-shot
migration against its own database, waits for five healthy applications,
checks real NestJS readiness through the three web rewrites, and removes only
the rehearsal containers, volumes, network and image tags. No host port,
real SMTP, seed, DNS, production database, user records or feature activation.
Existing development containers are untouched. Build needs registry access;
runtime has no external network. The local HTTPS origin strings are synthetic,
not public TLS evidence; SMTP is restricted to a disposable internal TLS sink. Do not run the
rehearsal overlay directly. If interrupted, inspect only the random project
before cleanup. No production authorization. See the
[full-stack plan](../../docs/operations/full-stack-deployment-plan.md).

## DEP07 — Reverse proxy candidate

See [Caddy edge pilot](../proxy/README.md) for the fixed host routes,
offline TLS smoke and separate production environment template. No public
proxy is started by Compose or CI.

## Home-hosted staging candidate

See the [home-hosted staging architecture](home-hosted-staging.md) for
the proposed isolated persistent deployment and tunnel acceptance sequence.
The existing disposable runners and production gates remain unchanged.
