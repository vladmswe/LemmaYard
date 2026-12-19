# Quality bar

The checklist every release of LemmaYard is measured against. Each item has a
stable id (`QA-n`) so audits, commits and reports can refer to it. The design
yardstick is `DESIGN.md`; the verification gate is `docs/AGENT-HANDOFF.md` §4.
This file complements the automated suites (unit, integration, e2e, axe, CSP
walk): it lists what "good" means, including what a test cannot judge.

How to audit:

- Logged-out pages: production (https://lemma-yard.vercel.app), read-only (GET
  pages only; no form submits, no account creation).
- Logged-in flows (Run/Submit, rooms, profile, submissions): a local production
  build (`pnpm build && pnpm start`) against the Docker Postgres with its own
  database, seeded with `pnpm db:seed`, judge worker running, test accounts
  created there only.
- Headless Chromium via Playwright at the viewports below; screenshots are
  looked at by a person (or agent), not only checked by scripts.
- Record each failure as `QA-n / page / viewport / evidence / severity`
  (high = broken or unusable, medium = visibly wrong or off-spec, low = polish).

Viewports: mobile 320, 390, 430 · tablet 768 · desktop 1280, 1440, 1920.

Pages in scope: `/`, `/problems` (filters, pagination), `/problems/[slug]`
(workspace), `/learn`, `/learn/[slug]` (all lessons), `/learn/glossary`,
`/login`, `/register`, `/rooms` and a room (lobby, live session, results,
members, settings), `/rooms/join`, `/submissions`, `/submissions/[id]`,
`/u/[username]`, `/notices`, 404 and error pages. `/plans`, `/mod`, `/legal/*`
and discussions only when their flags are on (`PLANS_ENABLED`,
`COMMUNITY_ENABLED`); with the flag off they must answer 404.

## A. Design and visual

Layout and responsiveness

- **QA-1** No horizontal scroll at any viewport 320-1920 px (`scrollWidth ==
  clientWidth`), including long titles, code blocks, tables and the
  scoreboard (tables scroll inside their own box, never the page).
- **QA-2** Tap targets: interactive elements are at least 44x44 px on mobile
  (DESIGN §15 allows 40 px on desktop, toolbar buttons use the `after:-inset`
  hit-area extension); inline links inside prose are exempt.
- **QA-3** Text stays readable on mobile: body ≥ 16 px (lessons 17.5), meta
  ≥ 12 px, nothing clipped or overlapping, line length ≤ 72ch for statements.
- **QA-4** The problem workspace is usable on mobile (Problem / Code / Console
  tabs, fixed Run/Submit bar, editor scrolls) or degrades gracefully; at
  768 px it is either the mobile layout or a usable split, never broken.
- **QA-5** Desktop 1280 / 1440 / 1920: content stays inside the 1312 px
  container, the 72 px `§` gutter shows from 961 px, nothing stretches to the
  full 1920 px width, no awkward empty columns.

Type, fonts, icons

- **QA-6** Fonts load from the app origin (next/font, no request to Google at
  runtime) and every `document.fonts` face reaches `loaded`; no visible flash
  of fallback text or layout jump when fonts swap (CLS from fonts ≈ 0).
- **QA-7** Correct families per DESIGN §7: Instrument Serif only for display
  ≥ 28 px (hero, page H1, section titles, verdict word, big numerals);
  Instrument Sans for UI and body; JetBrains Mono for code and uppercase
  tracked labels. No serif in tables, buttons, badges or forms; no faked bold
  serif.
- **QA-8** Icons (lucide) are crisp, vertically centred with their label, the
  same size within a group (16 inline, 18-20 in headers and tables, 13 in
  pills), stroke 2; no missing or broken glyphs, no emoji as icons.

Spacing, alignment, rhythm

- **QA-9** Spacing follows the scale (`--pad` 16 → 48 px, 20 px grid gap,
  `--section` between landing sections); equal elements have equal padding;
  cards in a row share a baseline and height.
- **QA-10** Left edges align to the container and the gutter; headings,
  breadcrumbs and body text start on the same line; no element sits 1-3 px
  off its neighbours.
- **QA-11** Rhythm: quiet and loud sections alternate (never two colour blocks
  in a row), at most one ∎ headline per viewport, one italic word per
  headline.

