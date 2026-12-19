# LemmaYard

LemmaYard is a coding-practice platform for algorithms and data structures.
You read an original problem, write Python, JavaScript or Java in an
in-browser editor and a sandboxed judge checks it test by test. Friends can solve timed
sets of problems together in private rooms, and a data-structures guide
explains each structure with step-by-step interactive visualizations. It is a
Next.js app with Postgres and a small judge worker that runs every submission
in a locked-down Docker container.

![Landing page](docs/img/landing.png)

## What you can do

- **Solve problems.** 50 original problems (22 easy, 17 medium, 11 hard) with
  search, difficulty/tag/status filters and acceptance rates.
- **Write and run code** in Monaco (bundled locally, no CDN) in Python 3,
  JavaScript (Node 22) or Java 25. Java is offered on every problem that has a
  verified Java reference solution. Run checks the sample tests or your own
  input; Submit runs every test and stops at the first failure.
- **Get exact verdicts:** Accepted, Wrong Answer (with input, expected and
  your output), Time Limit, Memory Limit, Runtime Error, Compile Error.
- **Track progress:** submission history with the code of every submit, and a
  public profile (`/u/<username>`) with solved problems by difficulty.
- **Practise with friends** in private rooms: invite links, timed sessions with
  a drawn set of problems, a live person × problem scoreboard (solve times,
  splits, "Judging…" while a submit runs), an activity feed, results with a
  timeline, shared solutions and per-member stats. **Quick session** on the
  room page: pick 1 h, 1 h 30 min or 2 h and a difficulty, get 4 random
  problems; a friend's solve shows up for everyone within seconds (toast,
  screen-reader status, highlighted cell).
- **Follow study plans** (`/plans`, behind `PLANS_ENABLED`): ordered problem
  lists with sections, mixing our problems and LeetCode links (only the link
  is kept, nothing is fetched). Private, shared by link or public, with your
  own progress on anyone's plan; duplicate or save other people's plans, add
  a problem from its page or the problem list, and save a finished room
  session as a plan.
- **Learn data structures** in the guide (`/learn`): 7 published lessons
  (complexity basics, arrays, dynamic arrays, linked lists, stacks, queues and
  deques, hash tables) with
  a trace player that steps through each operation next to the Python and
  JavaScript code, prediction questions, quizzes and a glossary.
