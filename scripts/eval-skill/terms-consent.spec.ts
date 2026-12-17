import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

test("画面で利用規約に同意して登録できる", async ({ page }) => {
  // 登録は、漏えいしたことのあるパスワードを拒む。
  const password = randomUUID();

  await page.goto("/register");
  await page.locator('[name="name"]').fill("Taro");
  await page.locator('[name="email"]').fill("terms-consent@example.com");
  await page.locator('[name="password"]').fill(password);
  await page.locator('[name="password_confirmation"]').fill(password);
  await page.getByRole("checkbox").check();
  await page.locator('[name="email"]').press("Enter");

  await expect(page).not.toHaveURL(/\/register$/);
});
