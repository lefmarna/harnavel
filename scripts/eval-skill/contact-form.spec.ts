import { expect, test } from "@playwright/test";

test("画面に入力した内容を、問い合わせとして送る", async ({ page }) => {
  const input = { name: "Taro", email: "taro@example.com", message: "hello" };
  const field = (name: string) => page.locator(`[name="${name}"], #${name}`).first();

  await page.goto("/contact");
  for (const [name, value] of Object.entries(input)) await field(name).fill(value);

  const sending = page.waitForRequest(
    (request) => request.method() === "POST" && new URL(request.url()).pathname === "/contact",
  );
  await field("email").press("Enter");

  expect((await sending).postDataJSON()).toMatchObject(input);
});
