import fs from "node:fs";

export const INERTIA_PAGE_ANNOTATION = "inertia-page";

// E2E で到達できない画面だけ理由を添えて除外する。
export const EXCLUDED_PAGES: Readonly<Record<string, string>> = {
  "errors/server-error": "500 応答はデバッグ無効かつ未捕捉例外が要るため、Feature テストで検証する",
};

export function listInertiaPages(pagesDir: string): string[] {
  return (
    fs
      .globSync("**/*.tsx", { cwd: pagesDir })
      // _ 始まりのディレクトリ・ファイルはページ配下の補助部品として扱う。
      .filter((file) => !/(^|\/)_|\.test\.tsx$/.test(file))
      .map((file) => file.slice(0, -".tsx".length))
      .toSorted()
  );
}

// spec の指定や test.only は、読み込まれない spec が出ることで見分ける。
const FILTER_ARG = /^(-[gG]|--(grep|test-list)(-invert)?(=|$)|--list$)/;

export function isPartialRun(run: {
  shard: unknown;
  argv: readonly string[];
  allSpecs: readonly string[];
  loadedSpecs: ReadonlySet<string>;
}): boolean {
  return (
    run.shard !== null ||
    run.argv.some((arg) => FILTER_ARG.test(arg)) ||
    run.allSpecs.some((spec) => !run.loadedSpecs.has(spec))
  );
}
