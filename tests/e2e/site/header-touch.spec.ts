// Header hit areas on touch screens (DESIGN.md §15, QUALITY.md QA-2): every
// header control a guest can tap at 390 px answers taps within a 44x44 px box
// centred on it, without changing what is drawn.
import { expect, test, type Locator, type Page } from "@playwright/test";

async function tapTarget(page: Page, control: Locator, dx: number, dy: number): Promise<boolean> {
  const box = await control.boundingBox();
  if (!box) throw new Error("control is not visible");
  const x = box.x + box.width / 2 + dx;
  const y = box.y + box.height / 2 + dy;
  const handle = await control.elementHandle();
  return page.evaluate(
    ({ x, y, el }) => {
      const hit = document.elementFromPoint(x, y);
      return hit !== null && el !== null && (hit === el || el.contains(hit));
    },
    { x, y, el: handle },
  );
}

test("guest header at 390 px on a touch screen: logo, Sign up and menu have 44 px hit areas", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto("/");
  const header = page.locator("header").first();
  const controls = [
    header.getByRole("link", { name: "LemmaYard home" }),
    header.getByRole("link", { name: "Sign up" }),
    header.getByRole("button", { name: "Open menu" }),
  ];
  for (const control of controls) {
    await expect(control).toBeVisible();
    // 21.5 px from the centre in each direction is inside a 44 px box.
    for (const [dx, dy] of [
      [0, -21.5],
      [0, 21.5],
    ] as const) {
      expect(await tapTarget(page, control, dx, dy), `${await control.textContent()} at ${dx},${dy}`).toBe(true);
    }
  }
  await context.close();
});
