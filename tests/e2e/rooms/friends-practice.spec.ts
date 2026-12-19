// Practise with friends (docs/specs/rooms-v2.md §21, AC-V2-FP-1..6), the
// owner's core use case: "we practise for 1.5 hours, give us random problems of
// difficulty X; when a friend solves one, everyone sees it immediately".
// Two browser contexts. Rooms are reachable from the header for guests too;
// the owner starts a Quick session (90 min · Medium) from the room page in two
// clicks; the friend joins; the friend's accepted submit (judged by the real
// worker, so @judge) reaches the owner's session screen as a toast, one polite
// status sentence and a highlighted matrix cell. The latency from the verdict
// (submissions.finished_at) to the owner's screen is measured and must stay
// under 3.5 s. Axe 0 serious/critical on the changed pages.
//
// Screenshots (1440 and 390) are written only when ROOMS_SCREENS_DIR is set.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { Pool } from "pg";

import { e2eDatabaseUrl } from "../../e2e-support/db";
import { JUDGE_TAG, requireJudge } from "../../e2e-support/judge";
import { pasteCode, referenceSolution, selectLanguage } from "../../e2e-support/workspace";

const PASSWORD = "correct-horse-battery";
const SCREENS = process.env.ROOMS_SCREENS_DIR;
/** Target ≤ ~3 s (one 1.5 s / 3 s poll after the verdict); a little slack for a loaded CI box. */
const MAX_LATENCY_MS = 3500;

async function register(context: BrowserContext, baseURL: string, username: string) {
  const res = await context.request.post("/api/auth/register", {
    data: { email: `${username}@example.test`, username, password: PASSWORD },
    headers: { Origin: baseURL },
  });
  expect(res.status()).toBe(201);
}

async function expectNoSeriousAxe(page: Page) {
  await page.waitForTimeout(400);
  const { violations } = await new AxeBuilder({ page }).analyze();
  const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
}

async function shot(page: Page, name: string, options: { fullPage?: boolean; locator?: string } = {}) {
  if (!SCREENS) return;
  const width = page.viewportSize()?.width ?? 0;
  const file = `${SCREENS}/${name}-${width}.png`;
  if (options.locator) await page.locator(options.locator).first().screenshot({ path: file });
  else await page.screenshot({ path: file, fullPage: options.fullPage ?? false });
}

async function noHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

test("guests find Rooms: header, landing section and the /rooms intro", async ({ page }) => {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.goto("/");
    if (width === 1440) {
      await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Rooms" })).toBeVisible();
      await shot(page, "nav-guest", { locator: "header" });
    } else {
      await page.getByRole("button", { name: "Open menu" }).click();
      await expect(page.getByRole("navigation", { name: "Mobile" }).getByRole("link", { name: "Rooms" })).toBeVisible();
      await shot(page, "nav-guest-menu");
      await page.keyboard.press("Escape");
    }
    const section = page.getByTestId("landing-friends");
    await section.scrollIntoViewIfNeeded();
    await expect(section.getByRole("heading", { name: "Practise with friends." })).toBeVisible();
    await expect(section.getByTestId("room-steps").getByRole("listitem")).toHaveCount(3);
    await expect(section.getByTestId("landing-rooms-cta")).toHaveAttribute("href", "/register?next=%2Frooms");
    await page.waitForTimeout(700); // scroll reveals settle
    await shot(page, "landing-friends", { locator: '[data-testid="landing-friends"]' });
    await noHorizontalScroll(page);

    await page.goto("/rooms");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Rooms");
    await expect(page.getByTestId("room-steps").getByRole("listitem")).toHaveCount(3);
    await expect(page.getByTestId("rooms-sign-up")).toHaveAttribute("href", "/register?next=%2Frooms");
    await noHorizontalScroll(page);
    await shot(page, "rooms-guest", { fullPage: true });
    await expectNoSeriousAxe(page);
  }
  await page.goto("/");
  await expectNoSeriousAxe(page);
});

