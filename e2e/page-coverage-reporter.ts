import fs from "node:fs";
import path from "node:path";

import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
} from "@playwright/test/reporter";

import {
  EXCLUDED_PAGES,
  INERTIA_PAGE_ANNOTATION,
  isPartialRun,
  listInertiaPages,
} from "./page-coverage";

const PAGES_DIR = path.resolve(import.meta.dirname, "../resources/js/pages");
const TEST_DIR = path.resolve(import.meta.dirname, "tests");

export default class PageCoverageReporter implements Reporter {
  private isPartial = false;
  private readonly visitedPages = new Set<string | undefined>();

  onBegin({ shard }: FullConfig, suite: Suite): void {
    this.isPartial = isPartialRun({
      shard,
      argv: process.argv,
      allSpecs: fs.globSync("**/*.spec.ts", { cwd: TEST_DIR }),
      loadedSpecs: new Set(
        suite.allTests().map((test) => path.relative(TEST_DIR, test.location.file)),
      ),
    });
  }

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

    if (result.status !== "passed" || uncovered.length === 0) {
      return Promise.resolve(undefined);
    }

    if (this.isPartial) {
      process.stderr.write("\n一部のテストだけを実行したため、画面網羅の検査を省略しました。\n");

      return Promise.resolve(undefined);
    }

    process.stderr.write(
      `\nE2E で一度も表示されなかった Inertia 画面があります:\n${uncovered.map((page) => `  - ${page}`).join("\n")}\n` +
        "E2E テストを追加するか、表示できない理由を添えて e2e/page-coverage.ts の EXCLUDED_PAGES に登録してください。\n",
    );

    return Promise.resolve({ status: "failed" });
  }
}
