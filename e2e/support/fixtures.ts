import { expect, test as base } from "@playwright/test";

import { INERTIA_PAGE_ANNOTATION } from "../page-coverage";

type PageErrorFixtures = {
  pageErrors: void;
  inertiaPages: void;
};

const formatPageError = (error: Error): string =>
  error.stack?.trim() || `${error.name}: ${error.message}`;

export const test = base.extend<PageErrorFixtures>({
  pageErrors: [
    async ({ page }, use) => {
      const pageErrors: Error[] = [];
      const collectPageError = (error: Error): void => {
        pageErrors.push(error);
      };

      // CSP に止められたスクリプトは例外にならない。デバッグ時は報告だけのポリシーなので、
      // 強制と報告の両方で起きる securitypolicyviolation を拾う。
      const cspViolations: string[] = [];
      await page.exposeFunction("__recordCspViolation", (violation: string): void => {
        cspViolations.push(violation);
      });
      await page.addInitScript(() => {
        document.addEventListener("securitypolicyviolation", (event) => {
          const record = (
            window as unknown as { __recordCspViolation: (violation: string) => Promise<void> }
          ).__recordCspViolation;
          void record(`${event.effectiveDirective} ${event.blockedURI}`);
        });
      });

      page.on("pageerror", collectPageError);

      await use();

      page.off("pageerror", collectPageError);

      expect(pageErrors.map(formatPageError)).toEqual([]);
      expect(cspViolations).toEqual([]);
    },
    { auto: true },
  ],
  inertiaPages: [
    async ({ page }, use, testInfo) => {
      const visited = new Set<string>();
      await page.exposeFunction("__recordInertiaPage", (component: unknown): void => {
        if (typeof component === "string" && component !== "") {
          visited.add(component);
        }
      });
      // 先読み（prefetch）の応答だけでは到達済みにせず、実際に画面を表示した遷移だけを記録する。
      // inertia:navigate は replace: true の遷移では発火しないため inertia:success も併せて拾う。
      await page.addInitScript(() => {
        const record = (event: Event): void => {
          const detail = (event as CustomEvent<{ page?: { component?: unknown } }>).detail;
          const component = detail?.page?.component;

          if (typeof component === "string" && component !== "") {
            void (
              window as unknown as { __recordInertiaPage: (name: string) => Promise<void> }
            ).__recordInertiaPage(component);
          }
        };

        document.addEventListener("inertia:navigate", record);
        document.addEventListener("inertia:success", record);
      });

      await use();

      // 直前の遷移で発火した __recordInertiaPage の完了を待つ。
      await page.evaluate(() => undefined).catch(() => undefined);

      for (const component of visited) {
        testInfo.annotations.push({ type: INERTIA_PAGE_ANNOTATION, description: component });
      }
    },
    { auto: true },
  ],
});

export { expect };
