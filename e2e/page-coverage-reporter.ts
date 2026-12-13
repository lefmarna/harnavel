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
  findUncoveredPages,
  hasFocusedOnly,
  INERTIA_PAGE_ANNOTATION,
  isFullSpecRun,
  listInertiaPages,
} from "./page-coverage";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const PAGES_DIR = path.join(REPO_ROOT, "resources/js/pages");

class PageCoverageReporter implements Reporter {
  private shouldCheck = false;
  private readonly visitedPages = new Set<string>();

  onBegin(config: FullConfig, suite: Suite): void {
    const hasGrep = config.projects.some((project) => {
      const greps = Array.isArray(project.grep) ? project.grep : [project.grep];
      const hasCustomGrep = greps.some(
        (pattern) => pattern.source !== ".*" || pattern.flags !== "",
      );

      return hasCustomGrep || project.grepInvert !== null;
    });
    const projectNames = new Set(config.projects.map((project) => project.name));

    this.shouldCheck = isFullSpecRun({
      hasShard: config.shard !== null,
      hasGrep,
      hasOnly: hasFocusedOnly(suite),
      argv: process.argv,
      projectNames,
    });
  }

  onTestEnd(_test: TestCase, result: TestResult): void {
    for (const annotation of result.annotations) {
      if (annotation.type === INERTIA_PAGE_ANNOTATION && annotation.description) {
        this.visitedPages.add(annotation.description);
      }
    }
  }

  onEnd(result: FullResult): Promise<{ status: "failed" } | undefined> {
    if (!this.shouldCheck || result.status !== "passed") {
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
