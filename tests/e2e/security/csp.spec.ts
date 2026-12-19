// WP-3: security headers on real responses, and a walk through the app's
// main pages that fails on any Content-Security-Policy violation
// (`securitypolicyviolation` events in the page and CSP/Permissions-Policy
// errors in the console). Needs no judge: fixtures are created through the
// API. Users are *@example.test (delete them from a dev DB with
// `delete from users where email like '%@example.test'`).
import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "correct-horse-battery";

const EXPECTED = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "cross-origin-opener-policy": "same-origin",
};

test("responses carry the security headers", async ({ request }) => {
  for (const path of ["/", "/login", "/problems", "/learn", "/rooms/join", "/api/health", "/does-not-exist"]) {
    const res = await request.get(path, { maxRedirects: 0 });
    const h = res.headers();
    expect(h, path).toMatchObject(EXPECTED);
    expect(h["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(h["content-security-policy"], path).toContain("script-src 'self' 'unsafe-inline'");
    expect(h["permissions-policy"], path).toContain("camera=()");
    expect(h["referrer-policy"], path).toBe(path === "/rooms/join" ? "no-referrer" : "strict-origin-when-cross-origin");
  }
});

type Collected = { violations: string[] };

/** Records CSP violations from the page and CSP / Permissions-Policy console errors. */
async function watch(page: Page): Promise<Collected> {
  const collected: Collected = { violations: [] };
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => {
      const w = window as unknown as { __csp?: string[] };
      (w.__csp ??= []).push(`${e.effectiveDirective} blocked ${e.blockedURI || "(inline)"} at ${e.sourceFile}:${e.lineNumber}`);
    });
  });
  page.on("console", (msg) => {
    const text = msg.text();
    if (/Content Security Policy|Content-Security-Policy|Permissions-Policy|Refused to/i.test(text)) {
      collected.violations.push(`console ${msg.type()}: ${text}`);
    }
  });
  return collected;
}

async function visit(page: Page, collected: Collected, path: string, ready?: (page: Page) => Promise<void>) {
  const res = await page.goto(path);
  expect(res, path).not.toBeNull();
  await page.waitForLoadState("networkidle");
  if (ready) await ready(page);
  const events = await page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);
  collected.violations.push(...events.map((e) => `${path}: ${e}`));
}

