import { createUser } from "../support/artisan";
import { PROTECTED_PATH } from "../support/auth";
import { expect, test } from "../support/fixtures";

test("メール未認証のユーザーは認証案内画面で認証メールを再送し、ログアウトできる", async ({
  page,
}) => {
  const user = createUser({ verified: false });

  await page.goto("/login");
  await page.locator('input[name="email"]').fill(user.email);
  await page.locator('input[name="password"]').fill(user.password);
  await page.locator('[data-test="login-button"]').click();
  await expect(page).not.toHaveURL(/\/login$/);

  await page.goto("/email/verify");
  await expect(page).toHaveURL(/\/email\/verify$/);

  await page.getByRole("button", { name: "認証メールを再送する" }).click();
  await expect(
    page.getByText("登録時に入力したメールアドレス宛に、新しい認証リンクを送信しました。"),
  ).toBeVisible();

  await page.getByRole("button", { name: "ログアウト" }).click();
  await expect(page).not.toHaveURL(/\/email\/verify$/);

  await page.goto(PROTECTED_PATH);
  await expect(page).toHaveURL(/\/login$/);
});
