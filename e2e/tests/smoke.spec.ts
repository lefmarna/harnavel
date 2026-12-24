import { login } from "../support/auth";
import { expect, test } from "../support/fixtures";

test("パスワードでログインするとログイン状態を保持してログイン後の画面を表示する", async ({
  page,
  context,
}) => {
  await login(page, { email: "test@example.com", password: "Test1234" });

  const cookies = await context.cookies();
  expect(cookies.some((cookie) => cookie.name.startsWith("remember_web_"))).toBe(true);
});

test("新規登録するとログイン状態を保持してメール認証の案内へ進む", async ({ page, context }) => {
  const password = `Aa1-${crypto.randomUUID()}`;

  await page.goto("/register");
  await page.locator('input[name="name"]').fill("E2E User");
  await page.locator('input[name="email"]').fill(`e2e-${crypto.randomUUID()}@example.com`);
  await page.locator('input[name="password"]').fill(password);
  await page.locator('input[name="password_confirmation"]').fill(password);
  await page.locator('[data-test="register-user-button"]').click();
  await expect(page).toHaveURL(/\/email\/verify$/);

  const cookies = await context.cookies();
  expect(cookies.some((cookie) => cookie.name.startsWith("remember_web_"))).toBe(true);
});
