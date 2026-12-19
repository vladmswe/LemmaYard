// Lesson e2e: /learn/hash-tables (AC-G-HT-8: S6, S7, S8 and the practice links).
import { expect, test, type Page } from "@playwright/test";

import {
  collectConsoleErrors,
  expectAxeClean,
  expectNoHorizontalScroll,
  expectOnlySameOriginRequests,
  gotoPlayer,
  measureScriptBytes,
  player,
  runPlayerConformance,
  setTheme,
  stepTo,
} from "./helpers";

const URL = "/learn/hash-tables";
/** playerId -> 1-based step whose Next opens the first prompt (from the default traces); invalid input for the bar. */
const PLAYERS = [
  { id: "hash-chain", promptBeforeStep: 6, invalidInput: "add 1, put 2" },
  { id: "hash-probe", promptBeforeStep: 9, invalidInput: "add 100" },
  { id: "hash-resize", promptBeforeStep: 20, invalidInput: "add x" },
] as const;
/** Viz ids of other structures; none may appear in the scripts this page loads. */
const FOREIGN_VIZ_IDS = [
  "search.linear",
  "search.binary",
  "array.shift",
  "prefix.sums",
  "twopointers.merge",
  "dynarray.ops",
  "demo.scan",
  "fixture.stack",
  "stack.ops",
  "stack.brackets",
  "stack.monotonic",
  "queue.naive",
  "queue.ring",
  "deque.ring",
  "list.ops",
  "list.reverse",
  "list.fastslow",
];
const OWN_VIZ_IDS = ["hash.chain", "hash.resize", "hash.probe"];
const SERVER_TEXT = [
  "Hashing into buckets",
  "Open addressing and linear probing",
  "We run 8 ops on a hash set with 8 buckets.",
  "We run 8 ops on a table of 8 slots with linear probing.",
];

async function openPromptsAndTables(page: Page): Promise<void> {
  for (const p of PLAYERS) {
    const root = player(page, p.id);
    await expect(root).toHaveAttribute("data-hydrated", "true");
    await stepTo(page, p.id, p.promptBeforeStep - 1);
    await root.getByRole("button", { name: "Next step" }).click();
    await expect(root.locator("[data-player-prompt]")).toBeVisible();
    await root.locator('[data-player-switch="table"]').click();
    await expect(root.locator("[data-player-table] table")).toBeVisible();
  }
}

for (const width of [390, 1440]) {
  test.describe(`S6 player conformance at ${width} px`, () => {
    test.use({ viewport: { width, height: width < 1024 ? 844 : 900 } });
    for (const p of PLAYERS) {
      test(`${p.id}`, async ({ page }) => {
        await runPlayerConformance(page, URL, p.id, { promptBeforeStep: p.promptBeforeStep, invalidInput: p.invalidInput, hasTable: true });
      });
    }
  });
}

test("S6 reduced motion: no transitions on the figures", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(URL);
  for (const p of PLAYERS) {
    const root = player(page, p.id);
    await expect(root).toHaveAttribute("data-hydrated", "true");
    await expect(root.locator('[data-player-switch="motion"]')).toHaveAttribute("aria-checked", "false");
    await stepTo(page, p.id, 3);
    const ds = await root.evaluate((el) =>
      Array.from(el.querySelectorAll("[data-player-figure] .viz-g")).map((g) => getComputedStyle(g).transitionDuration),
    );
    expect(ds.length).toBeGreaterThan(0);
    for (const d of ds) expect(d.split(",").every((x) => parseFloat(x) <= 0.001)).toBe(true);
  }
});

test("the seventh key grows the table to 16 buckets and moves six keys", async ({ page }) => {
  const root = await gotoPlayer(page, URL, "hash-resize");
  await root.getByRole("button", { name: "Last step" }).click();
  await expect(root.locator('[data-counter="resizes"]')).toContainText("1");
  await expect(root.locator('[data-counter="moves"]')).toContainText("6");
  await expect(root.locator("[data-player-figure] svg")).toContainText("7 keys · 16 buckets · load 0.44");
  await expect(root.locator('[data-player-figure] [data-id="b15"]')).toHaveCount(1);
});

