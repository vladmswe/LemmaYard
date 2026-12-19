# Deploying to Vercel + Supabase

This guide is for the owner, who types every secret himself. Never commit a
connection string, password or `AUTH_SECRET`, and never paste them into an
issue, a chat or a PR. Every value below is an example shape, not a real one.

What runs where:

| Part | Where | Notes |
| --- | --- | --- |
| Web app (Next.js pages + API routes) | Vercel Functions | Reads/writes Postgres through the Supabase transaction pooler. |
| Database | Supabase Postgres | Migrations and the problem import are run from your machine, or pasted into the SQL Editor (section 5). |
| Judge (Run / Submit) | Vercel Sandbox microVMs, started by the API routes | Off until you set `JUDGE_EXECUTOR=vercel-sandbox` (section 7). `pnpm worker` (Docker) is not deployed. |

## 1. Supabase: which connection strings to copy

In the Supabase dashboard open the project, click **Connect** (top bar), and use
the **Connection string** tab, type **URI**. You need two of the strings shown
there:

| Dialog entry | Host / port / user | Use it as | Where |
| --- | --- | --- | --- |
| **Transaction pooler** | `aws-<n>-<region>.pooler.supabase.com`, port **6543**, user `postgres.<project-ref>` | `DATABASE_URL` | Vercel env vars |
| **Session pooler** | same pooler host, port **5432**, user `postgres.<project-ref>` | `DATABASE_URL_DIRECT` | Only in your local shell, for migrations and the import |

Do **not** use the **Direct connection** (`db.<project-ref>.supabase.co:5432`):
that host is IPv6-only unless the IPv4 add-on is enabled, and neither Vercel
Functions nor most home networks can reach it over IPv6. The session pooler
is IPv4-compatible and behaves like a direct connection (session features,
long transactions), which is what migrations need.

**Copy the host exactly as the dialog shows it.** The pooler host carries a
cluster number (`aws-0-…`, `aws-1-…`, …) that differs between projects in the
same region; a host typed from memory or from an example with the wrong
cluster fails with `tenant/user postgres.<ref> not found` (or `Tenant or user
not found`), as if the project did not exist.

Example shapes (fake values; your cluster number and region may differ):

```
DATABASE_URL=postgresql://postgres.abcdefghijklmnopqrst:<url-encoded-password>@aws-1-eu-central-1.pooler.supabase.com:6543/postgres
DATABASE_URL_DIRECT=postgresql://postgres.abcdefghijklmnopqrst:<url-encoded-password>@aws-1-eu-central-1.pooler.supabase.com:5432/postgres
```

The dialog shows `[YOUR-PASSWORD]` in place of the password: replace the whole
placeholder, brackets included. The password is the database password you set
when creating the project (reset it under Project Settings → Database if
needed).

**URL-encode special characters in the password.** An unencoded `#`, `/` or
`?` makes the URL invalid (the app then fails with `Invalid environment
variables: DATABASE_URL`), and an unencoded `@`, `:` or `%` can silently change
what is parsed as the password. Encode with:

```bash
node -e 'console.log(encodeURIComponent(process.argv[1]))' 'the-password'
```

(or choose a password of letters and digits only). You do not need to append
`?sslmode=...`: TLS is configured by the app (section 4). If the string has
`sslmode` anyway, it is removed from the URL and only used as a hint.

## 2. Generate the auth secret

```bash
openssl rand -base64 32
```

Use a new value for production; never reuse the one from your local `.env`.

## 3. Vercel environment variables

Vercel → Project → Settings → Environment Variables. Add them for the
**Production** environment (and Preview, if you use preview deployments; see
the `AUTH_URL` note):

