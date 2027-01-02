# DayWeave.ai developer guide

[Product overview](../README.md) · [简体中文](development.zh-CN.md) · [Run locally](#run-locally) · [Repository layout](#repository-layout) · [Local verification](#local-verification)

## Project status

| Layer              | Available today                                                                                                                                                                                                                                                                                                                                               |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Web and mobile     | [Web](../apps/web/README.md) supports local email sign-in, family switching, a shared family note, task boards, task editing with change previews and one-step undo, scheduling, assignment, checklists and local AI drafts and suggestions for rescheduling or reassignment, members, invitations, joining and leaving. Mobile shows an offline sample calendar with language and theme controls. It does not access family data. |
| HTTP API           | Only `GET /api/health` is enabled by default. [Local email sign-in and session authentication](../apps/server/README.md#本机邮箱登录) require explicit opt-in. A local session enables [family creation, queries, member management, invitations, joining, leaving, a shared note and shared tasks](./product/family-http.zh-CN.md).                          |
| Local AI           | With an explicitly configured [on-device model](../apps/server/README.md#本机记事模型), members can draft a task with a title, category, date, optional time and checklist via HTTP. Web preselects an assignee locally only for an explicit, unique match. Generation does not save tasks.                                                                   |
| Email sign-in      | A single transaction consumes a valid six-digit code, creates or reuses the account and issues a seven-day session. Only an isolated test inbox is connected. Live mail and mobile sign-in are pending.                                                                                                                                                       |
| Account sessions   | The server can issue, restore and revoke independent seven-day sessions internally.                                                                                                                                                                                                                                                                           |
| Server internals   | The server creates a family and its owner in one transaction. Active accounts can view their families and member lists and change their own family display name. Regular members can leave a family. Owners can add and rename members without accounts and remove any non-owner member.                                                                      |
| Data and contracts | PostgreSQL stores users, sessions, families, memberships, invitations, family notes and family tasks. Scheduling and assignment changes require the current task version. Server validates family requests with shared Zod schemas. Web and Mobile can import the inferred types.                                                                             |

## Run locally

> To try the family workspace, complete the database setup and migration below. Start the server with `HOST=127.0.0.1 LOCAL_AUTH=true bun run dev:server` and run `bun run dev:web` in another terminal. Open [localhost:3000](http://localhost:3000/), use a test address such as `alex@example.test` and retrieve the code from the [local inbox](../apps/server/README.md#本机邮箱登录).

Use Node.js [26.15.0](../.node-version) and Bun [1.4.5](../package.json). Bun manages the workspace and scripts. Node.js runs the server. Run all commands from the repository root.

```sh
bun install --frozen-lockfile
```

**Preview a client** with `bun run dev:web` or `bun run dev:mobile`. Both work without PostgreSQL. For the full stack, install Docker with Compose and follow the steps below.

### 1. Configure the environment

Create the two local files on first setup. Keep existing files if you already have them.

```sh
cp -n infra/postgres/.env.example infra/postgres/.env
cp -n apps/server/.env.example apps/server/.env
```

- In `infra/postgres/.env`, set different random passwords for `POSTGRES_DEV_PASSWORD` and `POSTGRES_TEST_PASSWORD`. PostgreSQL uses these values only when initializing empty volumes.
- In `apps/server/.env`, replace `REPLACE_WITH_ENCODED_PASSWORD` in `DATABASE_URL` with the URL-encoded development password. Keep both files private.

### 2. Start PostgreSQL and apply migrations

```sh
docker compose -f infra/postgres/compose.yaml up -d --wait
bun run --filter @dayweave/server db:migrate
```

The migration command targets the local development database. Run it once per set of pending migrations. The server checks connectivity at startup but never runs migrations automatically.

### 3. Start the apps

Run `bun run dev` for all three apps, or choose one command below.

| App    | Command              | Local endpoint                                                |
| ------ | -------------------- | ------------------------------------------------------------- |
| Web    | `bun run dev:web`    | [localhost:3000](http://localhost:3000/)                      |
| Mobile | `bun run dev:mobile` | [Metro status on port 8081](http://localhost:8081/status)     |
| Server | `bun run dev:server` | [localhost:4000/api/health](http://localhost:4000/api/health) |

**Verify the API** in another terminal with `curl -i http://localhost:4000/api/health`. Expect HTTP 200 and `{"status":"ok"}`. This checks HTTP liveness only.

**Open the mobile app** in Expo Go for SDK 58. The Metro link checks the bundler. To launch a configured simulator or emulator, stop Metro first, then run `bun run --filter @dayweave/mobile ios` or `bun run --filter @dayweave/mobile android`.

## Repository layout

| Workspace                                   | Responsibilities                                                                                                  |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| [apps/web](../apps/web)                     | Browser UI with Next.js App Router, React and Tailwind CSS                                                        |
| [apps/desktop](../apps/desktop) | Electron window, local navigation and fixed backend proxy |
| [apps/mobile](../apps/mobile)               | Native screens and navigation with React Native and Expo Router                                                   |
| [apps/server](../apps/server)               | NestJS on Fastify, input validation, access control and Drizzle transactions                                      |
| [packages/contracts](../packages/contracts) | Family request and response schemas, inferred types and distinct IDs for users, families, members and invitations |
| [packages/workspace](../packages/workspace/README.md) | Business pages, session logic and styles shared by Web and Electron. [Refactoring plan in Chinese](engineering/shared-architecture-plan.zh-CN.md) |
| [packages/core](../packages/core) | Pure calendar and overlap calculations |
| [packages/api-client](../packages/api-client) | API functions with injected transport and response validation |
| [packages/design-tokens](../packages/design-tokens) | Semantic colors and generated CSS |
| [packages/i18n](../packages/i18n) | Chinese and English messages, language fallback and calendar formatting |
| [packages/ui](../packages/ui)               | Shared brand and task palette. Import platform components from `@dayweave/ui/web/*` or `@dayweave/ui/native/*`.   |
| [infra/postgres](../infra/postgres)         | Separate PostgreSQL instances for development and tests                                                           |

Each app declares its own dependencies and keeps its own strict TypeScript configuration. Use `import type` from `@dayweave/contracts` when only types are needed. Server validates requests and enforces permissions. Its database models stay private. After changing dependencies, run `bun install` at the root and update the single [bun.lock](../bun.lock).

## Local verification

Run `bun run check` after setup. It stops at the first failure. Server E2E tests use the test instance above and read `POSTGRES_TEST_PASSWORD` from the environment or `infra/postgres/.env`. They ignore the inherited `DATABASE_URL`. Expo Doctor requires network access.

`bun run test` runs Web unit tests, Server unit and HTTP tests, then `bun run test:e2e`. The latter builds Web and runs both Playwright suites in sequence, first with simulated responses and then against NestJS and PostgreSQL in a temporary test schema. Install Google Chrome. Playwright discovers the temporary loopback port assigned to each Next.js process.

| Check                         | Individual commands                               |
| ----------------------------- | ------------------------------------------------- |
| Static analysis               | `bun run lint` · `bun run typecheck`              |
| Server tests                  | `bun run test:server` · `bun run test:server:e2e` |
| Production builds             | `bun run build:web` · `bun run build:server`      |
| Mobile diagnostics and export | `bun run doctor:mobile` · `bun run export:mobile` |

`bun run lint` includes the repository-wide TypeScript check, also available as `bun run lint:style`. Use braces for `if` and `else` branches. Leave one blank line between adjacent statements when either is a block-bodied function, method, call with a block-bodied callback or control statement. Omit blank lines at block edges. Keep `else`, `catch` and `finally` on the line of the preceding closing brace.

[GitHub Actions](../.github/workflows/ci.yml) runs Quality, Web, Server and Mobile in parallel on pull requests to `main`, pushes to `main` and manual runs. The Server job uses a temporary PostgreSQL instance.

## Server reference

The [server guide](../apps/server/README.md) covers module structure, builds and migration recovery.

Email addresses are trimmed and lowercased. Codes expire after five minutes, after five failed attempts or on successful use. Resending is limited to once per minute and replaces the previous code. Disabled accounts cannot sign in.

[SessionsService](../apps/server/src/modules/sessions/sessions.service.ts) issues tokens only for verified active accounts. The database stores the token digest and session metadata. Signing out revokes only the current session. Disabling an account revokes all its sessions, so reactivation requires a fresh sign-in.

<details>
<summary>Family access rules</summary>

[FamiliesService](../apps/server/src/modules/families/core/families.service.ts) takes a trusted user ID. Disabled accounts retain their profiles and memberships but lose access.

- `createFamily` requires a nonblank family name and owner display name. It checks and locks the active account, creates both records and returns their IDs. Both writes roll back together. Each family can have at most one owner, linked to a user.
- `listMyFamilies` returns the family ID and name alongside the caller’s member ID, display name and role. Results sort by join time, newest first, then by ascending family ID.
- `getFamily` raises the same 404 exception for a missing family and a family outside the caller’s memberships.

[FamilyMembersService.listMembers](../apps/server/src/modules/families/members/family-members.service.ts) lets owners and members with active accounts view their own family’s roster. The owner appears first. Other members follow in ascending order of join time, then member ID.

Each `FamilyMemberSummary` contains only `memberId`, `displayName`, `role` and `hasAccount`. A linked account keeps `hasAccount` set to `true` even when disabled.

Only the family’s owner with an active account can call `FamilyMembersService.addUnlinkedMember`. The request body accepts only `displayName`. Each call creates a separate member with role `member` and `hasAccount: false`, without creating a user account. Duplicate names are allowed.

With `FamilyMembersService.updateDisplayName`, active members can change their own display name in one family. Owners can also rename members without accounts. Nobody can rename another member with a linked account, even if that account is disabled. Only `displayName` can change. The account nickname and names in other families stay the same.

After trimming, family names must contain 1–100 Unicode code points and member display names (including the owner's) must contain 1–50. The [shared validator](../packages/contracts/src/families.ts) rejects NUL characters and unpaired surrogates in both fields.

Only an active owner can use `FamilyMembersService.removeMember` to remove another member, including one with a disabled account or no account. After commit, the member disappears from the roster and loses access to this family. The account and other families are unaffected. A repeat removal returns the same 404 as a missing member.

Regular members with active accounts can leave their own family through the internal `FamilyMembersService.leaveFamily` method. Owners cannot leave directly. Leaving ends access to that family only. Repeat requests, stale membership IDs and IDs belonging to someone else return 404.

Both departure and removal preserve the membership ID, account link, display name and join time for historical references. Rejoining creates a new membership ID.

Only owners with active accounts can use the internal `FamilyInvitationsService` to create, list and revoke active invitations for their family. Invitations expire after 24 hours. Creation returns the token once. Only its SHA-256 digest is stored. Lists contain just the invitation ID and creation and expiry times. Revoking an invitation from another family or one already revoked, used or expired returns 404.

Active accounts can call the internal `FamilyInvitationsService.acceptInvitation` with `token` and `displayName` and receive `familyId` and `memberId`. The issuer must still own the family and have an active account. The same display name rules apply. An unlinked member with a matching name stays separate. Each invitation admits one regular member. Existing members receive 409. Rejoining requires an invitation created after the most recent departure or removal. Unavailable invitations return 404. Failed attempts leave invitations unconsumed.

</details>

### Server configuration

Process variables override values in `apps/server/.env`. See the [example configuration](../apps/server/.env.example). Invalid settings stop startup before the server listens.

| Variable       | Expected value                                                                                                                                           | Default                                                    |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `DATABASE_URL` | `postgres://` or `postgresql://` URL with host and database                                                                                              | Required                                                   |
| `NODE_ENV`     | `development`, `test`, `production`                                                                                                                      | `development`                                              |
| `PORT`         | Decimal integer from 1 to 65535                                                                                                                          | `4000`                                                     |
| `HOST`         | Nonblank host                                                                                                                                            | `0.0.0.0`                                                  |
| `LOG_LEVEL`    | `trace`, `debug`, `info`, `warn`, `error`, `fatal`, `silent`                                                                                             | `info`                                                     |
| `LOCAL_AUTH`   | Enable the local test inbox, email, session and family endpoints on `127.0.0.1` with the matching development or test database. Forbidden in production. | `false`                                                    |
| `CORS_ORIGINS` | Comma-separated exact HTTP(S) origins without paths. An empty value disables CORS.                                                                       | `http://localhost:3000` in development, disabled otherwise |

<details>
<summary>HTTP errors, request tracing and browser access</summary>

Errors follow [RFC 9457 Problem Details](https://www.rfc-editor.org/rfc/rfc9457) with media type `application/problem+json`. An unknown route returns HTTP 404 and `{"type":"about:blank","title":"Not Found","status":404}`. Raw exception messages stay private.

The server generates a UUID for each request. Match the response header `X-Request-ID` to `reqId` in Fastify logs to find the method, route template, status and duration.

Completed requests emit one JSON record at `info` for 2xx/3xx, `warn` for 4xx or `error` for 5xx. `LOG_LEVEL` also controls framework messages and the local inbox path (`info`). Startup failures log a safe category at `fatal`.

Allowed origins can use GET and HEAD with `Content-Type` and read `X-Request-ID`. With local authentication enabled, the two email routes allow POST with `Content-Type` for the same origins. The session route allows GET, HEAD and DELETE with `Authorization`. Family routes allow `Authorization` and `Content-Type` for the methods listed in the [API guide](./product/family-http.zh-CN.md), including HEAD for reads. Browser-managed cross-origin credentials are disabled. Only production sends HSTS, scoped to the current host.

</details>

### Local PostgreSQL

| Instance    | Address           | Database and user |
| ----------- | ----------------- | ----------------- |
| Development | `127.0.0.1:55432` | `dayweave_dev`    |
| Test        | `127.0.0.1:55433` | `dayweave_test`   |

Each instance has its own network and named volume. Run `docker compose -f infra/postgres/compose.yaml stop` to stop both without deleting data.

### Local database migrations

After editing the [schema](../apps/server/src/database/schema), run `bun run --filter @dayweave/server db:generate`. Review the [SQL, snapshots and journal](../apps/server/drizzle) together and version them with the schema. Never rewrite applied migrations.

Apply changes with `bun run --filter @dayweave/server db:migrate`. Use the exact development address, database and user above, with no URL parameters. Leave `NODE_ENV` unset or set it to `development`. Run one migration process at a time. See [migration recovery](../apps/server/README.md#迁移与恢复) for failure handling.

## License

No project-wide license has been selected. The [Expo template notice](../apps/mobile/LICENSE) applies to the template code.

## Shared packages and desktop checks

Run `bun run test:packages` and `bun run lint:boundaries`. After editing color tokens, run `bun run --filter @dayweave/design-tokens generate` and include the generated CSS.

Run `bun run --filter @dayweave/desktop test` in a graphical session. With Chrome and the isolated test database available, run `bun run test:desktop:stack` to verify two-way synchronization. It rebuilds both clients, so run it separately from other builds.