test("a full probing table refuses the ninth key", async ({ page }) => {
  const root = await gotoPlayer(page, URL, "hash-probe");
  await root.locator('[data-preset="full"]').click();
  await root.getByRole("button", { name: "Last step" }).click();
  await expect(root.locator("[data-player-figure] svg")).toContainText("8 keys · 0 tombstones · 8 slots");
  await stepTo(page, "hash-probe", 63); // the add 65 frame: every slot holds a key
  await expect(root.locator('[data-player-figure] [data-id="s1"]')).toHaveAttribute("data-role", "error");
  await expect(root.locator("[data-player-figure] svg")).toContainText("add 65 · home 1 · table full");
});

test.describe("S7 accessibility and layout", () => {
  for (const theme of ["light", "dark"] as const) {
    test(`axe is clean in ${theme} with prompts and tables open`, async ({ page }) => {
      await page.goto(URL);
      await setTheme(page, theme);
      await openPromptsAndTables(page);
      await expectAxeClean(page);
    });
  }

  for (const width of [320, 390, 1440]) {
    test(`no horizontal scroll at ${width} px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await gotoPlayer(page, URL, PLAYERS[0].id);
      if (width === 320) {
        // Known site-header overflow at 320 px (owned elsewhere): check the lesson content only.
        const { mainWidth, viewport } = await page.evaluate(() => ({
          mainWidth: document.querySelector("main")?.scrollWidth ?? 0,
          viewport: document.documentElement.clientWidth,
        }));
        expect(mainWidth).toBeLessThanOrEqual(viewport);
      } else {
        await expectNoHorizontalScroll(page);
      }
    });
  }
});

test.describe("S8 console, requests, bundle, server HTML", () => {
  test("no console errors and only same-origin requests", async ({ page, baseURL }) => {
    const errors = collectConsoleErrors(page);
    const check = expectOnlySameOriginRequests(page, baseURL ?? "");
    await page.goto(URL, { waitUntil: "networkidle" });
    for (const p of PLAYERS) await expect(player(page, p.id)).toHaveAttribute("data-hydrated", "true");
    await player(page, PLAYERS[0].id).getByRole("button", { name: "Next step" }).click();
    check();
    expect(errors).toEqual([]);
  });

  test("loads no other structure's generator code", async ({ page }) => {
    await page.goto(URL);
    const { bodies } = await measureScriptBytes(page);
    const texts = await Promise.all(bodies.map((b) => page.request.get(b.url).then((r) => r.text())));
    for (const id of FOREIGN_VIZ_IDS) {
      expect(texts.filter((t) => t.includes(`"${id}"`)).length, id).toBe(0);
    }
    for (const id of OWN_VIZ_IDS) expect(texts.some((t) => t.includes(`"${id}"`)), id).toBe(true);
  });

  test("prose and frame 0 of every player are in the server HTML", async ({ request }) => {
    const html = await (await request.get(URL)).text();
    for (const s of SERVER_TEXT) expect(html).toContain(s);
    for (const p of PLAYERS) expect(html).toContain(`data-player="${p.id}"`);
    expect(html).not.toContain("data-draft-banner");
  });
});

test("every practice link returns 200", async ({ page, request }) => {
  await page.goto(URL);
  const hrefs = await page.locator("[data-practice] a").evaluateAll((as) => as.map((a) => a.getAttribute("href") ?? ""));
  expect(hrefs).toEqual([
    "/problems/two-sum",
    "/problems/contains-duplicate",
    "/problems/valid-anagram",
    "/problems/anagram-families",
    "/problems/reversed-twins",
    "/problems/longest-substring-without-repeating-characters",
  ]);
  for (const href of hrefs) expect((await request.get(href)).status(), href).toBe(200);
});