test("friends: quick session (90 min · Medium) → friend solves → owner sees it within seconds", { tag: JUDGE_TAG }, async ({ browser, baseURL }) => {
  requireJudge();
  test.setTimeout(240_000);
  const suffix = Date.now().toString(36).slice(-6);
  const ownerName = `qown_${suffix}`;
  const friendName = `qfri_${suffix}`;
  const owner = await browser.newContext();
  const friend = await browser.newContext();
  await register(owner, baseURL!, ownerName);
  await register(friend, baseURL!, friendName);

  // Owner: header Rooms link (mobile too) → empty state with the steps → create a room.
  const po = await owner.newPage();
  await po.setViewportSize({ width: 390, height: 844 });
  await po.goto("/");
  await expect(po.getByTestId("header-rooms-mobile")).toBeVisible();
  await shot(po, "nav-signed-in", { locator: "header" });
  await po.getByTestId("header-rooms-mobile").click();
  await expect(po).toHaveURL(/\/rooms$/);
  await expect(po.getByRole("heading", { name: "No rooms yet" })).toBeVisible();
  await expect(po.getByTestId("room-steps").getByRole("listitem")).toHaveCount(3);
  await noHorizontalScroll(po);
  await shot(po, "rooms-empty", { fullPage: true });
  await expectNoSeriousAxe(po);
  await po.setViewportSize({ width: 1440, height: 900 });
  await shot(po, "rooms-empty", { fullPage: true });
  await expect(po.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Rooms" })).toHaveAttribute("aria-current", "page");

  await po.getByRole("button", { name: "Create a team room" }).first().click();
  await po.getByLabel("Room name").fill("E2E Quick Club");
  await po.getByRole("button", { name: "Create room" }).click();
  await expect(po).toHaveURL(/\/rooms\/[0-9a-f-]{36}\?tab=settings$/);
  const roomPath = new URL(po.url()).pathname;
  await po.getByRole("button", { name: "Create link" }).click();
  const link = await po.getByLabel("Link", { exact: true }).inputValue();

  const pf = await friend.newPage();
  await pf.goto(link);
  await pf.getByRole("button", { name: "Join room" }).click();
  await expect(pf).toHaveURL(new RegExp(`${roomPath}$`));

  // Quick session: two clicks with the defaults; here 90 min (default) and Medium.
  await po.goto(roomPath);
  if (SCREENS) {
    for (const width of [1440, 390]) {
      await po.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await po.getByTestId("quick-session").scrollIntoViewIfNeeded();
      await po.waitForTimeout(400);
      await shot(po, "room-quick-row");
    }
    await po.setViewportSize({ width: 1440, height: 900 });
  }
  await po.getByTestId("quick-session").click();
  const dialog = po.getByRole("dialog", { name: "Quick session" });
  await expect(dialog.getByRole("group", { name: "Duration" }).getByRole("button", { name: "1 h 30 min" })).toHaveAttribute("aria-pressed", "true");
  await dialog.getByRole("group", { name: "Difficulty" }).getByRole("button", { name: "Medium" }).click();
  await expect(dialog.getByTestId("quick-session-summary")).toHaveText("4 random Medium problems · 1 h 30 min");
  await expectNoSeriousAxe(po);
  await shot(po, "quick-session", { locator: '[role="dialog"]' });
  await po.setViewportSize({ width: 390, height: 844 });
  await shot(po, "quick-session");
  await po.setViewportSize({ width: 1440, height: 900 });
  await dialog.getByTestId("quick-session-open").click();
  await expect(po).toHaveURL(/\/sessions\/[0-9a-f-]{36}$/);
  const sessionPath = new URL(po.url()).pathname;
  await expect(po.getByText("4 problems · 90 minutes")).toBeVisible();
  for (const pos of [1, 2, 3, 4]) await expect(po.getByTestId(`slot-${pos}`)).toContainText("Medium");

  // Friend joins the lobby; the owner starts.
  await pf.goto(sessionPath);
  await pf.getByTestId("join-session").click();
  await expect(po.getByTestId("lobby-participants").getByText(friendName)).toBeVisible({ timeout: 10_000 });
  await po.getByTestId("start-session").click();
  await po.getByTestId("confirm-start").click();
  await expect(po.getByTestId("scoreboard")).toBeVisible({ timeout: 10_000 });
  // The lobby polls every 5 s and then re-renders the page as live: allow a loaded machine two polls and a render.
  await expect(pf.getByTestId("scoreboard")).toBeVisible({ timeout: 20_000 });

  // A phone of the owner watches too (the toast sits at the top there).
  // Its own context (window): a second tab of the same window can be hidden, and toasts
  // wait for a hidden tab to become visible again (use-notifications).
  const phone = await browser.newContext({ storageState: await owner.storageState(), viewport: { width: 390, height: 844 } });
  const pm = await phone.newPage();
  await pm.goto(sessionPath);
  await expect(pm.getByRole("tab", { name: "Scoreboard" })).toBeVisible();
  await noHorizontalScroll(pm);

  // Record, in the owner's page, the moment the status sentence appears (no expect-polling delay).
  await po.evaluate((name) => {
    const el = document.querySelector('[data-testid="session-announcer"]')!;
    new MutationObserver(() => {
      const w = window as unknown as { __seenAt?: number };
      if (!w.__seenAt && el.textContent?.startsWith(`${name} solved Problem 1`)) w.__seenAt = Date.now();
    }).observe(el, { childList: true, characterData: true, subtree: true });
  }, friendName);

  // The friend solves Problem 1 from its page; the owner stays on the session screen.
  const p1Href = await pf.getByRole("link", { name: "Open Problem 1" }).getAttribute("href");
  await pf.goto(p1Href!);
  const slug = new URL(p1Href!, "http://x").pathname.split("/").pop()!;
  await selectLanguage(pf, "python");
  await pasteCode(pf, referenceSolution(slug, "python"));
  const [res] = await Promise.all([
    pf.waitForResponse((r) => r.url().endsWith("/submit") && r.request().method() === "POST"),
    pf.getByTestId("submit-button").click(),
  ]);
  expect(res.status()).toBe(202);
  const { id: submissionId } = (await res.json()) as { id: string };

  const sentence = new RegExp(`^${friendName} solved Problem 1 \\(\\d+:\\d\\d\\)`);
  const announcer = po.getByTestId("session-announcer");
  await expect(announcer).toHaveText(sentence, { timeout: 60_000 });
  const seenAt = await po.evaluate(() => (window as unknown as { __seenAt?: number }).__seenAt ?? Date.now());
  await expect(announcer).toHaveAttribute("aria-live", "polite");
  // Toast (visual) on both screens, highlighted cell, and the Activity line. The toasts live
  // about 4 s, so both are checked (and photographed) before anything slower.
  const solvedToast = (p: Page) => p.locator("[data-sonner-toast]").filter({ hasText: `${friendName} solved Problem 1` });
  await expect(solvedToast(po)).toBeVisible();
  await expect(pm.getByTestId("session-announcer")).toHaveText(sentence, { timeout: 10_000 });
  await expect(solvedToast(pm)).toBeVisible();
  const cell = po.getByTestId(`score-row-${friendName}`).locator('[data-position="1"]');
  await expect(cell).toHaveAttribute("data-cell-state", "solved");
  await expect(cell).toHaveAttribute("data-fresh", "true");
  await shot(po, "solve-toast");
  await shot(pm, "solve-toast");
  await expect(po.getByTestId("activity-feed")).toContainText(`${friendName} solved Problem 1`);
  await expect(po.getByTestId("activity-feed")).toHaveAttribute("aria-live", "off");

  // Latency: verdict written (finished_at) → the owner's screen.
  const pool = new Pool({ connectionString: e2eDatabaseUrl() });
  const { rows } = await pool.query<{ finished: Date }>("SELECT finished_at AS finished FROM submissions WHERE id = $1", [submissionId]);
  await pool.end();
  const latency = seenAt - rows[0].finished.getTime();
  test.info().annotations.push({ type: "solve-latency-ms", description: String(latency) });
  console.log(`[friends-practice] verdict → owner's screen: ${latency} ms`);
  expect(latency).toBeLessThan(MAX_LATENCY_MS);

  // The highlight fades after a few seconds (the outline is static under reduced motion).
  await expect(cell).not.toHaveAttribute("data-fresh", "true", { timeout: 8000 });
  await expectNoSeriousAxe(po);

  await expectNoSeriousAxe(pm);
  await phone.close();

  // Clean up.
  await po.getByTestId("end-session").click();
  await po.getByTestId("confirm-end").click();
  await expect(po.getByRole("heading", { name: "Final standings" })).toBeVisible({ timeout: 15_000 });
  await po.goto(`${roomPath}?tab=settings`);
  await po.getByRole("button", { name: "Delete room" }).click();
  await po.getByLabel(/to confirm/).fill("E2E Quick Club");
  await po.getByRole("button", { name: "Delete room" }).last().click();
  await expect(po).toHaveURL(/\/rooms$/);
  await Promise.all([owner.close(), friend.close()]);
});
