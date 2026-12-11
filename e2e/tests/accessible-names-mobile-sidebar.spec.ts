import { createUser } from "../support/artisan";
import { login } from "../support/auth";
import { expect, test } from "../support/fixtures";

test("モバイルのログイン後の画面では、サイドバーを日本語の名前で読み上げる", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, createUser());

  await page.getByRole("button", { name: "サイドバーを開閉", exact: true }).click();
  const sidebar = page.getByRole("dialog", { name: "サイドバー", exact: true });
  await expect(sidebar).toBeVisible();
  await expect(sidebar).toHaveAccessibleDescription("モバイル用のサイドバーを表示します。");
});