test("main pages raise no CSP violation", async ({ browser, baseURL }) => {
  test.setTimeout(360_000);
  const username = `csp_${Date.now().toString(36).slice(-6)}`;
  const context = await browser.newContext();
  await context.grantPermissions(["notifications"]);
  const page = await context.newPage();
  const collected = await watch(page);
  const api = context.request;
  const headers = { Origin: baseURL! };

  // Signed out.
  await visit(page, collected, "/");
  await visit(page, collected, "/login");
  await visit(page, collected, "/register");
  await visit(page, collected, "/does-not-exist");
  await visit(page, collected, "/notices");
  // rooms-v2 §21 (AC-V2-FP-6): the guest rooms explainer.
  await visit(page, collected, "/rooms");
  await visit(page, collected, "/login?error=google_email_exists");
  // Sign in with Google (docs/specs/google-sign-in.md, AC-GSI-14): the button is a
  // plain link, so the round trip through the harness's fake issuer and back
  // via the callback's redirects needs no CSP change.
  await visit(page, collected, "/login?next=/learn", async (p) => {
    await p.getByRole("link", { name: "Continue with Google" }).click();
    await p.getByLabel("Subject").fill(`csp-${username}`);
    await p.getByLabel("Email", { exact: true }).fill(`google_${username}@example.test`);
    await p.getByRole("button", { name: "Allow" }).click();
    await expect(p).toHaveURL(/\/learn$/);
    await p.waitForLoadState("networkidle");
  });

  const reg = await api.post("/api/auth/register", {
    data: { email: `${username}@example.test`, username, password: PASSWORD },
    headers,
  });
  expect(reg.status()).toBe(201);

  await visit(page, collected, "/problems");
  // Monaco: editor, its worker and typing.
  const workers: string[] = [];
  page.on("worker", (w) => workers.push(w.url()));
  await visit(page, collected, "/problems/two-sum", async (p) => {
    const lines = p.locator('[data-testid="code-editor"] .monaco-editor .view-lines');
    await expect(lines).toBeVisible({ timeout: 60_000 });
    await lines.click();
    await p.keyboard.type("x = 1  # csp check");
    await expect(lines).toContainText("csp check");
    // Word-based suggestions run in the editor worker.
    await expect.poll(() => workers.length, { timeout: 15_000 }).toBeGreaterThan(0);
  });
  // Community C1 (AC-C-MD-4): Discussion tab with a highlighted code block, the full page, legal, XSS corpus.
  const commented = await api.post("/api/comments", {
    data: { target: "problem:two-sum", body: "CSP check:\n\n```python\nseen = {}\n```", hasSpoiler: false },
    headers,
  });
  expect(commented.status()).toBe(201);
  await visit(page, collected, "/problems/two-sum", async (p) => {
    await p.getByTestId("discussion-tab-trigger").click();
    await expect(p.getByTestId("discussion-tab")).toBeVisible();
    await p.getByRole("tab", { name: "Preview" }).first().click();
  });
  await visit(page, collected, "/problems/two-sum/discuss?sort=new");
  await visit(page, collected, "/legal/content-policy");
  await visit(page, collected, "/dev-fixtures/community-xss");
  await visit(page, collected, "/submissions");
  await visit(page, collected, `/u/${username}`);
  await visit(page, collected, "/learn");
  for (const lesson of ["/learn/arrays", "/learn/linked-lists", "/learn/hash-tables"]) {
    await visit(page, collected, lesson, async (p) => {
      await expect(p.locator("[data-player]").first()).toHaveAttribute("data-hydrated", "true");
    });
  }

  // Rooms: list, room, lobby, live.
  await visit(page, collected, "/rooms");
  const room = await api.post("/api/rooms", { data: { name: "CSP Club" }, headers });
  expect(room.status()).toBe(201);
  const { id: roomId } = (await room.json()) as { id: string };
  await visit(page, collected, `/rooms/${roomId}`);
  await visit(page, collected, `/rooms/${roomId}?tab=members`);
  // Rooms v2: Next-session card (weekly schedule) and the Settings tab.
  const schedule = { weekday: 6, time: "18:00", timeZone: "Europe/Kyiv", presetId: null };
  expect((await api.post(`/api/rooms/${roomId}/schedule`, { data: { schedule }, headers })).status()).toBe(200);
  // LeetCode problems (rooms-external-problems): a list entry in Settings and a LeetCode slot below.
  const bank = await api.post(`/api/rooms/${roomId}/external-problems`, {
    data: { action: "add", url: "https://leetcode.com/problems/two-sum/" },
    headers,
  });
  expect(bank.status()).toBe(201);
  const { entry } = (await bank.json()) as { entry: { id: string } };
  // rooms-v2 §21: the Quick session dialog on the room page.
  await visit(page, collected, `/rooms/${roomId}`, async (p) => {
    await p.getByTestId("quick-session").first().click();
    await expect(p.getByTestId("quick-session-summary")).toBeVisible();
    await p.keyboard.press("Escape");
  });
  await visit(page, collected, `/rooms/${roomId}?tab=settings`);
  // An auto-picked LeetCode slot from the catalog (leetcode-integration) next to the list entry.
  const session = await api.post(`/api/rooms/${roomId}/sessions`, {
    data: { problemCount: 3, durationMin: 30, external: 1, leetcodeAuto: true },
    headers,
  });
  expect(session.status()).toBe(201);
  const { id: sessionId } = (await session.json()) as { id: string };
  const sessionPath = `/rooms/${roomId}/sessions/${sessionId}`;
  const external = await api.post(`${sessionPath.replace("/rooms/", "/api/rooms/")}/external`, {
    data: { action: "add", bankId: entry.id },
    headers,
  });
  expect(external.status()).toBe(200);
  await visit(page, collected, sessionPath);
  const start = await api.post(`/api/rooms/${roomId}/sessions/${sessionId}/start`, { data: {}, headers });
  expect(start.status()).toBe(200);
  await visit(page, collected, sessionPath, async (p) => {
    await expect(p.getByTestId("scoreboard")).toBeVisible({ timeout: 10_000 });
    // The Web Notification API stays usable under Permissions-Policy (headless
    // Chromium reports Notification.permission "denied" even when granted, so
    // ask the Permissions API).
    expect(await p.evaluate(() => typeof Notification)).toBe("function");
    expect(
      await p.evaluate(async () => (await navigator.permissions.query({ name: "notifications" })).state),
    ).toBe("granted");
    await p.waitForTimeout(2500); // a few state polls
  });
  const end = await api.post(`/api/rooms/${roomId}/sessions/${sessionId}/end`, { data: {}, headers });
  expect(end.status()).toBe(200);
  await visit(page, collected, `${sessionPath}/results`);

  // Study plans (PLANS_ENABLED=1 in the e2e harness): list, plan page, edit mode, add-to-plan dialog.
  const plan = await api.post("/api/plans", {
    data: { title: "CSP plan", items: [{ problemSlug: "two-sum" }, { leetcodeUrl: "https://leetcode.com/problems/lru-cache/" }] },
    headers,
  });
  expect(plan.status()).toBe(201);
  const { id: planId } = (await plan.json()) as { id: string };
  await visit(page, collected, "/plans");
  await visit(page, collected, `/plans/${planId}`, async (p) => {
    await p.getByTestId("edit-plan-toggle").click();
    await p.getByTestId("add-problems").click();
    await p.getByRole("dialog").getByLabel("Search by title or number").fill("two");
    await expect(p.getByRole("dialog").getByRole("list", { name: "Search results" })).toBeVisible();
  });
  await visit(page, collected, "/problems/two-sum", async (p) => {
    await p.getByTestId("add-to-plan").click();
    await expect(p.getByRole("dialog").getByRole("radio", { name: /CSP plan/ })).toBeVisible();
  });

  expect(collected.violations).toEqual([]);

  await api.post(`/api/rooms/${roomId}/delete`, { data: { confirmName: "CSP Club" }, headers });
  await context.close();
});
