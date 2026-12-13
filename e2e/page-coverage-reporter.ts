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
  coverageSkipReason,
  findUncoveredPages,
  hasTestFilterArg,
  INERTIA_PAGE_ANNOTATION,
  listInertiaPages,
  listSpecFiles,
} from "./page-coverage";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const PAGES_DIR = path.join(REPO_ROOT, "resources/js/pages");
const TEST_DIR = path.join(REPO_ROOT, "e2e/tests");

class PageCoverageReporter implements Reporter {
  private hasShard = false;
  private hasTestFilter = false;
  private executedSpecFiles = new Set<string>();
  private scheduledTestIds = new Set<string>();
  private readonly completedTestIds = new Set<string>();
  private readonly visitedPages = new Set<string>();

  onBegin(config: FullConfig, suite: Suite): void {
    this.hasShard = config.shard !== null;
    const hasConfigGrep = config.projects.some((project) => {
      const greps = Array.isArray(project.grep) ? project.grep : [project.grep];
      const hasCustomGrep = greps.some(
        (pattern) => pattern.source !== ".*" || pattern.flags !== "",
      );

      return hasCustomGrep || project.grepInvert !== null;
    });
    this.hasTestFilter = hasConfigGrep || hasTestFilterArg(process.argv);

    const tests = suite.allTests();
    this.executedSpecFiles = new Set(tests.map((testCase) => path.resolve(testCase.location.file)));
    this.scheduledTestIds = new Set(tests.map((testCase) => testCase.id));
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    this.completedTestIds.add(test.id);

    for (const annotation of result.annotations) {
      if (annotation.type === INERTIA_PAGE_ANNOTATION && annotation.description) {
        this.visitedPages.add(annotation.description);
      }
    }
  }

  onEnd(result: FullResult): Promise<{ status: "failed" } | undefined> {
    if (result.status !== "passed") {
      return Promise.resolve(undefined);
    }

    let completedTests = 0;
    for (const id of this.scheduledTestIds) {
      if (this.completedTestIds.has(id)) {
        completedTests += 1;
      }
    }

    const skipReason = coverageSkipReason({
      hasShard: this.hasShard,
      hasTestFilter: this.hasTestFilter,
      allSpecFiles: listSpecFiles(TEST_DIR),
      executedSpecFiles: this.executedSpecFiles,
      scheduledTests: this.scheduledTestIds.size,
      completedTests,
    });

    if (skipReason !== null) {
      process.stderr.write(`\n${skipReason}\n`);

      return Promise.resolve(undefined);
    }

    const uncovered = findUncoveredPages(listInertiaPages(PAGES_DIR), this.visitedPages);

    if (uncovered.length === 0) {
      return Promise.resolve(undefined);
    }

    const list = uncovered.map((page) => `  - ${page}`).join("\n");
    process.stderr.write(
      `\nE2E で一度も表示されなかった Inertia 画面があります:\n${list}\n` +
        "E2E テストを追加するか、表示できない理由を添えて e2e/page-coverage.ts の EXCLUDED_PAGES に登録してください。\n",
    );

    return Promise.resolve({ status: "failed" });
  }
}

export default PageCoverageReporter;
