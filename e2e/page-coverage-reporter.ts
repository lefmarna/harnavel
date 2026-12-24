import path from "node:path";

import type { FullResult, Reporter, TestCase, TestResult } from "@playwright/test/reporter";

import { EXCLUDED_PAGES, INERTIA_PAGE_ANNOTATION, listInertiaPages } from "./page-coverage";

const PAGES_DIR = path.resolve(import.meta.dirname, "../resources/js/pages");

// 手元で絞り込んだ実行では、表示しない画面があって当然なので確かめない。
const isPartialRun =
  !process.env.CI &&
  process.argv.slice(2).some((arg) => arg !== "test" && !arg.startsWith("--project="));

export default class PageCoverageReporter implements Reporter {
  private readonly visitedPages = new Set<string | undefined>();

  onTestEnd(_test: TestCase, result: TestResult): void {
    for (const { type, description } of result.annotations) {
      if (type === INERTIA_PAGE_ANNOTATION) {
        this.visitedPages.add(description);
      }
    }
  }

  onEnd(result: FullResult): Promise<{ status: "failed" } | undefined> {
    const uncovered = listInertiaPages(PAGES_DIR).filter(
      (page) => !this.visitedPages.has(page) && !Object.hasOwn(EXCLUDED_PAGES, page),
    );

    if (isPartialRun || result.status !== "passed" || uncovered.length === 0) {
      return Promise.resolve(undefined);
    }

    process.stderr.write(
      `\nE2E で一度も表示されなかった Inertia 画面があります:\n${uncovered.map((page) => `  - ${page}`).join("\n")}\n` +
        "E2E テストを追加するか、表示できない理由を添えて e2e/page-coverage.ts の EXCLUDED_PAGES に登録してください。\n",
    );

    return Promise.resolve({ status: "failed" });
  }
}
