import { createUser } from "../support/artisan";
import { expect, test } from "../support/fixtures";

test("ログイン画面からパスワード再設定メールを送信し、ログイン画面へ戻れる", async ({ page }) => {
  const user = createUser();

  await page.goto("/login");
  await page.getByRole("link", { name: "パスワードをお忘れですか？" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);

  await page.getByLabel("メールアドレス").fill(user.email);
  await page.locator('[data-test="email-password-reset-link-button"]').click();

  await expect(
    page.getByText("登録済みのメールアドレスであれば、パスワード再設定メールを送信しました。"),
  ).toBeVisible();

  await page.getByRole("link", { name: "ログイン" }).click();
  await expect(page).toHaveURL(/\/login$/);
});