- **Security basics:** argon2id passwords, same-origin checks, login and
  register rate limits, a strict CSP and other security headers, row level
  security on every table. See [Security](#security).

| Problem workspace | Guide lesson with the trace player |
| --- | --- |
| ![Problem workspace with a Wrong Answer result](docs/img/problem-workspace.png) | ![Stacks lesson with the trace player](docs/img/guide-lesson.png) |

![Live room session with scoreboard and activity feed](docs/img/room-live-session.png)

## Contents

- [Quick start](#quick-start)
- [Architecture](#architecture)
- [Scripts](#scripts)
- [Configuration](#configuration)
- [How to add a problem](#how-to-add-a-problem)
- [How to add a language](#how-to-add-a-language)
- [Testing](#testing)
- [Security](#security)
- [Community (C1)](#community-c1)
- [Deployment](#deployment)
- [Accepted MVP properties and known limitations](#accepted-mvp-properties-and-known-limitations)
- [Naming, status and license](#naming-status-and-license)

## Quick start

Prerequisites:

- Node.js 22 or newer
- pnpm, the version pinned in `package.json` (`packageManager`); `corepack enable` picks it up
- Docker (Docker Desktop or compatible), for Postgres and the judge sandbox
- `python3` 3.10 or newer on the host, only for `pnpm test` (the guide's code samples are checked on the host)

From a clean clone:

```bash
cp .env.example .env          # works as is locally; for a real secret: openssl rand -base64 32
pnpm install
docker compose up -d --wait   # Postgres 16 on localhost:5433
pnpm sandbox:build            # builds the Python, Node and Java sandbox images
pnpm db:seed                  # applies migrations and imports problems/
pnpm dev:all                  # web on http://localhost:3000 + the judge worker
```

Open http://localhost:3000, sign up and solve a problem.

- `pnpm run setup` runs the four middle steps in one go (`pnpm install && docker
  compose up -d --wait && pnpm sandbox:build && pnpm db:seed`). Type `run`: a
  bare `pnpm setup` is pnpm's own built-in command (it sets up pnpm's home
  directory), not this script.
- Ports: the web app uses `PORT` from `.env` (default 3000); Postgres listens
  on host port **5433** (not 5432, to avoid clashing with a local Postgres).
- `pnpm dev:all` = `pnpm dev` + `pnpm worker`. Run them in two terminals if you
  prefer. Without the worker, Run and Submit stay queued and then report that
  the judge is unavailable.
- `pnpm dev`, `pnpm build` and `pnpm start` go through `scripts/next.mjs`,
  which loads `.env` first; variables set in the shell win over `.env`.
- Stop the database with `docker compose down` (add `-v` to delete its data).

## Architecture

```mermaid
flowchart LR
  B["Browser"] -- "pages, JSON API" --> W["Next.js web app<br/>pages + route handlers"]
  W -- "Drizzle / pg" --> DB[("Postgres<br/>submissions = queue")]
  K["Judge worker<br/>pnpm worker, on the host"] -- "claim queued,<br/>write verdict" --> DB
  K -- "docker create, start -a -i<br/>stdin: inputs only" --> S["Sandbox container<br/>harness.py / harness.js / Harness.java"]
  S -- "stdout frames<br/>@@nonce@@json" --> K
  B -. "polls GET /api/submissions/:id<br/>and room state" .-> W
```

**Web app** (`src/app`, `src/server`). Next.js App Router on the Node runtime.
Server components read the database directly; mutating route handlers check
the `Origin` and the JSON body (Zod) first. Auth is a small custom layer:
argon2id hashes, an HS256 JWT in an httpOnly cookie, user re-read on every
request (`src/server/auth/`). Optional "Continue with Google" (OpenID Connect
with PKCE, verified with `jose`; `src/server/auth/google/`,
[spec](docs/specs/google-sign-in.md)) signs into the same session.

**Queue.** There is no Redis: a Run or Submit inserts a `submissions` row with
`status=queued` and answers `202 {id}`; the browser polls
`GET /api/submissions/:id` once a second. Rate limits and the
active-submission cap are counted in the same transaction as the insert.

**Worker** (`worker/`). A Node process on the host (it needs the Docker CLI,
so it is not part of `docker compose`). `WORKER_CONCURRENCY` slots claim the
oldest queued row with `FOR UPDATE SKIP LOCKED`, run it, and write the result
only while the row is still `running`. A sweep marks stale `running` rows as
`internal_error` (never requeued) and deletes Run rows older than 24 h.

**Sandbox protocol** (`worker/docker-executor.ts`, `worker/protocol.ts`,
`sandbox/harness.{py,js}`, `sandbox/Harness.java`):

1. One fresh container per job: `--network none --read-only --cap-drop ALL
   --security-opt no-new-privileges --pids-limit 64 --cpus 1`, memory and swap
   at the problem's limit, user 65534, a 16 MB `noexec` tmpfs at `/tmp`, no
   bind mounts and no environment variables. Docker is driven only through
   `execFile` with argument arrays.
2. The worker writes **one JSON line** to stdin: `{language, code, signature,
   tests: [{input}], timeLimitMs, stopOnError, nonce}`. Expected outputs never
   enter the container.
3. The harness compiles the code in memory (Java: `javax.tools` inside the
   JVM, no files written), runs each test with a per-test timeout and writes
   frames `@@<nonce>@@<json>` to the real stdout: `test`
   (`index`, `status: ok|error|timeout`, `actual`, `timeMs`, captured
   `stdout`, `memoryKb`), `compile_error`, `fatal` and `done`. User prints are
   captured (64 KB cap); lines without the nonce prefix are ignored.
4. The worker enforces a wall clock (`3 s + min(tests × limit, WALL_CAP_MS)`,
   plus 5 s for Java's JVM start-up and compile) and a 1 MB output cap, then
   reads `ExitCode`/`OOMKilled` and removes the container.
5. **The verdict is decided on the host** (`worker/judge.ts`): wall clock or
   timeout frame → Time Limit; OOM or Node heap abort → Memory Limit; else the
   frames are compared with the expected values by one TypeScript comparator
   (`exact`, `unordered`, `float` with epsilon). On Submit the worker kills the
   container at the first wrong answer.

Containers carry the labels `lemmayard.sandbox=1` and
`lemmayard.ns=<SANDBOX_NAMESPACE>`; a worker only cleans up leftovers of its
own namespace, so several checkouts can run side by side.

**Rooms** (`src/lib/rooms/`, `src/server/rooms/`, spec
[`docs/specs/rooms.md`](docs/specs/rooms.md)). Domain logic (problem draw,
scoring, invites, session state machine, events) is pure TypeScript with
injected randomness. A session goes lobby → live → finished (or cancelled).
Events are appended to `room_events` under a per-session advisory lock; the
live screen polls `GET /api/rooms/:roomId/sessions/:sessionId/state?after=<cursor>`
(every 3 s; every 1.5 s while the response's `pending` list says a session
submit is queued or running, which the scoreboard shows as "Judging…";
v2 spec [`docs/specs/rooms-v2.md`](docs/specs/rooms-v2.md)).
A Submit counts for a session only with an explicit `roomSessionId`, and it is
scored inside the worker's `finalize()` transaction
(`src/server/rooms/outcome.ts`), so every executor must finalize through it.
Expiry is applied lazily by requests and by the worker's sweep.
Rooms v2 ([`docs/specs/rooms-v2.md`](docs/specs/rooms-v2.md)): every member
has one rating per room (`room_members.rating`, Elo-style, pure core in
`src/lib/rooms/rating.ts`); new sessions pick problems by rating by default
(or by difficulty, or by hand) from the room's default preset. A rated
session updates the room's ratings once, when it is finished and nothing is
still being judged (`src/server/rooms/ratings.ts`). Hosts see each drawn problem's stats
("Solved by 58% of 31 rated attempts", only from 10 rated attempts by 3 people, rounded), and ratings show
their last change ("1540 +14").
Rooms are linked from the header for everyone; `/rooms` explains them to guests
([`docs/specs/rooms-v2.md`](docs/specs/rooms-v2.md) §21, which also records the
live-update audit: short polling, measured latency).
A session can also include LeetCode problems
([`docs/specs/rooms-external-problems.md`](docs/specs/rooms-external-problems.md)): links from the room's
LeetCode list (Settings) that participants mark solved themselves. They score like solves, are marked
"SELF" everywhere, and never change ratings; nothing is fetched from leetcode.com.
The lobby (and presets) can also **pick LeetCode problems automatically**
([`docs/specs/leetcode-integration.md`](docs/specs/leetcode-integration.md)) from a committed, offline catalog
(`src/server/leetcode/`): 2,616 contest problems (number, slug, title, contest position) with the community contest
ratings of [zerotrac/leetcode_problem_rating](https://github.com/zerotrac/leetcode_problem_rating) (MIT), plus a
hand-editable overlay with LemmaYard's own labels (estimated topic tags, difficulty overrides, premium/exclude flags,
a few classic problems). Difficulty is derived from the rating in one place (`src/lib/leetcode/difficulty.ts`) and
shown as "estimated"; LeetCode slots get their own rating ladder or difficulty mix, avoid repeats and re-rolls, and
stay hidden from non-hosts until the start. `LEETCODE_CATALOG_ENABLED=0` turns the feature off.

**Study plans** (`src/lib/plans/`, `src/server/plans/`, `src/components/plans/`,
phase C2 of [`docs/specs/community.md`](docs/specs/community.md)). Tables
`study_plans`, `study_plan_sections`, `study_plan_items`, `study_plan_ticks`
(a viewer's "Mark done" on a LeetCode item) and `study_plan_saves`. Progress on
our problems is computed from the viewer's submits (the catalog rule), never
stored, and is always the viewer's own. Visibility: private (others get 404),
"anyone with the link" (an unguessable 43-character token in `?share=`, can be
reset) or public (listed under Discover). External items store only the
LeetCode problem slug; the canonical `https://leetcode.com/problems/<slug>/`
is built when rendering. Every write runs in one transaction under the user's
advisory lock with limits counted from the user's own rows
(`src/server/plans/limits.ts`). `PLANS_ENABLED=0` (default) hides all of it and
the `/api/plans` routes answer 404.

**Guide** (`src/content/learn/`, `src/lib/guide/`, `src/components/guide/`).
Each lesson is MDX plus metadata, quiz and code samples. A visualization is a
`VizModel` (`src/lib/guide/contracts.ts`) whose pure `generate(input)` returns a
`Trace`: a list of frames with a JSON state, element roles, pointers, the
current code line id, narration and operation counters. The server `<Viz>`
renders the first trace and the Shiki-highlighted Python and JavaScript
listings (lines tagged with `# @line id` / `// @line id` markers); the client
`TracePlayer` steps, plays and scrubs the frames, highlights the matching code
line, asks prediction questions and recomputes the trace for user input. No
user code runs in the guide. Progress stays in the browser's localStorage.

### Repository layout

```
src/app/            routes: (site)/ pages with header + footer, (workspace)/ problem page, api/
src/components/     UI (ui/ = shadcn on Base UI; problem/, rooms/, guide/, ...)
src/lib/            shared code: value types, templates, problem schemas, rooms domain, guide contracts
src/server/         server-only: env.ts (Zod env), db/ (Drizzle schema + client), auth/, submissions/, rooms/
src/content/learn/  guide lessons (MDX, metadata, quizzes, code samples)
worker/             judge worker: queue, loop + drain, Docker and Vercel Sandbox executors, protocol, judge
sandbox/            Dockerfile.{python,node,java}, harness.py, harness.js, Harness.java (+ java-train.json)
problems/<slug>/    problem files (meta.json, description.md, tests.json, solution.py, solution.js, optional solution.java)
drizzle/            SQL migrations
scripts/            CLI scripts (migrate, import, verify, sandbox build, SQL export)
tests/              unit/, integration/, e2e/, e2e-judge-off/, e2e-support/, helpers/, fixtures/
docs/               deploy guide, specs, generated Supabase SQL, images
```

## Scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Next.js dev server on `PORT` (loads `.env`). |
| `pnpm build` | Production build. |
| `pnpm start` | Serves the production build on `PORT`. |
| `pnpm worker` | Judge worker on the host (needs Docker and the sandbox images). |
| `pnpm dev:all` | `dev` + `worker` together (`concurrently`). |
| `pnpm lint` | ESLint. |
| `pnpm typecheck` | `next typegen` + `tsc --noEmit`. |
| `pnpm test` | Vitest unit tests (`tests/unit`), no database or Docker. |
| `pnpm test:integration` | Vitest integration tests (`tests/integration`): Postgres, and Docker for the sandbox suites. |
| `pnpm test:e2e` | Playwright: builds, starts web + worker against a fresh e2e database, runs `tests/e2e`. |
| `pnpm test:e2e:headed` | The same with visible browsers. |
| `pnpm test:e2e:judge-off` | Playwright suite `tests/e2e-judge-off` with `JUDGE_ENABLED=0` and no worker. |
| `pnpm test:e2e:guide` | Only `tests/e2e/guide`, without the worker. |
| `pnpm db:generate` | drizzle-kit: new migration after editing `src/server/db/schema.ts`. |
| `pnpm db:migrate` | Applies migrations (`DATABASE_URL_DIRECT`, else `DATABASE_URL`). |
| `pnpm db:export-sql` | Regenerates `docs/supabase/schema.sql` from `drizzle/*.sql`. |
| `pnpm problems:export-sql` | Regenerates `docs/supabase/problems.sql` (the problem catalog as one idempotent SQL script) and the same catalog split into `docs/supabase/problems-<n>.sql` parts (each under 800 KB, run in any order) from `problems/`; `--check` exits 1 when any of them is stale. |
| `pnpm db:seed` | `db:migrate` + `problems:import`. |
| `pnpm problems:import` | Validates and upserts `problems/` (`--dir <path>`, `--prune`). |
| `pnpm problems:verify` | Runs every reference solution present (Python, JavaScript, and Java where `solution.java` exists) in the real sandbox; must all be Accepted (`--dir`, `--only <slug>`, `--concurrency <n>`). |
| `pnpm sandbox:build` | Builds and checks the Python, Node and Java sandbox images (`pnpm sandbox:build java` builds one); rerun after any change in `sandbox/`. |
| `pnpm plans:unpublish <id>` | Admin takedown: makes a study plan private and drops its share link (`DATABASE_URL_DIRECT`, else `DATABASE_URL`). |
| `pnpm run setup` | `install` + `docker compose up -d --wait` + `sandbox:build` + `db:seed`. |
| `pnpm user:role <email> <role>` | Sets an account's community role (`user`, `moderator`, `admin`); the only way to grant moderation rights. |
| `pnpm community:recount [--check]` | Rebuilds the community counters (votes, replies, comment counts, problem likes) from their rows; `--check` only reports drift and exits 1 if any. |
| `pnpm community:difficulty-report` | Read-only maintainer report: difficulty feedback per problem next to its author rating, `rating_adjust` and solve rate. |
| `pnpm leetcode:catalog` | Regenerates `src/server/leetcode/catalog.json` from a downloaded zerotrac `data.json` (`--input <path> --commit <sha>`), offline; see [`src/server/leetcode/NOTICE.md`](src/server/leetcode/NOTICE.md). |

`problems:import` validates every problem first and writes nothing if one is
invalid; then it upserts by slug in one transaction. `--prune` unpublishes
problems that are not in the directory (they keep their `number`). Never
combine `--dir <other>` with `--prune` against your dev database: it would
unpublish the whole catalog.

## Configuration

All variables are listed with comments in [`.env.example`](.env.example) and
validated with Zod in `src/server/env.ts` (`getEnv()` is the only way code reads
them). Invalid values fail with a list of the offending variables. The
production table is in [docs/DEPLOY.md, section 3](docs/DEPLOY.md#3-vercel-environment-variables).

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | compose Postgres | App database. |
| `DATABASE_URL_DIRECT` | `DATABASE_URL` | Direct/session connection for migrate and import (Supabase). |
| `AUTH_SECRET` | placeholder | JWT key, at least 32 characters; placeholders are rejected in production. |
| `AUTH_URL` | `http://localhost:3000` | Exact origin the browser uses; mutating requests from another origin get 403. |
| `PORT` | 3000 | Web port for `dev` / `start`. |
| `JUDGE_ENABLED` | on, off on Vercel with `docker` | `0` disables Run, Submit and room session start. |
| `JUDGE_EXECUTOR` | `docker` | `docker` = `pnpm worker`; `vercel-sandbox` = the web app judges in Vercel Sandbox (production). |
| `PLANS_ENABLED` | `0` | `1` turns on study plans (`/plans`, nav item, add-to-plan buttons, "Save as study plan"). |
| `TEST_DATABASE_URL` | compose Postgres | Server for the integration and e2e databases. |
| `WORKER_CONCURRENCY`, `WORKER_POLL_MS` | 2, 500 | Worker slots and poll interval. |
| `SANDBOX_IMAGE_PYTHON`, `SANDBOX_IMAGE_NODE`, `SANDBOX_IMAGE_JAVA` | `lemmayard-sandbox-*:latest` | Sandbox image tags. |
| `LANG_TIME_MULT_PY`, `LANG_TIME_MULT_JS`, `LANG_TIME_MULT_JAVA` | 2, 1, 2 | Per-language multiplier of a problem's time limit (Java: JVM start-up and compile are not counted, JIT warm-up is). |
| `RUN_RATE_PER_MIN`, `SUBMIT_RATE_PER_MIN`, `MAX_ACTIVE_PER_USER` | 10, 5, 2 | Per-user judge limits. |
| `COMMUNITY_ENABLED` | `0` | `1` turns on discussions, votes, reports, moderation and the legal pages; `0` hides them (routes 404). |
| `COMMUNITY_READ_ONLY` | `0` | `1` keeps community pages readable; every community write answers 503. |
| `CONTACT_EMAIL` | none | Shown on the legal and report pages; required in production with `COMMUNITY_ENABLED=1`. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | none | Both set: "Continue with Google" on login/register ([DEPLOY.md section 3a](docs/DEPLOY.md#3a-sign-in-with-google-optional)). |

## How to add a problem

A problem is a directory `problems/<slug>/` with five files, plus an optional
`solution.java`. Schemas:
`src/lib/problems/schema.ts`. A complete minimal example, `problems/running-sum/`:

`meta.json`

```json
{
  "number": 51,
  "slug": "running-sum",
  "title": "Running Sum",
  "difficulty": "easy",
  "tags": ["array", "prefix-sum"],
  "signature": {
    "name": "runningSum",
    "params": [{ "name": "nums", "type": "int[]" }],
    "returns": "int[]"
  },
  "compare": { "mode": "exact" },
  "limits": { "timeMs": 1000, "memoryMb": 128 }
}
```

`tests.json` (at least 5 tests, at least one `"sample": true`; samples are
shown as examples and used by Run, the rest are hidden):

```json
[
  { "input": { "nums": [1, 2, 3, 4] }, "expected": [1, 3, 6, 10], "sample": true },
  { "input": { "nums": [5] }, "expected": [5], "sample": true },
  { "input": { "nums": [] }, "expected": [] },
  { "input": { "nums": [-1, 1, -1, 1] }, "expected": [-1, 0, -1, 0] },
  { "input": { "nums": [0, 0, 0] }, "expected": [0, 0, 0] },
  { "input": { "nums": [1000000, 1000000] }, "expected": [1000000, 2000000] }
]
```

`description.md` (Markdown, sanitized; no raw HTML; the examples come from the samples):

```markdown
Given an integer array `nums`, return an array of the same length whose
element `i` is the sum of `nums[0]` through `nums[i]`.

## Constraints

- `0 <= nums.length <= 10^4`
- `-10^6 <= nums[i] <= 10^6`
```

`solution.py` (a `Solution` class with the method named in `signature.name`):

```python
from typing import List


class Solution:
    def runningSum(self, nums: List[int]) -> List[int]:
        out, total = [], 0
        for x in nums:
            total += x
            out.append(total)
        return out
```

`solution.js` (a function with that name):

```js
/**
 * @param {number[]} nums
 * @return {number[]}
 */
var runningSum = function (nums) {
  let total = 0;
  return nums.map((x) => (total += x));
};
```

`solution.java` (optional; without it the problem does not offer Java). A
`class Solution` with the method; `int` is `int` unless a test value of that
parameter (or of the return value) needs more than 32 bits, then `long`: the
starter template shows the exact types.

```java
import java.util.*;

class Solution {
    public int[] runningSum(int[] nums) {
        int[] out = new int[nums.length];
        int total = 0;
        for (int i = 0; i < nums.length; i++) out[i] = total += nums[i];
        return out;
    }
}
```

Then:

```bash
pnpm problems:verify --only running-sum   # every reference solution must be Accepted
pnpm problems:import                      # validate and upsert into DATABASE_URL
```

Rules worth knowing:

- Types: `int` (within ±(2^53 − 1)), `float`, `bool`, `string`, `T[]`, `T[][]`.
  Test `input` keys must equal the parameter names; values must match the types.
- `compare.mode`: `exact`; `unordered` (array return; top-level order ignored);
  `float` (float return; needs `epsilon`).
- `limits` is optional (default 2000 ms, 256 MB); Python gets
  `LANG_TIME_MULT_PY`× the time.
- `rating` is optional: the author's estimate for room selection by rating
  (integer 800–3000; without it easy = 1200, medium = 1600, hard = 2000).
  `problems:verify` warns when it is outside the usual band of the difficulty
  (easy 1000–1450, medium 1450–1850, hard 1850–2400). The import updates only
  the author rating; the drift learned from rated sessions is kept.
- Names must be valid identifiers in Python, JavaScript and Java and must not
  be reserved words or common builtins (`src/lib/problems/identifiers.ts`).
- The languages a problem offers are derived from the reference solutions
  present (`problems.languages`, written by the import); Run/Submit in any
  other language answers 400 "Java is not available for this problem yet".
- `number` and `slug` must be unique. Write your own statement; do not copy
  one from another site (see the authoring policy below).
- Starter code in the editor is generated from `signature`
  (`src/lib/templates`), so there is nothing else to write. For Java the
  import also records which `int` positions need `long` (`problems.wide_ints`,
  derived from tests.json).

### Test generators

Problems with many tests have a generator `problems/_generators/<slug>.py`
(the importer skips directories starting with `_`). It is seeded and
deterministic: it checks the reference `solution.py` against an independently
written brute force on random small inputs and on every stored test small
enough for it, computes `expected` with the reference and rewrites
`tests.json`. Run it from the repository root, then verify:

```bash
python3 problems/_generators/<slug>.py
pnpm problems:verify --only <slug>
pnpm problems:export-sql
```

Keep inputs small unless a test is about performance: every test is stored in
the database and in `docs/supabase/problems*.sql`, and all outputs of one
submission share the judge's 1 MB output cap.

### Problem authoring policy

Every problem in `problems/` is original work of this project and is released
under the repository license (MIT, see `LICENSE`). Classic algorithmic ideas
are common knowledge, but statements, stories, examples, constraints and test
data are written from scratch: never copy, closely paraphrase or reconstruct a
problem (or its tests) from LeetCode, Codeforces, HackerRank or any other site.
New problems also get their own titles and their own twist rather than being a
recognisable one-to-one clone of a well-known problem.

## How to add a language

Python, JavaScript and Java are supported; Java was added last, so the Java
files are a complete example of every step (PLAN.md §5 has the protocol).

1. **Sandbox image.** Add `sandbox/Dockerfile.<lang>`: bases pinned by tag and
   digest, the runner copied read-only into `/sandbox/`, `USER 65534:65534`,
   `WORKDIR /tmp`, nothing written at run time (the root filesystem is
   read-only), under 200 MB unpacked (Java: a `jlink` runtime with only
   `java.base` + `jdk.compiler` on alpine, about 106 MB). Allow the files in
   `sandbox/.dockerignore` and add the image to `scripts/sandbox-build.ts`,
   which checks user, size and the runner files.
2. **Harness.** The runner must:
   - read one JSON line from stdin: `{language, code, signature, tests:
     [{input}], timeLimitMs, stopOnError, nonce}`;
   - compile `code` in memory; on failure write one `compile_error` frame;
   - for each test, build the arguments from the input, call the function
     named `signature.name` with the parameters in order, enforce
     `timeLimitMs`, and write a `test` frame `{index, status:
     "ok"|"error"|"timeout", actual?, error?, memory?, timeMs, stdout,
     memoryKb}`; with `stopOnError`, stop after the first `error`/`timeout`;
   - write every frame as `\n@@<nonce>@@<json>\n` to the real stdout, finish
     with `done`, and use `fatal` for a crash outside a test;
   - capture user output (64 KB, then `[truncated]`), keep `error` under 8 KB
     and strip runner/host paths from tracebacks;
   - return JSON values only (reject NaN/Infinity and ints outside
     ±(2^53 − 1)); report peak RSS as `memoryKb`.

   Frames are validated by `frameSchema` in `worker/protocol.ts`; the harness
   never sees expected values and never decides the verdict.
3. **Executor.** In `worker/docker-executor.ts`: the image in
   `DockerExecutorConfig`/`dockerConfigFromEnv`/`imageFor()`/`sandboxImages()`,
   `sandboxCommand()` (the runner command, e.g. `javaFlags()`), the time
   multiplier in `effectiveTimeLimitMs()` and, if the runtime starts slowly,
   `startupAllowanceMs()`. Add `SANDBOX_IMAGE_<LANG>` and `LANG_TIME_MULT_<LANG>`
   to `src/server/env.ts` and `.env.example`. If the runtime has its own
   out-of-memory signal (Node's heap abort, the Java runner's exit code 3),
   map it in `worker/judge.ts`.
4. **Language list.** `languageEnum` in `src/server/db/schema.ts` (a migration:
   `pnpm db:generate`, then `pnpm db:export-sql`), `LANGUAGES` in
   `src/lib/submission-dto.ts` and the message in
   `src/server/submissions/validate.ts`.
5. **Editor and templates.** A template generator in `src/lib/templates` with
   golden files in `tests/unit/__golden__`; label, Monaco id and file name in
   `src/lib/workspace/languages.ts`; the Monaco grammar import in
   `src/components/problem/monaco/setup.ts`; the tab size in
   `src/lib/monaco-themes.ts`; drafts in `src/lib/workspace/buffers.ts`;
   `SolveWorkspace` templates; the language's reserved words in
   `src/lib/problems/identifiers.ts`.
6. **Problems.** Add the file name to `SOLUTION_FILES` in
   `src/server/problems/importer.ts` (optional per problem: a problem offers
   the language only when the file is present), write `solution.<ext>` for
   the problems, then `pnpm problems:verify`, `pnpm problems:import` and
   `pnpm problems:export-sql`.
7. **Tests.** Add the language to the `describe.each` lists in
   `tests/integration/sandbox-judge.test.ts` and
   `tests/integration/worker-storage.test.ts`, probes to
   `tests/integration/sandbox-security.test.ts`, the golden files to
   `tests/unit/templates.test.ts`, the image to `tests/e2e-support/harness.ts`
   and a case to `tests/e2e/flows/solve.spec.ts`; run `pnpm sandbox:build`,
   `pnpm test:integration`, `pnpm problems:verify` and `pnpm test:e2e`.

### Java specifics

- **Types.** The starter template maps `int` → `int` (or `long` for positions
  in `problems.wide_ints`, whose test values need more than 32 bits),
  `float` → `double`, `bool` → `boolean`, `string` → `String`, `T[]` → Java
  arrays. The harness converts by reflection to whatever the method declares:
  `long` for `int`, `List<Integer>`/`List<List<Long>>` for arrays, `char[]` for
  a string, boxed types. An `int` parameter that receives a value outside 32
  bits fails that test with "… does not fit in a Java int; declare it as
  long". Return values may be arrays, any `Iterable`, boxed or primitive
  numbers; integers outside ±(2^53 − 1) and NaN/Infinity are runtime errors.
- **Compile errors** are the existing `compile_error` verdict, with javac-style
  text (`Solution.java:5: error: ';' expected`, the source line and a caret).
  `java.util.*`, `java.util.function.*` and `java.util.stream.*` are imported
  implicitly on line 1 (line numbers unchanged); a `package` declaration is
  rejected.
- **Time.** A test's time covers creating `Solution` and the call, not JVM
  start-up or compiling (about 1–1.5 s of CPU with the image's AOT cache),
  which get a separate 5 s wall-clock allowance. The limit is
  `LANG_TIME_MULT_JAVA` (2) × the problem's limit because the first calls run
  before the JIT warms up. A timeout ends the JVM (threads cannot be killed).
- **Memory.** `-Xmx` is half the problem's limit (direct buffers share it), the
  rest is for the JVM itself (about 55–70 MB resident at rest, included in
  `memory_kb`) and the solution thread's stack (limit / 8, 8–64 MB, so deep
  recursion works). Serial GC; `OutOfMemoryError` → Memory Limit, a cgroup OOM
  kill → Memory Limit, `StackOverflowError` → Runtime Error.
- **Isolation inside the JVM.** User classes are loaded by their own class
  loader whose parent is the platform loader, so the runner's classes are not
  visible to them; the container is the security boundary, as for the other
  languages.

## Testing

| Command | What it covers | Needs | Time (dev laptop) |
| --- | --- | --- | --- |
| `pnpm test` | unit tests: types, templates, comparators, schemas, protocol, rooms domain, guide traces and code samples | Node, `python3` ≥ 3.10 | ~10 s |
| `pnpm test:integration` | API, auth, queue, worker, importer, rooms, RLS; Docker sandbox and security suites | Postgres; Docker + `pnpm sandbox:build` for `sandbox-*`, `worker-*`, `submissions-docker` | ~2 min |
| `pnpm test:e2e` | full browser flows incl. judged ones: sign up → Two Sum in Python, JavaScript and Java → Accepted → profile; Wrong Answer; history; rooms live session; guide; CSP | Postgres, Docker, sandbox images | ~3–3.5 min |
| `pnpm test:e2e:judge-off` | the problem page with `JUDGE_ENABLED=0` | Postgres | ~20 s |
| `pnpm test:e2e:guide` | guide pages without the worker | Postgres | ~2.5 min |
| `pnpm problems:verify` | every reference solution in each language it has | Docker + images | ~1.5 min |

- **Integration tests** create (if missing) and migrate their own database
  `leetcopy_test_<suffix>` on the `TEST_DATABASE_URL` server; the suffix is
  `TEST_DB_SUFFIX` or the checkout's directory name, so worktrees never share
  one. Tables are truncated between tests (`tests/helpers/db.ts`).
- **E2E** (`tests/e2e-support/harness.ts`): drops and recreates
  `leetcopy_e2e_<suffix>`, migrates and imports `problems/`, runs `pnpm build`,
  starts `next start` on `E2E_PORT` (default `PORT` + 1177) and the worker with
  the sandbox namespace `<default>-e2e`, and removes everything afterwards. Your
  dev database is never touched. Logs: `node_modules/.cache/e2e/`. Options:
  `E2E_SKIP_BUILD=1`, `E2E_JUDGE=0`, `E2E_REUSE_SERVER=1`, `E2E_KEEP_DB=1`,
  `E2E_WORKERS`.
- **CI** (`.github/workflows/ci.yml`, on pushes and PRs to `main`): lint,
  typecheck, unit tests and build; integration tests against a Postgres
  service, without the Docker suites. Docker suites, `problems:verify` and
  Playwright run locally for now.

## Security

What exists (details: response headers in
`src/server/http/security-headers.ts`, auth in `src/server/auth/`):

- **Sandbox:** see [Architecture](#architecture); escape and abuse tests in
  `tests/integration/sandbox-security.test.ts` (network, filesystem, fork bomb,
  pids, capabilities, environment).
- **Accounts:** argon2id (19 MiB, 2 iterations), passwords 8–128 characters,
  a dummy hash for unknown emails so timing does not reveal accounts. Session:
  HS256 JWT in the `lemmayard_session` cookie (`HttpOnly`, `SameSite=Lax`,
  `Secure` in production, 7 days), user re-read on every request.
  Google sign-in: authorization code flow with PKCE, state and nonce in a
  signed 10-minute cookie, ID token checked against Google's keys (issuer,
  audience, expiry, nonce, verified email). A Google identity is never linked
  to an existing account by matching email (LemmaYard does not verify emails
  at registration); only a signed-in user can link it. Accounts created with
  Google have no password; password login for them fails like a wrong password.
- **Requests:** every mutating route requires `Content-Type: application/json`
  and an `Origin` equal to `AUTH_URL`; `?next=` redirects are sanitized.
- **Limits:** login (10 failed per 15 min per address + email, 30 per address)
  and register (3 per hour per address + email, 5 per address) answer 429
  with `Retry-After`; at most 2 argon2 hashes run at once per process. Run and
  Submit limits are counted in the database.
- **Headers:** an enforced CSP (`default-src 'self'`, `frame-ancestors 'none'`,
  `object-src 'none'`, `script-src 'self' 'unsafe-inline'` because the App
  Router streams inline scripts and there are no nonces yet),
  `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy` (`no-referrer` on the invite page), `Permissions-Policy`,
  `Cross-Origin-Opener-Policy`. `tests/e2e/security/csp.spec.ts` fails on any
  CSP violation across the main pages.
- **Data:** SQL only through Drizzle; RLS enabled without policies on every
  table, so Supabase's REST roles see nothing; Markdown is sanitized
  (`rehype-sanitize`, no raw HTML); room invite tokens live in the URL
  fragment and only their sha256 is stored.
- **Logs:** user code, program output and passwords are never logged
  (`tests/integration/no-secrets-in-logs.test.ts`,
  `tests/unit/no-sensitive-logging.test.ts`).
- **Production secrets:** the `.env.example` `AUTH_SECRET`, anything with
  "change-me" and low-entropy values are rejected on Vercel or with
  `NODE_ENV=production` and a non-localhost `AUTH_URL`.

- **User content (community):** comments are markdown rendered on the server
  with a strict allowlist (no raw HTML, no images, no ids, `http`/`https`/`mailto`
  links only, `rel="ugc nofollow noopener noreferrer"` on external links);
  the CSP is unchanged. Bodies are never logged. See [Community (C1)](#community-c1).

**Dependency audit** (2026-10-18, `pnpm audit --prod` and `pnpm audit`),
accepted findings:

| Package | Severity | Path | Why accepted |
| --- | --- | --- | --- |
| `dompurify` 3.4.15 (fixed in 3.4.16) | low | `monaco-editor` | Monaco bundles its own copy, so an override would not change the shipped code; it sanitizes only Monaco's own hover content. Re-check on the next Monaco release. |
| `braces` ≤ 3.0.3 (no fix released) | high | `shadcn` CLI, `eslint-config-next` (dev only) | build/lint tools, never deployed, never fed untrusted patterns. |
| `esbuild` < 0.25 | moderate | `drizzle-kit` (dev only) | concerns esbuild's dev server, which is never started. |

**Reporting a vulnerability:** contact the repository owner privately; do not
open a public issue. A dedicated contact will be added.

## Community (C1)

Phase C1 of [docs/specs/community.md](docs/specs/community.md): discussions
and votes on problems with the moderation, limits and legal pages they need.
Everything is behind `COMMUNITY_ENABLED` and **off by default**: with the flag
off there is no tab, footer column or button, and every community route answers
404. `COMMUNITY_READ_ONLY=1` is the incident switch: pages stay readable, every
community write answers 503 `{"code":"community_read_only"}` and a banner
says so. `CONTACT_EMAIL` is shown on the legal pages and is required in
production when the flag is on.

What C1 ships:

- A **Discussion** tab on every problem (count, Best/New top 5, composer) and
  the full page `/problems/[slug]/discuss` (cursor pagination, permalinks).
  Two levels: comments and flat replies; a reply to a reply attaches to the
  top-level comment. Markdown with code blocks (Shiki on the server), edits
  for 24 hours (revisions kept), soft delete.
- **Votes** ▲▼ on comments and problems: one per person, net score shown,
  "Best" sorts by the Wilson lower bound (a generated column). ▼ needs an
  established account (older than 72 hours with an accepted submission).
  Problems show "% liked" from 10 votes.
- **Difficulty feedback** (easier / about right / harder) after you solve a
  problem, summarized from 10 answers. It **never changes ratings**; it feeds
  `pnpm community:difficulty-report` for maintainers.
- **Spoilers:** "Contains a solution" hides the body (it is not even sent)
  until the viewer has solved the problem or clicks "Show".
- **Safety:** reports (one per person, reason enum); 3 reports by established
  members (or 1 by a moderator) hide the comment until a moderator decides;
  rate limits counted in Postgres under a per-user advisory lock; link caps,
  URL shorteners rejected, duplicate detection, hold for review of new
  accounts' links; moderator queue `/mod` (open reports, held content, audit
  log) with hide / restore / remove / set spoiler / lock / suspend, each with a
  reason.
- **Legal page drafts** (owner to approve): `/legal/terms`,
  `/legal/privacy`, `/legal/content-policy`, `/legal/report`, linked from a
  footer column.

Roles are `user`, `moderator` and `admin`, set only from the command line:
`pnpm user:role you@example.com admin` (no UI). `pnpm community:recount
[--check]` rebuilds the counters after manual SQL.

Shared pieces for later phases (C2 study plans, C3 posts) to reuse rather than
copy:

- Markdown: `src/lib/community/markdown-schema.ts` (sanitize schema and
  rehype steps) with `src/components/community/user-markdown.tsx` (server
  renderer + Shiki) and `user-markdown-preview.tsx` (client preview).
- Rate limits: `src/server/community/limits.ts` (`withCommunityLock`,
  `enforceRateLimit`, `windowStats`) with the numbers in
  `src/lib/community/rate-limits.ts`.
- Flags: `src/server/community/flags.ts` (`communityFlags`,
  `isCommunityEnabled`, `requireCommunityPage`).
- Roles: `src/server/community/roles.ts`, `isModeratorRole`
  (`src/lib/community/types.ts`) and `isModerator`
  (`src/lib/community/permissions.ts`).

## Deployment

The owner guide is [docs/DEPLOY.md](docs/DEPLOY.md): Vercel for the web app,
Supabase Postgres (pooler URLs, TLS, migrating and seeding from your machine,
or without credentials by running
[`docs/supabase/schema.sql`](docs/supabase/schema.sql) and then
[`docs/supabase/problems.sql`](docs/supabase/problems.sql), or its parts
`docs/supabase/problems-<n>.sql`, in the SQL Editor),
environment variables, region, `/api/health` and troubleshooting.

- **Without a judge (the Vercel default):** `JUDGE_EXECUTOR` and
  `JUDGE_ENABLED` unset on Vercel mean judge-disabled mode. Everything except code execution works: catalog,
  problem pages and the editor (drafts are kept), accounts, history, profiles,
  the guide, rooms and their lobbies. Run, Submit and room session start are
  disabled in the UI and the API answers `503 {"code":"judge_disabled"}`
  without creating rows. `/api/health` reports `"judge":"disabled"`.
- **With a judge on Vercel:** set `JUDGE_EXECUTOR=vercel-sandbox`. The API
  routes then judge queued submissions themselves (`after()` → `drainQueue`)
  in Vercel Sandbox microVMs with all network egress denied, through the same
  `Executor` interface (`worker/vercel-sandbox-executor.ts`), queue and
  `finalize()`. Decision and design: [docs/specs/judge-prod.md](docs/specs/judge-prod.md).
- **With a worker host:** run `pnpm worker` on a host with Docker and the
  sandbox images, pointed at the same database (`DATABASE_URL`), and set
  `JUDGE_ENABLED=1` on the web deployment.

## Accepted MVP properties and known limitations

- User code can read the **inputs** of hidden tests inside the container,
  never the expected outputs. Every Wrong Answer reveals one hidden case. The
  frame nonce only stops naive forging; it is harmless that code can find it,
  because verdicts are computed on the host.
- `memory_kb` includes the interpreter baseline (about 10 MB for Python,
  40 MB for Node, 55–70 MB for the JVM).
- Java: `System.exit` / `Runtime.halt` in user code end the run as a Runtime
  Error ("program exited unexpectedly"); there is no SecurityManager to stop
  it. Java is offered only on problems with a `solution.java`.
- Register answers 409 for a taken email, which reveals that the email has an
  account (rate-limited).
- Login/register and room join/rotate limits are in memory **per server
  instance**: several instances multiply them and a cold start resets them.
  Outside Vercel a client can spoof `X-Forwarded-For`.
- No email verification, password reset or MFA; logout only clears the
  cookie (tokens are stateless until they expire).
- CSP still allows `'unsafe-inline'` scripts (no nonces yet).
- JavaScript `async` functions are not supported; no linked-list or tree
  types; no custom checkers.
- Room notifications work only while the tab is open.
- The "Taking longer than expected" link after a Run opens a 404 (Runs have
  no detail page).
- Production judging is not deployed yet (see [Deployment](#deployment)).

## Naming, status and license

**Naming.** The project was renamed from its working title to LemmaYard. The
Postgres user, password and database (`leetcopy` in `docker-compose.yml` and <!-- brand-rename: keep -->
`.env.example`) and the test database prefixes (`leetcopy_test_<suffix>`,
`leetcopy_e2e_<suffix>`) keep the old internal name so existing local volumes
keep working; they can be renamed together with a fresh Postgres volume.

**Status.** Shipped ([PLAN.md](PLAN.md) has the milestones): problems and
judge, editor, history and profile (M0–M6), rooms (R1–R5), the guide (7 of 15
lessons published), judge-disabled mode, security hardening, design v2 (dark
only), Playwright e2e with the real judge, and CI. Open: performance
measurements (AC-M7-5), console-error checks in the main e2e flows, a
production judge, the other 8 guide lessons and the post-MVP features in
[`docs/specs/features-f1-f5.md`](docs/specs/features-f1-f5.md).
Design rules: [DESIGN.md](DESIGN.md); contributor and agent conventions:
[CLAUDE.md](CLAUDE.md); all docs: [docs/README.md](docs/README.md).

**License.** [MIT](LICENSE). Problem statements and lesson texts in this
repository are original; the course material that inspired the guide is not
included.

**Third-party notices.** The LeetCode catalog (`src/server/leetcode/catalog.json`) contains facts about LeetCode
contest problems and the community ratings of zerotrac/leetcode_problem_rating, MIT licence, copyright (c) 2021
Shuxin Chen; the full notice is in [`src/server/leetcode/NOTICE.md`](src/server/leetcode/NOTICE.md) and on the
site's `/notices` page. LeetCode is a trademark of LeetCode LLC. LemmaYard is not affiliated with or endorsed by
LeetCode.
