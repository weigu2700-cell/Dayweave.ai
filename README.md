# DayWeave.ai

**English** · [简体中文](README.zh-CN.md)

An AI-native family workspace for shared schedules, tasks, and everyday life. Built with TypeScript.

The goal is to help a family answer two everyday questions together. What’s coming up, and who’s taking care of it?

## What works today

This repository contains the initial application scaffolding. The Web and Mobile home screens each show the project name and a local startup message. Neither screen calls the server. The only API endpoint is `GET /api/health`, which returns HTTP 200 and `{"status":"ok"}`.

HTTP errors use [RFC 9457 Problem Details](https://www.rfc-editor.org/rfc/rfc9457#section-4.2.1) with the media type `application/problem+json`. For example, an unknown route returns HTTP 404 and `{"type":"about:blank","title":"Not Found","status":404}`. The server omits optional `detail` to keep raw exception messages private.

## Roadmap

The following capabilities are planned. None are available in this build.

- **Shared schedules** — See family commitments in one calendar.
- **Shared tasks** — Agree on who will handle each task and track completion.
- **AI assistance** — Turn everyday requests into proposed events and tasks for the family to review.

## Run locally

The verified environment uses Node.js 26.15.0 ([.node-version](.node-version)) and Bun 1.4.5 ([package.json](package.json)). Bun manages dependencies and scripts. Node.js runs the API. Before starting the server, [start PostgreSQL](#local-postgresql) and [configure DATABASE_URL](#server-configuration).

From the repository root, install dependencies and start all three apps.

```sh
bun install --frozen-lockfile
bun run dev
```

To run just one app, use its command below instead of starting the full workspace.

| App | Command | Default address |
| --- | --- | --- |
| [Web](apps/web) | `bun run dev:web` | [Web home](http://localhost:3000/) |
| [Mobile](apps/mobile) | `bun run dev:mobile` | [Metro status](http://localhost:8081/status) |
| [Server](apps/server) | `bun run dev:server` | [API health](http://localhost:4000/api/health) |

Open the mobile project in Expo Go for SDK 58. The Metro status link only checks the bundler. To launch a configured simulator or emulator, stop any running Metro instance first, then run `bun run --filter @dayweave/mobile ios` or `bun run --filter @dayweave/mobile android`.

### Server configuration

Copy [apps/server/.env.example](apps/server/.env.example) to `apps/server/.env`. Replace the password placeholder in `DATABASE_URL` with the URL-encoded value of `POSTGRES_DEV_PASSWORD`. Nest reads `.env` from the working directory (`apps/server` for workspace scripts). Git ignores the local file.

Process variables take precedence over `.env`. Only missing values use defaults. Invalid values stop startup before the server listens.

| Variable | Accepted values | Default |
| --- | --- | --- |
| `DATABASE_URL` | `postgres://` or `postgresql://` URL with host and database name | Required |
| `NODE_ENV` | `development`, `test`, `production` | `development` |
| `PORT` | Decimal digits representing an integer from 1 to 65535 | `4000` |
| `HOST` | Non-empty string after trimming whitespace | `0.0.0.0` |
| `LOG_LEVEL` | `trace`, `debug`, `info`, `warn`, `error`, `fatal`, `silent` | `info` |
| `CORS_ORIGINS` | Comma-separated exact HTTP(S) origins without paths. An empty value disables CORS. | `http://localhost:3000` in development, disabled otherwise |

Allowed origins can use GET and HEAD with Content-Type and read X-Request-ID. Cross-origin credentials are disabled. Only production sends HSTS, scoped to the current host.

The server generates a new UUID for each request and returns it in `X-Request-ID`. Fastify logs the same `reqId` with the method, route template, status and duration in milliseconds. Completion logs use `info`, and server errors use `error`. Nest lifecycle logs are independent.

### Local PostgreSQL

In [infra/postgres](infra/postgres), copy `.env.example` to `.env` once and fill in two different random passwords. Keep this file private. The image applies these passwords only when initializing empty volumes.

```sh
cd infra/postgres
docker compose up -d --wait
docker compose ps
# When finished, run docker compose stop
```

| Cluster | Local endpoint | Database and user |
| --- | --- | --- |
| Development | `127.0.0.1:55432` | `dayweave_dev` |
| Test | `127.0.0.1:55433` | `dayweave_test` |

Each cluster uses a separate network and named volume. Stopping the containers preserves both datasets.

Drizzle uses one pg pool per server process. Startup checks the connection with `SELECT 1` before listening. If the check fails the process exits. Shutdown closes the pool. `GET /api/health` checks HTTP liveness only.

Server E2E tests and `bun run check` require the test cluster. They ignore the inherited `DATABASE_URL` and use the fixed test endpoint above with `POSTGRES_TEST_PASSWORD` from the environment or `infra/postgres/.env`. The Server CI job provides a temporary PostgreSQL service.

### Local database migrations

The initial migration creates tables for internal users, families and family members. Each family can have at most one owner, who must have a linked user account. Nicknames and avatar URLs are optional. Accounts start active. Server checks deny sign-in and family access for disabled accounts while preserving profiles and memberships. Login and family endpoints are not available yet.

The internal `FamiliesService.createFamily` method takes a trusted user ID, a family name that is nonblank after trimming and an owner display name. It locks and checks the active account, creates the family and owner in one transaction, and returns the family and member IDs. If either write fails, both roll back.

`FamiliesService.listMyFamilies` and `getFamily` use a trusted user ID to return only families the active account belongs to. Each summary includes the family ID and name plus the caller's member ID, display name and role. The list shows the most recently joined families first, breaking ties by ascending family ID. A missing family and an inaccessible family both produce the same 404 exception.

The internal `FamilyMembersService.listMembers` lets active owners and members view their own family's roster. It lists the owner first, then members by join time and member ID in ascending order. Each entry contains only the member ID, family display name, role and `hasAccount`. This flag stays true when a linked account is disabled.

Only the target family's owner with an active account can call `FamilyMembersService.addUnlinkedMember`. The request accepts only `displayName`. Both owner and member display names must contain 1–50 Unicode code points after trimming. Names may repeat. Each call creates a separate member with role `member` and `hasAccount: false`, without creating a user.

Database triggers maintain `updated_at` for users and families. The server never runs migrations on startup. Go directly to step 3 to apply existing migrations. Start at step 1 after changing `apps/server/src/database/schema/*.ts`.

1. From the repository root, run `bun run --filter @dayweave/server db:generate`.
2. Review the SQL, snapshots and journal in `apps/server/drizzle/` and version them with the schema. Never edit or delete applied migrations.
3. Run `bun run --filter @dayweave/server db:migrate` once against the local development database. Use the exact host, port, user and database above with a URL-encoded password and no URL parameters. Do not run multiple migrations concurrently.

`bun run test:server:e2e` generates a disposable fixture in a temporary directory, verifies rollback, retry and replay in a unique test schema, and removes it. No production migration command is provided. See the [migration recovery notes](apps/server/README.md#迁移与恢复).

## Repository layout

| Path | Purpose and verified stack |
| --- | --- |
| [apps/web](apps/web) | Next.js 16.5.1 App Router · React 19.3.1 · Tailwind CSS 4.3.3 · TypeScript 5.9.3 |
| [apps/mobile](apps/mobile) | Expo 58.1.4 · Expo Router 58.1.1 · React Native 0.88.2 · React 19.3.0 · TypeScript 6.0.3 |
| [apps/server](apps/server) | NestJS 12.6.3 · Fastify 5.12.8 · TypeScript 6.0.3 |
| [packages/contracts](packages/contracts) | Shared TypeScript contracts for Server, Web and Mobile |
| [infra](infra) | Local PostgreSQL development and test environments |
| [docs/architecture](docs/architecture) · [docs/product](docs/product) | Reserved for architecture and product documentation |

Bun Workspaces covers `apps/*` and `packages/*`. After changing dependency declarations, run `bun install` at the root and keep a single [bun.lock](bun.lock). The [hoisted layout](bunfig.toml) avoids duplicate Expo native modules in this setup. Each app declares its own dependencies and keeps its own strict TypeScript configuration. Keep Mobile aligned with the Expo SDK and avoid importing another app’s internals.

Use `import type` from `@dayweave/contracts` for `FamilyRole`, `FamilySummary`, `FamilyMemberSummary`, `AddUnlinkedMemberRequest` and `CreateFamilyResponse`. The package has no runtime exports. Database types and input validation stay in Server.

## Local verification

Run the full checks from the repository root. After the frozen install, the checks below run in order and stop on the first failure. Expo Doctor requires network access.

```sh
bun install --frozen-lockfile
bun run check
```

To run a single check, use the corresponding command below.

| Check | Root command |
| --- | --- |
| Lint | `bun run lint` |
| TypeScript | `bun run typecheck` |
| Server unit and E2E tests | `bun run test` |
| Next.js | `bun run build:web` |
| NestJS | `bun run build:server` |
| Expo Doctor | `bun run doctor:mobile` |
| Expo Export (iOS, Android, Web) | `bun run export:mobile` |

Use `bun run test:server` for unit tests alone or `bun run test:server:e2e` for E2E alone.

The [GitHub Actions workflow](.github/workflows/ci.yml) defines four parallel jobs (Quality, Web, Server, Mobile) for pushes to main, pull requests targeting main and manual runs. Each job performs its own frozen install. Check the Actions run for remote results.

During DEV-00.1, all three apps passed type checks and lint. Both production builds and the server unit and E2E tests passed. Expo Doctor passed 20 of 20 checks. Expo exported iOS, Android and Web bundles to `apps/mobile/dist/`. The home screen was verified in an iOS simulator. Android runtime and physical devices remain unverified.

## License

No project-wide license has been selected. The [Expo template notice](apps/mobile/LICENSE) applies to the template code.