Colour and states

- **QA-12** Text contrast meets WCAG AA (4.5:1 text, 3:1 UI and large text) on
  every surface, including colour blocks and tinted badges
  (`tests/unit/contrast.test.ts` covers token pairs; audits check the
  rendered page with axe).
- **QA-13** Visible focus on every interactive element (2 px ring, 2 px
  offset; white/sky inside cobalt and night), keyboard order follows the
  visual order, skip link first.
- **QA-14** Empty, loading and error states exist and follow DESIGN §13.11
  ("unfinished proof" empty state with one action, skeletons that copy the
  layout, ∎ loader instead of spinners, error page without stack traces).
- **QA-15** Dark theme consistency: the site is dark only (forced, no flash
  of light on first paint, native controls and scrollbars dark via
  `color-scheme`); no stray light surfaces, white boxes or light-theme
  colours in any component, Monaco or the guide player.
- **QA-16** Status is never colour-only: verdicts, difficulty (word + shape)
  and problem status carry a word and an icon/shape.

## B. Functional

- **QA-17** Browse: the catalog lists all published problems, search,
  difficulty, topic and status filters write to the URL and work together,
  pagination works, an empty result shows the "Clear filters" state.
- **QA-18** Open problem: statement, examples, constraints and tags render;
  the editor loads with the starter code for each language; the language
  switch and "reset" work; code is saved locally.
- **QA-19** Run and Submit: Run shows per-case results, Submit shows the
  verdict, test squares and runtime/memory; wrong, runtime-error, TLE and
  compile-error verdicts render as designed; guests are sent to
  `/login?next=…`; buttons are disabled while a job runs.
- **QA-20** Auth: register, log in, log out, `?next=` redirect, field errors
  inline, rate-limit message; Google sign-in when configured.
- **QA-21** Rooms: create a room, invite link, join, start a session, solve
  inside the session, the scoreboard updates live for other members,
  results and history pages render.
- **QA-22** Guide: lesson index, every lesson page, the visualisation player
  (play / step / scrub, keyboard), quizzes, progress stored in the browser.
- **QA-23** Submissions list and detail, profile page `/u/[username]` with
  real numbers; profile never shows code to others.
- **QA-24** No console errors or uncaught exceptions on any page (warnings
  reviewed), no failed requests (4xx/5xx) for page assets, no CSP
  violations.
- **QA-25** No broken internal links: every `href` on the audited pages
  answers 200 (or a deliberate 3xx to login for protected pages).
- **QA-26** Correct HTTP status codes: unknown routes and unknown problem or
  lesson slugs answer 404 with the designed 404 page; protected pages
  redirect guests (307) to `/login?next=…`; disabled features answer 404;
  `/api/health` answers 200 with `ok: true`.

## C. Content

- **QA-27** Problems (spot-check ~8 of 50 across difficulties each audit):
  the statement is clear and unambiguous, examples match the reference
  solution and the tests, constraints are sane and actually exercised by the
  largest tests, the statement does not leak the algorithm, and the text is
  original (never copied from LeetCode).
- **QA-28** Guide, every lesson: factual claims are correct (no
  hallucinated runtime or history facts), complexities carry the right
  qualifier (amortized / average / worst), code samples run and print what
  the text says, quiz answers are right, the visualisation narration matches
  the operation.
- **QA-29** Guide structure: prerequisites exist and come first, nothing
  relies on a later lesson without saying so, internal links resolve,
  glossary terms used in lessons are defined.
- **QA-30** Brand and copy: user-visible text says LemmaYard (never the old
  name), sentence-case UI copy, example data labelled "Example", statistics
  real.

## D. Performance and accessibility

- **QA-31** Largest Contentful Paint ≤ 2.5 s on the landing, catalog and
  lesson pages (desktop, warm production); the LCP element is text that
  renders without waiting for JavaScript.
- **QA-32** Cumulative Layout Shift ≤ 0.1 on every audited page.
- **QA-33** JavaScript stays proportional: Monaco loads only on the problem
  page, no page ships an unexpectedly large first-load bundle (compare
  `pnpm build` route sizes between releases).
- **QA-34** axe (WCAG 2.1 A/AA) reports 0 serious and 0 critical issues on
  every audited page at 390 and 1440 px.