| Name | Required | Example shape | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes | `postgresql://postgres.<ref>:<pw>@aws-<n>-<region>.pooler.supabase.com:6543/postgres` | Transaction pooler, port 6543. Copy the host exactly from **Connect** (the cluster number `<n>` differs per project). |
| `AUTH_SECRET` | yes | 44 random base64 characters | At least 32 characters, or every request that reads the session fails. The `.env.example` placeholder, values containing "change-me" and values with fewer than 12 distinct characters are rejected in production. |
| `AUTH_URL` | yes | `https://lemma-yard.vercel.app` | Must equal the origin the browser shows (scheme + host, no path). A trailing slash is fine. If unset on Vercel, the app uses `https://<VERCEL_PROJECT_PRODUCTION_URL>` (the production domain Vercel exposes), but set it explicitly. Values are trimmed, so a pasted trailing space or newline is harmless. If it differs (e.g. you open the site on a custom domain or a preview URL), every POST (register, login, logout) answers **403**. |
| `DATABASE_SSL` | no | `no-verify` | `disable`, `require` or `no-verify`; see section 4. |
| `DATABASE_SSL_CA` | no | `-----BEGIN CERTIFICATE-----\n...` | PEM CA for verified TLS; see section 4. |
| `DATABASE_POOL_MAX` | no | `1` | Connections per function instance. Default 1 on Vercel (detected from Vercel's `VERCEL` system variable), 10 elsewhere. |
| `JUDGE_EXECUTOR` | no | `vercel-sandbox` | Who runs user code. `docker` (default) = a `pnpm worker` process with Docker; `vercel-sandbox` = the app judges in Vercel Sandbox microVMs (section 7). |
| `JUDGE_ENABLED` | no | `0` | Code execution (Run, Submit, room session start). Unset: on, **except on Vercel with `JUDGE_EXECUTOR` unset/`docker`** (no worker there). `0` switches it off anywhere, `1` forces it on (only with a judge that serves this database). Only `0` and `1` are accepted. |
| `PLANS_ENABLED` | no | `1` | Study plans: `/plans`, the "Plans" nav item, "Add to plan" on problems and in the problem list, "Save as study plan" on room results. `0` or unset (default): all of it is hidden and every `/api/plans` route answers 404. Independent of the other community features. Turning it off hides plans without deleting them. |
| `VERCEL_SANDBOX_IMAGE_PYTHON`, `VERCEL_SANDBOX_IMAGE_NODE` | no | `vercel/sandbox/python:3.14`, `vercel/sandbox/node:22` | Sandbox images for `JUDGE_EXECUTOR=vercel-sandbox`. Leave unset (the defaults). |
| `VERCEL_SANDBOX_IMAGE_JAVA` | no | `lemmayard-java:1` | Java image for `JUDGE_EXECUTOR=vercel-sandbox`: there is no managed one, so it is `sandbox/Dockerfile.java` pushed to the team's registry once (section 7, step 6). Until it is pushed, Java submissions end as Internal Error; Python and JavaScript are unaffected. |
| `COMMUNITY_ENABLED` | no | `1` | Community features (problem discussions, votes, reports, `/mod`, legal pages). Default `0`: all hidden, routes answer 404. See "Turning on the community" below. |
| `COMMUNITY_READ_ONLY` | no | `1` | Incident switch: community pages stay readable, every community write answers 503. Default `0`. |
| `CONTACT_EMAIL` | with `COMMUNITY_ENABLED=1` | `hello@example.com` | Shown on the legal and report pages. **Required in production when `COMMUNITY_ENABLED=1`**: env validation fails without it. |

| `GOOGLE_CLIENT_ID` | no (with `GOOGLE_CLIENT_SECRET`) | `123456789012-abc….apps.googleusercontent.com` | Sign in with Google (section 3a). Set both Google variables or neither; with both set, `/login` and `/register` show "Continue with Google". |
| `GOOGLE_CLIENT_SECRET` | no (with `GOOGLE_CLIENT_ID`) | `GOCSPX-…` | The OAuth client's secret. Server-only; never logged. Only one of the two set: env validation fails. |
| `LEETCODE_CATALOG_ENABLED` | no | `0` | Rooms: automatic LeetCode problems from the committed catalog. Unset or `1`: on. `0` turns the feature off without a code change (takes effect after a redeploy, below); hand-picked LeetCode links keep working. |

Do **not** set `DATABASE_URL_DIRECT` on Vercel; the web app never uses it.
Never set `GOOGLE_OIDC_BASE_URL` there either: it points Google sign-in at a
fake test issuer and is rejected in production.
Do not set `NODE_ENV` or `PORT` either; Vercel manages them. Do not set
`AUTH_RATE_LIMITS` (login/register limits; `0` is rejected on Vercel).

Study plans have no reporting flow yet (that comes with the community
moderation phases). To take down a public or link-shared plan, run
`DATABASE_URL_DIRECT='<session pooler>' pnpm plans:unpublish <plan id>` from
your machine (the id is the last part of `/plans/<id>`): the plan becomes
private and its share link stops working. The owner can also make it private
on the plan page.

Changing an environment variable does not affect running deployments:
**redeploy** afterwards (Deployments → ⋯ on the latest → Redeploy). The build
itself does not need the database or any of these variables (all pages render
on demand), so a missing variable shows up only at run time.

### Turning on the community

The community layer (phase C1, docs/specs/community.md) ships off. To turn it
on, after the owner's go-ahead:

1. Apply the migration: `DATABASE_URL_DIRECT='<session pooler>' pnpm db:migrate`
   from your machine (or, for a fresh project, the regenerated
   `docs/supabase/schema.sql` already contains it).
2. Make yourself admin: `DATABASE_URL_DIRECT='<session pooler>' pnpm user:role you@example.com admin`.
   Roles change only this way; there is no UI.
3. Set `CONTACT_EMAIL` in Vercel, read the legal page drafts (`/legal/*`)
   and adjust them if needed.
4. Set `COMMUNITY_ENABLED=1` and redeploy.

During an incident (spam wave, abuse) set `COMMUNITY_READ_ONLY=1` and
redeploy: reading still works, writing does not. The moderation queue is at
`/mod` (account menu → Moderation).

**Region.** Put the Vercel Functions in the same region as the Supabase
project (Settings → Functions → Function Region; e.g. Frankfurt `fra1` for
Supabase `eu-central-1`). Every page makes several queries; a cross-Atlantic
round trip on each one makes pages slow and connection timeouts more likely.

## 3a. Sign in with Google (optional)

"Continue with Google" on `/login` and `/register`, and "Link Google account"
on your own profile (docs/specs/google-sign-in.md). LemmaYard talks to Google
directly (OpenID Connect, PKCE); Supabase Auth is not involved. Without the two
variables the button is hidden and `/api/auth/google/*` answers 404.

1. **Apply the migration first.** Google sign-in needs migration
   `0009_google_sign_in` (table `user_identities`, nullable
   `users.password_hash`). Supabase → SQL Editor → paste
   `docs/supabase/upgrade.sql` → Run (safe to re-run; it applies only what is
   missing), or `DATABASE_URL_DIRECT='<session pooler>' pnpm db:migrate`.
   Deploying the code before the migration breaks nothing as long as the two
   Google variables are unset.
2. Open <https://console.cloud.google.com/> and create a project (top bar →
   project picker → **New project**, name e.g. "LemmaYard") or select an
   existing one.
