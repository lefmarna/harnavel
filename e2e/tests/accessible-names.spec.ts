import { createUser } from "../support/artisan";
import { HOME_URL, login } from "../support/auth";
import { expect, test } from "../support/fixtures";

test("モバイルのログイン後の画面では、パンくずリストとサイドバーを日本語の名前で読み上げる", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, createUser());

  await expect(page.getByRole("navigation", { name: "パンくずリスト", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "サイドバーを開閉", exact: true }).click();
  const sidebar = page.getByRole("dialog", { name: "サイドバー", exact: true });
  await expect(sidebar).toBeVisible();
  await expect(sidebar).toHaveAccessibleDescription("モバイル用のサイドバーを表示します。");
});

test("ログインの送信中は、読み込み中であることを日本語で知らせる", async ({ page }) => {
  const user = createUser();
  await page.goto("/login");
  let releaseLogin = (): void => {};
  const loginReleased = new Promise<void>((resolve) => {
    releaseLogin = resolve;
  });
  await page.route("**/login", async (route) => {
    if (route.request().method() === "POST") {
      await loginReleased;
    }
    await route.continue();
  });

  await page.locator('input[name="email"]').fill(user.email);
  await page.locator('input[name="password"]').fill(user.password);
  await page.locator('[data-test="login-button"]').click();
  await expect(page.getByRole("status", { name: "読み込み中", exact: true })).toBeVisible();

  releaseLogin();
  await expect(page).toHaveURL(HOME_URL);
});