- **QA-35** `prefers-reduced-motion: reduce` gives final states at once (no
  movement), and every flow is keyboard operable.

## E. SEO basics (owned by the SEO task; audited, not fixed here)

- **QA-36** Every page has a unique `<title>` ("Page · LemmaYard") and a meta
  description; one `h1`.
- **QA-37** Open Graph and Twitter card tags with an absolute image URL that
  answers 200; canonical URL on the production host.
- **QA-38** `robots.txt` and `sitemap.xml` exist, list public pages only and
  point at the production host; private pages (`/rooms/*`, `/submissions`)
  are not indexed.

## Audit log

Results of each audit, newest first. Status: ✅ passed, ❌ failed (see the
finding), ⚠️ partly passed or not fully verified.

<!-- audit results are appended below -->

### Re-verification · 2026-12-19 · production `00fcbcb`

Fixes from audit 1, deployed and checked on production (headless Chromium):

| Item | Status | Evidence |
|---|---|---|
| QA-2 | ✅ (partly) | Coarse pointer at 390 px: chips 34 px and segmented 36 px visible, hit area ±21 px from the centre lands on the control (44 px). Footer list links stay 40 px below 961 px (rows touch), wrapped chip rows 42 px; header nav links untouched (header files are owned by another task). |
| QA-4 | ✅ | `/problems/two-sum`: tabs + bottom bar at 768 and 900 px, split from 961 px, no horizontal scroll. |
| QA-15 | ✅ | `.site-header` computed `backdrop-filter: saturate(1.4) blur(14px)`; text under the header is blurred in the screenshot. |
| QA-28 | ✅ | The 10 guide fixes are live (dynamic-arrays snippet reads `a[0]` before `pop()`, own practice lists on dynamic arrays and queues, corrected wording in arrays, stacks, queues, complexity basics). |

Still open: QA-7, QA-27, QA-29, QA-36, QA-37 (routed to the tasks that own those files), QA-13 / QA-20 / QA-35 rely on e2e only.

### Audit 1 · 2026-12-19 · production `b6d79ae` + local build `f780d42`

Scope: production (logged out) `/`, `/problems` (+ empty search), three
problem pages, `/learn`, all 5 published lessons, a draft lesson,
`/learn/glossary`, `/login`, `/register`, `/notices`, `/rooms/join`, 404, at
320 / 390 / 430 / 768 / 1280 / 1440 / 1920 (lessons and the second batch at
320 / 390 / 768 / 1440); local production build (logged in, two throwaway
users): workspace Run and Submit (Wrong Answer, Runtime Error, Accepted),
`/submissions`, `/u/<name>`, `/rooms`, room tabs, lobby, live session with a
solve by the second user, at 390 and 1440. Every screenshot was looked at.
Content: 8 problems and every published lesson (code samples run).