3. **OAuth consent screen** (APIs & Services → OAuth consent screen, called
   "Google Auth Platform → Branding / Audience" in the newer console):
   - User type / Audience: **External**.
   - App name **LemmaYard**, user support email: your address, developer
     contact email: your address. Optionally the app home page
     `https://lemma-yard.vercel.app`.
   - Scopes (Data access): add `openid`, `.../auth/userinfo.email` and
     `.../auth/userinfo.profile` (shown as "openid", "email", "profile").
     These are non-sensitive scopes, so no Google verification is needed.
   - Publishing status: while it is **Testing**, only the test users you add
     (Audience → Test users) can sign in. Click **Publish app** (→ "In
     production") to let everyone sign in.
4. **Credentials** (APIs & Services → Credentials, or "Clients") → **Create
   credentials → OAuth client ID**:
   - Application type: **Web application**, name e.g. "LemmaYard web".
   - Authorised JavaScript origins: `https://lemma-yard.vercel.app`
     (and `http://localhost:3000` for local development).
   - Authorised redirect URIs, exactly (no trailing slash):
     `https://lemma-yard.vercel.app/api/auth/google/callback`
     and, for local development, `http://localhost:3000/api/auth/google/callback`
     (use your `PORT`). If you use a custom domain, add its callback too and
     set `AUTH_URL` to that domain: the app sends
     `<AUTH_URL origin>/api/auth/google/callback`, and Google refuses any URI
     not on this list (`redirect_uri_mismatch`).
   - **Create**, then copy the **Client ID** and the **Client secret** (the
     secret is shown in full only now; download the JSON if you like, never
     commit it).
5. Vercel → Project → Settings → Environment Variables → add
   `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` for **Production** (mark the
   secret as Sensitive). Preview deployments have other URLs, which are not
   registered redirect URIs, so leave the variables out of Preview.
6. **Redeploy** (Deployments → ⋯ on the latest → Redeploy).
7. Test: open `/login` in a private window → **Continue with Google** → pick
   an account → you land on `/problems` signed in, with a username made from
   the email's local part. Your existing password account: log in with the
   password, open your profile (account menu → Profile) → **Link Google
   account**. Signing in with Google for an email that already has a password
   account (without linking) is refused on purpose: LemmaYard never verified
   that email, so the message asks to log in with the password and link
   instead.

To turn it off, delete both variables and redeploy; Google-only accounts then
cannot log in until it is on again (they have no password).

## 4. TLS (`DATABASE_SSL`)

| Value | Meaning |
| --- | --- |
| `disable` | No TLS. Default for `localhost`, `127.0.0.1`, `::1` and the compose host `postgres`. |
| `no-verify` | TLS on, server certificate **not verified**. Default for every other host, so Supabase works out of the box. |
| `require` | TLS on, certificate verified against Node's CA store, or against `DATABASE_SSL_CA` when it is set. Default when `DATABASE_SSL_CA` is set. |

Why the default is `no-verify`: Supabase signs its database and pooler
certificates with its own root CA, which is not in Node's trusted store, so
full verification without that CA fails with `self-signed certificate in
certificate chain`. The trade-off: traffic is encrypted, but an attacker who
can intercept the network path between Vercel and Supabase could impersonate
the database. For a hobby project this is the common setting; to remove the
risk, supply the CA:

1. Supabase → Project Settings → Database → **SSL Configuration** → Download
   certificate (a `.crt` PEM file).
2. Put its content into `DATABASE_SSL_CA` on Vercel (multi-line value, or one
   line with `\n` between the lines). `DATABASE_SSL` then defaults to `require`.
3. Redeploy and check `/api/health`. If it reports `down` and the logs show a
   certificate error, remove `DATABASE_SSL_CA` (or set `DATABASE_SSL=no-verify`)
   and redeploy.

An explicit `DATABASE_SSL` always wins over `DATABASE_SSL_CA` and over any
`sslmode` in the URL. Without `DATABASE_SSL`, an `sslmode` in the URL is mapped
as `disable` → `disable`, `verify-ca`/`verify-full` → `require`, anything else
(`require`, `prefer`, ...) → `no-verify` (libpq semantics).

## 5. Migrate and seed Supabase from your machine

Run from the repository root with dependencies installed (`pnpm install`).
Type the session-pooler string in the shell; do not put it into `.env` or any
committed file. A leading space keeps the command out of zsh/bash history when
`HIST_IGNORE_SPACE` / `HISTCONTROL=ignorespace` is on.

```bash
 export DATABASE_URL_DIRECT='postgresql://postgres.<ref>:<url-encoded-password>@aws-<n>-<region>.pooler.supabase.com:5432/postgres'
pnpm db:migrate     # prints "Applying migrations to aws-<n>-<region>.pooler.supabase.com:5432/postgres"
pnpm problems:import
unset DATABASE_URL_DIRECT
```

(`pnpm db:seed` runs both steps.) Check the printed host before anything is
written: it must be the Supabase pooler, not `localhost`. The scripts also
read your local `.env` for the other required variables (`AUTH_SECRET`), so
keep a local `.env` (copied from `.env.example`). Variables typed in the shell
take precedence over `.env`.

Re-run both commands after pulling new migrations in `drizzle/` or changing
`problems/`. Do not run `problems:import --prune` against production unless
you mean to unpublish problems.

### Alternative: no credentials, only the Supabase SQL Editor

If you do not want to type the database password into a shell, set up the
database with two generated SQL files instead of section 5. In Supabase open
**SQL Editor → New query**, then:

1. Paste the whole of [`docs/supabase/schema.sql`](supabase/schema.sql) and
   press **Run**. The result lists every table with `rls = true`.
2. Seed the problems. The catalog is about 5.5 MB, which may be more than the
   browser SQL Editor accepts in one paste, so it is also split into parts
   `docs/supabase/problems-1.sql`, `problems-2.sql`, ... (currently 8, each
   under 800 KB). Open a new query for each part, paste the whole file and
   press **Run**; run every part once, in any order (each part is its own
   transaction, and running one again is harmless). After the last part the
   result shows `published_problems` and `test_cases` with the counts named in
   the parts' header comment (currently 50 and 6633). If your editor accepts
   it, the single file [`docs/supabase/problems.sql`](supabase/problems.sql)
   does the same in one run.

Then open `https://<production domain>/api/health` (section 6): it must answer
`200 {"ok":true,"db":"up",...}`, and `/` shows the problem count.

`schema.sql` (generated from `drizzle/*.sql` by `pnpm db:export-sql`) is for an
EMPTY project only: it refuses to run if the tables already exist. It creates
all 27 tables, indexes and CHECKs, enables RLS on each table (no policies) and
records the 9 migrations in `drizzle.__drizzle_migrations`, so a later
`pnpm db:migrate` applies only migrations added after the file was generated.

`upgrade.sql` (same generator) is for a database that ALREADY has tables from
an older `schema.sql` or from `pnpm db:migrate`: paste it into the SQL Editor
and run it. It applies only the migrations whose hash is not yet in
`drizzle.__drizzle_migrations`, records them, and is safe to run again (it also
works on an empty database). After a release that adds a migration, run
`upgrade.sql` once, then redeploy. The last query shows 9 recorded migrations.

`problems.sql` (generated from `problems/` by `pnpm problems:export-sql`, with
the same validation and the same rows as `pnpm problems:import`) is idempotent:
it upserts every problem by slug (published, with its author rating), its tags
and its test cases in one transaction, so it is safe to run again after the
problems change; it never unpublishes problems. It contains the hidden test
cases too, which are already public in `problems/*/tests.json`. The parts
`problems-<n>.sql` contain exactly the same statements, grouped by problem:
each part checks, parks and upserts only its own problems and inserts the tags
they use. One limitation: renumbering a problem to a number that a problem in
another part still holds fails in that part; run the single file or
`pnpm problems:import` in that case. `pnpm problems:import` (section 5) stays
the primary way to seed. Unit tests (`tests/unit/supabase-sql.test.ts`,
`tests/unit/problems-sql.test.ts`) fail when any of these files is stale; regenerate
with `pnpm db:export-sql` after adding a migration and with
`pnpm problems:export-sql` after changing `problems/`.

### Row level security

Row level security is on for all 27 application tables, **without any
policies**: migration `0002_enable_rls` covers `users`, `problems`, `tags`,
`problem_tags`, `test_cases` and `submissions`; migration `0003_rooms` creates
`rooms`, `room_members`, `room_sessions`, `room_session_problems`,
`room_session_participants`, `room_session_results` and `room_events` with RLS
enabled. Migration `0004_rooms_v2` (per-room ratings, problem ratings, room
presets and schedule) only adds columns to existing tables. Migration `0007_study_plans` creates
`study_plans`, `study_plan_sections`, `study_plan_items`, `study_plan_ticks` and
`study_plan_saves`, and migration `0008_community_c1` creates the community tables
(`discussion_threads`, `comments`, `comment_votes`, `problem_votes`,
`problem_difficulty_feedback`, `reports`, `moderation_actions`, `content_revisions`),
both with RLS enabled. Every table added later must enable it too
(`tests/integration/rls.test.ts` fails otherwise). Supabase exposes the `public` schema through its
REST API (with the public `anon` key); without RLS, anyone with that key could
read `users`, including password hashes. With RLS on and no policies, the
REST roles (`anon`, `authenticated`) see nothing. The app connects as
`postgres`, the owner of the tables, and owners bypass RLS, so the app is
unaffected.

After migrating, open Supabase → **Advisors → Security Advisor**: the
"RLS disabled in public" errors should be gone. "RLS enabled, no policy"
notices for these tables are expected and intended (deny by default). The
`drizzle` schema (migration bookkeeping) is not exposed through the API.

## 6. Check the deployment

1. `https://<production domain>/api/health` must answer
   `200 {"ok":true,"db":"up","judge":"disabled"}` (`"enabled"` once section 7
   is done; `judge` is the configured mode, not a probe of the judge; it never
   changes the status).
   `503 {"ok":false,"db":"down",...}` means the app cannot reach or query the
   database; the reason is only in the logs (step 3), never in the response.
2. Open `/`: it shows the problem count and the "Start with these" table. If
   the database is down, the home page still renders, but without numbers,
   featured problems and the progress card.
3. Logs: Vercel → Project → **Logs** (runtime logs), filter by the time of the
   request or by the path. Database failures are logged as one JSON line, e.g.
   `{"level":"error","event":"landing.db_unavailable","error":{"code":"ECONNREFUSED","message":"..."}}`
   or `"event":"health.db_down"`. Connection strings and passwords are
   removed from these lines. Other pages that fail show "Something went wrong"
   with an **Error ID**; search the logs for that ID to find the stack trace.
4. Register an account and log in to check `AUTH_URL` and `AUTH_SECRET`.
5. Security headers: `curl -sI https://<production domain>/ | grep -iE
   'content-security|x-frame|x-content-type|referrer|permissions|cross-origin'`
   shows the CSP and the other headers of README "Security". The CSP allows
   only same-origin scripts, styles, fonts, images, connections and workers,
   and `frame-ancestors 'none'` forbids embedding the site in an iframe. Adding
   an external service (analytics, error tracking, a CDN for images) needs its
   origin in `src/server/http/security-headers.ts`, or the browser blocks it.
   Login/register limits are counted per function instance (README
   "Security"); for stronger protection, add a Vercel Firewall rate-limit rule
   for `/api/auth/*`.

## 7. The judge in production (Vercel Sandbox)

Until you turn it on, the app runs in "judge disabled" mode on Vercel
(`JUDGE_EXECUTOR` unset + Vercel's `VERCEL` variable): Run and Submit are
disabled on the problem page with a note, the API answers
`503 {"code":"judge_disabled"}` without queuing anything, and room sessions
can be set up but not started. Everything else works.

With `JUDGE_EXECUTOR=vercel-sandbox` the web app judges by itself: after a Run
or Submit is queued, the same function starts a fresh **Vercel Sandbox**
microVM (no network, discarded after the job), runs the code there and writes
the verdict. No server, Docker or worker to run. Why this and not a VPS:
[`docs/specs/judge-prod.md`](specs/judge-prod.md).

### Turn it on (about 5 minutes)

1. Vercel → your project → **Settings → Security → Secure backend access with
   OIDC Federation**: it must be **enabled** (it is by default for new
   projects; keep issuer mode **Team**). This is how the app authenticates to
   Vercel Sandbox: no token or API key to create or paste.
   Also keep **Settings → Functions → Fluid Compute** on (the default for new
   projects): the judging routes declare `maxDuration` 300 s, and without
   Fluid compute Hobby caps functions at 60 s.
2. Vercel → project → **Settings → Environment Variables** → Add, environment
   **Production** (and Preview if you test there):
   - `JUDGE_EXECUTOR` = `vercel-sandbox`
   - Leave `JUDGE_ENABLED`, `VERCEL_SANDBOX_IMAGE_PYTHON` and
     `VERCEL_SANDBOX_IMAGE_NODE` **unset** (if you set `JUDGE_ENABLED=0`
     earlier, delete it).
3. **Redeploy** (Deployments → ⋯ on the latest → Redeploy).
4. Check: `https://<production domain>/api/health` reports `"judge":"enabled"`.
   Log in, open Two Sum, click **Run**, then **Submit** a correct solution in
   Python and in JavaScript: both must end as Accepted within a few seconds
   (the first run after a deploy can take a little longer).
5. Optional: Vercel → team **Settings → Billing / Usage → Sandbox** shows the
   sandbox creations; each Run or Submit is one.
6. Java (once): build and push the Java image from your machine,
   `vercel vcr build docker sandbox lemmayard-java:1 --push -- -f sandbox/Dockerfile.java --platform linux/amd64 sandbox`
   (the tag must equal `VERCEL_SANDBOX_IMAGE_JAVA`, default `lemmayard-java:1`;
   bump the tag after any change in `sandbox/Harness.java`). Then Submit Two
   Sum in Java: Accepted within about 10 s (the JVM compiles the runner and
   the solution on every job).

To switch the judge off again: set `JUDGE_ENABLED=0` (or remove
`JUDGE_EXECUTOR`) and redeploy.

### Limits and costs

- **Hobby** includes 5,000 sandbox creations, 5 h of active CPU and 420 GB-h
  of memory per month, at most 10 sandboxes at once. One Run or Submit = one
  creation (1 vCPU / 2 GB for a few seconds, billed per started minute), so
  about 5,000 judgements a month are free. When the allowance is used up,
  Vercel pauses sandbox creation until the next cycle (no charge): Runs and
  Submits then end as **Internal error** ("the judge is temporarily
  unavailable"); the logs show the reason.
- **Pro**: about $0.0008 per judgement, inside the $20 monthly credit for this
  project's size. Set a Spend Management limit if you want a hard cap.
- Per-user limits (`MAX_ACTIVE_PER_USER`, `RUN_RATE_PER_MIN`,
  `SUBMIT_RATE_PER_MIN`) apply as before.
- `DATABASE_POOL_MAX` (default 1 on Vercel) also serves the judging that runs
  after a response; if pages feel slow while many people submit, set it to `2`
  or `3`.

### If something goes wrong

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Every Run/Submit ends as Internal error ("the judge is temporarily unavailable"), logs show `"msg":"sandbox failed"` with a `"reason"` mentioning authentication / OIDC / 401 / 403 | OIDC federation disabled for the project | Step 1, then redeploy. |
| Same, reason mentions quota, limit or 429 | Hobby allowance used up or more than 10 sandboxes at once | Wait for the next cycle, or upgrade to Pro. |
| Submissions stay "queued" and the UI says "Judge is unavailable" | `JUDGE_EXECUTOR` not set for this environment, or not redeployed | Step 2–3; `/api/health` must say `"judge":"enabled"`. |
| Internal error "worker crashed or timed out" | The function was stopped mid-run (deploy, platform restart); the row is closed after `STALE_RUNNING_MIN` minutes | Submit again. |

Logs (Vercel → Logs) contain one JSON line per judgement (`"msg":"judged"`,
submission id, verdict, counts, duration); never code or program output.

### Alternative: a worker host with Docker (not tried in production)

The worker is the same process as locally; it only needs Docker and the
database:

1. On a Linux host with Docker, Node 22 and pnpm: clone the repository,
   `pnpm install`, `cp .env.example .env`, then `pnpm sandbox:build`.
2. In that `.env` set `DATABASE_URL` to the Supabase **session pooler** string
   (port 5432; the worker is a long-lived process with its own pool) and
   `DATABASE_POOL_MAX` to a small value (e.g. `3`; it needs about
   `WORKER_CONCURRENCY` + 1 connections). `AUTH_SECRET` must be any value of at
   least 32 characters (the worker does not use it, but the env schema
   requires it).
3. Run `pnpm worker` under a process manager (systemd, pm2, ...). At start it
   checks Docker and the three sandbox images (Python, Node, Java) and logs
   `worker started`.
4. On Vercel leave `JUDGE_EXECUTOR` unset (`docker`), set `JUDGE_ENABLED=1`
   and redeploy; `/api/health` then reports `"judge":"enabled"`.

Every Run and Submit then waits in `submissions` until the worker claims it.
If the worker stops, the UI reports "Judge is unavailable, try again later"
after `QUEUED_TIMEOUT_MS`, but the rows stay `queued` and count against each
user's active-submission cap (`MAX_ACTIVE_PER_USER`) until a worker claims
them. When it comes back it judges them and its sweep marks rows left
`running` by a crash as `internal_error`. Set `JUDGE_ENABLED` back to unset or
`0` if the host goes away for good.

## 8. Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| 500 on `/` (before this release) or `/api/health` = `down` | `DATABASE_URL` missing (not set for Production, or added without a redeploy), invalid (unencoded password characters), wrong host (direct `db.<ref>.supabase.co` is IPv6-only: `ENOTFOUND`/`ENETUNREACH`), wrong password, or TLS (below) | Read the `landing.db_unavailable` / `health.db_down` log line; fix the variable; redeploy. |
| Logs: `Invalid environment variables: ...` | A required variable is missing or malformed (`DATABASE_URL`, `AUTH_SECRET` < 32 chars, `DATABASE_SSL` not one of the three values) | Fix it in Vercel; redeploy. |
| Logs: `AUTH_SECRET: is the .env.example placeholder` (or `contains "change-me"`, `has fewer than 12 distinct characters`) | The production `AUTH_SECRET` is a placeholder or too weak | Generate one with `openssl rand -base64 32`; set it in Vercel; redeploy. |
| 429 "Too many sign-in attempts" | 10 failed logins per address + email (or 30 per address) in 15 min | Wait for the time in the message (`Retry-After`). |
| 403 on register / login / logout | `AUTH_URL` is not the origin the browser uses (http vs https, `www`, custom domain, preview URL) | Set `AUTH_URL=https://<exact domain>`; redeploy. |
| `self-signed certificate in certificate chain` | Certificate verification on (`DATABASE_SSL=require` or `sslmode=verify-full`) without Supabase's CA | Add `DATABASE_SSL_CA`, or use `DATABASE_SSL=no-verify` / leave it unset. |
| `The server does not support SSL connections` | TLS on against a server without TLS (local Postgres with `sslmode=require` in the URL) | `DATABASE_SSL=disable` or remove `sslmode` from the URL. |
| `too many connections` / `Max client connections reached` / `MaxClientsInSessionMode` | Vercel is using the session pooler (5432) or the direct host, or `DATABASE_POOL_MAX` is large | Use the **transaction** pooler (6543) for `DATABASE_URL`; keep `DATABASE_POOL_MAX` small (1–3). |
| `prepared statement "..." already exists` / `does not exist` | Named prepared statements through a transaction pooler (the app does not use them), or a pooler URL used with a client that does | Use the transaction-pooler URL exactly as copied (port 6543); do not add `?pgbouncer=...` or other client options; report it if it persists. |
| `ENOTFOUND db.<ref>.supabase.co` or `ENETUNREACH` on migrate | Direct host is IPv6-only | Use the session pooler string for `DATABASE_URL_DIRECT`. |
| `tenant/user postgres.<ref> not found` / `Tenant or user not found` (`XX000`), e.g. in the `health.db_down` log line | Wrong pooler host: the cluster number in `aws-<n>-<region>.pooler.supabase.com` (or the region) does not match the project, or the project is paused | Copy the **Transaction pooler** string again from **Connect** (host exactly as shown); set it as `DATABASE_URL`; redeploy. Restore the project if it is paused. |
| `password authentication failed for user "postgres"` | User must be `postgres.<project-ref>` on the pooler, or the password is wrong / not encoded | Copy the string from the Connect dialog again. |
| Pages slow, `timeout exceeded when trying to connect` | Functions and database in different regions, or the Supabase project is paused (free tier pauses after inactivity) | Same region (section 3); restore the project in Supabase. |
