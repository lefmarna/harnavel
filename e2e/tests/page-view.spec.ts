import { expect, test } from "../support/fixtures";

type PageView = { page_path: string; page_title: string };
type TrackedWindow = Window & {
  pageViews: PageView[];
  gtag: (command: string, name: string, params: PageView) => void;
};

test("画面を移ると、移った先のページ名で閲覧を計測する", async ({ page }) => {
  await page.addInitScript(() => {
    const tracked = window as unknown as TrackedWindow;
    tracked.pageViews = [];
    tracked.gtag = (_command, _name, params) => tracked.pageViews.push(params);
  });
  // E2E の環境では計測が無効なので、画面遷移の応答だけを有効に書き換える。
  await page.route(/\/(login|register)$/, async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    await route.fulfill({
      response,
      body: body.replace('"trackingEnabled":false', '"trackingEnabled":true'),
    });
  });

  await page.goto("/");
  const homeTitle = await page.title();
  await page.click('a[href*="login"]');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page).not.toHaveTitle(homeTitle);
  const loginTitle = await page.title();
  await page.click('a[href*="register"]');
  await expect(page).toHaveURL(/\/register$/);
  await expect(page).not.toHaveTitle(loginTitle);

  expect(await page.evaluate(() => (window as unknown as TrackedWindow).pageViews)).toMatchObject([
    { page_path: "/login", page_title: loginTitle },
    { page_path: "/register", page_title: await page.title() },
  ]);
});