| Item | Status | Finding (page / viewport / evidence / severity) |
|---|---|---|
| QA-1 | ✅ | `scrollWidth == clientWidth` on every page and width. |
| QA-2 | ❌ low | Mobile: difficulty segmented 36 px tall, topic chips 34 px, problem tag pills 24 px, breadcrumb and footer links 20-24 px. All meet WCAG 2.5.8 (24 px) but not 44 px; chips are 34 px by DESIGN §12, so this needs a design decision. Not fixed. |
| QA-3 | ✅ | Smallest text 11 px only in decorative "Example" / "Figure" tags and cost-table qualifiers. |
| QA-4 | ❌ medium | `/problems/[slug]` at 768-960 px uses the three-pane split (Tailwind `md`), leaving a ~190 px statement pane and clipped code; DESIGN §8 puts tablets in the tabbed layout. Fix: `fix/qa-workspace-tablet`. Mobile (320-430) tabs + bottom bar work. |
| QA-5 | ✅ | 1280-1920 stay in the container; gutters from 961 px. |
| QA-6 | ✅ | All faces `loaded`, self-hosted; CLS ≤ 0.02 on every page. |
| QA-7 | ⚠️ low | Serif below 28 px on the landing page: rooms example scores (`src/app/(site)/page.tsx:317`, 26 px) and the hero "Accepted" (`proof-stage.tsx:89`, 24 px). Routed (landing is being changed). |
| QA-8 | ✅ | Icons aligned and consistent in every screenshot. |
| QA-9 | ✅ | |
| QA-10 | ✅ | |
| QA-11 | ✅ | |
| QA-12 | ✅ | axe: no contrast violations. |
| QA-13 | ⚠️ | Landing focus walk is covered by e2e; no manual keyboard walk of the other pages this time. |
| QA-14 | ✅ | Empty states (catalog search, rooms, sessions), 404. Error boundary not triggered. |
| QA-15 | ❌ medium | Header blur missing on every page in Chrome/Firefox: the built CSS kept only `-webkit-backdrop-filter`, so scrolled text shows sharp through the 82% header (all pages, all widths). Fixed in "Header: restore the backdrop blur". |
| QA-16 | ✅ | |
| QA-17 | ✅ | Search, difficulty, topic, status (signed in), pagination, "Clear filters". |
| QA-18 | ✅ | |
| QA-19 | ✅ | Local: Run (Wrong), Submit Wrong Answer / Runtime Error / Accepted render as designed. TLE, MLE, compile error not exercised by hand (e2e covers them). |
| QA-20 | ⚠️ | Accounts created through the API; the UI flows are covered by e2e. Google sign-in not live yet. |
| QA-21 | ✅ | Local: create, invite link, join, lobby, start, solve, live scoreboard and activity update. Results/history pages not reached (session not ended). |
| QA-22 | ✅ | Lessons and players render at every width; player keyboard and quizzes covered by the guide e2e. |
| QA-23 | ✅ | |
| QA-24 | ✅ | 0 console errors, 0 failed requests (except the deliberate 404 page). |
| QA-25 | ✅ | All 59 internal links found answer 200 (`/rooms` 307 to login for guests). |
| QA-26 | ✅ | Unknown problem/lesson/user 404; `/submissions/*` 307 to `/login?next=`; `/plans`, `/mod`, `/legal/*` 404 with flags off; health 200. |
| QA-27 | ⚠️ medium | 8 problems spot-checked: every example matches, every reference solution accepted. Weak tests: `best-hub-town` (n ≤ 2000 vs stated 2·10⁴, O(n²) passes), `smallest-task-order` (O(n²) passes), `range-count-queries` (1500 vs stated 10⁵), `trapping-rain-water` (JS brute force passes), `balanced-vote-stretches` (> 2³¹ never exercised). Algorithm hints in Notes: `best-hub-town`, `smallest-task-order`, `trapping-rain-water`. Routed (problems review is in flight). |
| QA-28 | ❌ high | `dynamic-arrays` Python snippet raised IndexError; misleading claims (deque worst case, string `+=`, two-pointers definition, "2n slots", JS stack-overflow message, `new Array(n)`); binary-search narration; a quiz feedback; queue/dynamic-array practice fallback named the wrong lesson. Fixed in four "Guide:" commits. |
| QA-29 | ❌ medium | `stacks` lists the draft `linked-lists` as a prerequisite (links to a stub page); draft metas hard-code lesson numbers; `binary-search-trees` lists `heaps` as a prerequisite. Routed (guide lessons in flight). |
| QA-30 | ✅ | No old brand on the audited pages. |
| QA-31 | ✅ | LCP 0.4-2.2 s on production (single outliers 4.0-4.4 s on one run under heavy local load). |
| QA-32 | ✅ | Max CLS 0.039 (`/rooms/join`). |
| QA-33 | ⚠️ | Monaco only on the problem page (5.1 MB uncompressed JS there); other pages 0.8-0.9 MB uncompressed. No baseline yet. |
| QA-34 | ✅ | axe 0 serious/critical at 390 and 1440 on every audited page, logged out and logged in. |
| QA-35 | ⚠️ | Covered by e2e (landing reduced motion); not re-checked by hand. |
| QA-36 | ⚠️ | Titles unique and descriptions present; `og:title` / `og:description` fall back to the site defaults on most pages. SEO task. |
| QA-37 | ❌ | No `og:image`, no canonical link. SEO task. |
| QA-38 | ✅ | `robots.txt` (private paths disallowed) and `sitemap.xml` on the production host; draft lessons `noindex`. |
