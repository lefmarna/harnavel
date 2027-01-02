import { expect, test } from "../support/fixtures";

test("強制カラーモードでも、キーボードで移動した先が枠で分かる", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/login");
  const password = page.locator('input[name="password"]');
  const submit = page.locator('[data-test="login-button"]');

  await password.focus();
  await expect(password).not.toHaveCSS("outline-style", "none");
  await expect(submit).toHaveCSS("outline-style", "none");

  await submit.focus();
  await expect(submit).not.toHaveCSS("outline-style", "none");
  await expect(password).toHaveCSS("outline-style", "none");
});
