// Sign in with Google end to end (docs/specs/google-sign-in.md) against the
// harness's fake issuer (tests/e2e-support/fake-google.ts): the real start and
// callback routes, PKCE, ID-token verification and account rules, in a browser.
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "correct-horse-battery";

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** On the fake Google page: pick the account and allow (or cancel). */
async function chooseAccount(page: Page, account: { sub: string; email: string }, decision: "Allow" | "Cancel" = "Allow") {
  await expect(page.getByRole("heading", { name: "Fake Google: choose an account" })).toBeVisible();
  await page.getByLabel("Subject").fill(account.sub);
  await page.getByLabel("Email", { exact: true }).fill(account.email);
  await page.getByRole("button", { name: decision }).click();
}

async function expectAxeClean(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(bad.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test("a new visitor signs up with Google, then signs in again as the same user", async ({ page, baseURL }) => {
  const id = uid();
  const account = { sub: `sub-${id}`, email: `G.${id}@Example.test` };

  await page.goto("/login?next=/rooms");
  const button = page.getByRole("link", { name: "Continue with Google" });
  await expect(button).toBeVisible();
  await expect(button).toHaveAttribute("href", "/api/auth/google/start?next=%2Frooms");
  await expectAxeClean(page);
  await button.click();
  await chooseAccount(page, account);

  await expect(page).toHaveURL(/\/rooms$/);
  const username = `g_${id}`;
  await expect(page.getByRole("button", { name: new RegExp(`${username}.*account menu`) })).toBeVisible();

  // Log out, then sign in again with the same Google account from /register.
  expect((await page.request.post("/api/auth/logout", { headers: { Origin: baseURL!, "Content-Type": "application/json" } })).status()).toBe(200);
  await page.goto("/register");
  await page.getByRole("link", { name: "Continue with Google" }).click();
  await chooseAccount(page, { ...account, email: `changed.${id}@example.test` });
  await expect(page).toHaveURL(/\/problems$/);
  await expect(page.getByRole("button", { name: new RegExp(`${username}.*account menu`) })).toBeVisible();

  // The account has no password: password login fails like a wrong password.
  const login = await page.request.post("/api/auth/login", {
    data: { email: account.email.toLowerCase(), password: PASSWORD },
    headers: { Origin: baseURL! },
  });
  expect(login.status()).toBe(401);
});

test("an email that already has a password account is not taken over", async ({ page, request, baseURL }) => {
  const id = uid();
  const email = `owner_${id}@example.test`;
  const reg = await request.post("/api/auth/register", {
    data: { email, username: `own_${id}`.slice(0, 20), password: PASSWORD },
    headers: { Origin: baseURL! },
  });
  expect(reg.status()).toBe(201);

  await page.goto("/login");
  await page.getByRole("link", { name: "Continue with Google" }).click();
  await chooseAccount(page, { sub: `sub-${id}`, email: email.toUpperCase() });

  await expect(page).toHaveURL(/\/login\?error=google_email_exists$/);
  await expect(page.getByTestId("google-error")).toHaveText(
    "An account with this email already exists. Log in with your password, then use Continue with Google to link it.",
  );
  await expect(page.getByRole("button", { name: /account menu/ })).toHaveCount(0); // still signed out
  await expectAxeClean(page);
});

test("a signed-in user links Google on their profile and can then sign in with it", async ({ page, baseURL }) => {
  const id = uid();
  const username = `lnk_${id}`.slice(0, 20);
  const email = `link_${id}@example.test`;
  const reg = await page.request.post("/api/auth/register", {
    data: { email, username, password: PASSWORD },
    headers: { Origin: baseURL! },
  });
  expect(reg.status()).toBe(201);

  await page.goto(`/u/${username}`);
  await page.getByRole("link", { name: "Link Google account" }).click();
  await chooseAccount(page, { sub: `sub-${id}`, email: `personal_${id}@example.test` });

  await expect(page).toHaveURL(new RegExp(`/u/${username}\\?google=linked$`));
  await expect(page.getByTestId("google-link-status")).toHaveText("Google account linked. You can now log in with Google.");
  await expect(page.getByTestId("google-linked")).toBeVisible();
  await expect(page.getByRole("link", { name: "Link Google account" })).toHaveCount(0);
  await expectAxeClean(page);

  await page.request.post("/api/auth/logout", { headers: { Origin: baseURL!, "Content-Type": "application/json" } });
  await page.goto("/login");
  await page.getByRole("link", { name: "Continue with Google" }).click();
  await chooseAccount(page, { sub: `sub-${id}`, email: `personal_${id}@example.test` });
  await expect(page).toHaveURL(/\/problems$/);
  await expect(page.getByRole("button", { name: new RegExp(`${username}.*account menu`) })).toBeVisible();
});

test("cancelling at Google shows a friendly message", async ({ page }) => {
  await page.goto("/login?next=/learn");
  await page.getByRole("link", { name: "Continue with Google" }).click();
  await chooseAccount(page, { sub: "sub-cancel", email: "cancel@example.test" }, "Cancel");
  await expect(page).toHaveURL(/\/login\?error=google_cancelled&next=%2Flearn$/);
  await expect(page.getByTestId("google-error")).toHaveText("Google sign-in was cancelled.");
});
