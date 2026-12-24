import { login, REGISTERED_URL } from "../support/auth";
import { expect, test } from "../support/fixtures";

test("パスワードでログインするとログイン状態を保持してログイン後の画面を表示する", async ({
  page,
  context,
}) => {
  await login(page, { email: "test@example.com", password: "Test1234" });

  const cookies = await context.cookies();
  expect(cookies.some((cookie) => cookie.name.startsWith("remember_web_"))).toBe(true);
});

test("新規登録するとログイン状態を保持して登録後の画面へ進む", async ({ page, context }) => {
  // 登録は漏えいパスワードの照会を最長30秒待ち、応答がなくても通す（TADR-0002）。
  test.setTimeout(60_000);
  const password = `Aa1-${crypto.randomUUID()}`;

  await page.goto("/register");
  await page.locator('input[name="name"]').fill("E2E User");
  await page.locator('input[name="email"]').fill(`e2e-${crypto.randomUUID()}@example.com`);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="password_confirmation"]').fill(password);
  await page.locator('[data-test="register-user-button"]').click();
  await expect(page).toHaveURL(REGISTERED_URL, { timeout: 40_000 });

  const cookies = await context.cookies();
  expect(cookies.some((cookie) => cookie.name.startsWith("remember_web_"))).toBe(true);
});
