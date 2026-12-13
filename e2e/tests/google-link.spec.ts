import { flashSession } from "../support/artisan";
import { expect, test } from "../support/fixtures";

test("Google連携の確認メール送信後は案内画面を表示し、再読み込みでは開けない", async ({
  page,
  context,
}) => {
  // ログイン画面を描画するとパスキー自動入力の非同期通信がフラッシュ値を先に消費し得るため、セッションだけを作る。
  await page.request.get("/login");
  flashSession(await context.cookies(), "google_link_email_sent", true);

  const response = await page.goto("/auth/google/link/confirm");

  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "確認メールを送信しました" })).toBeVisible();

  const reloaded = await page.reload();

  expect(reloaded?.status()).toBe(404);
});

test("無効なGoogle連携リンクからフルページ遷移でログインをやり直せる", async ({ page }) => {
  await page.goto("/auth/google/link/verify/invalid");
  await page.route("**/auth/google", (route) =>
    route.fulfill({ contentType: "text/html", body: "OAuth redirect" }),
  );

  const request = page.waitForRequest(
    (request) => new URL(request.url()).pathname === "/auth/google",
  );
  await page.getByRole("link", { name: "Googleログインをやり直す" }).click();

  expect((await request).isNavigationRequest()).toBe(true);
});
