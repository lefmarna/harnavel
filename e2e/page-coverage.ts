import fs from "node:fs";
import path from "node:path";

export const INERTIA_PAGE_ANNOTATION = "inertia-page";

// E2E で到達できない画面だけ理由を添えて除外する。
export const EXCLUDED_PAGES: Readonly<Record<string, string>> = {
  "errors/server-error": "500 応答はデバッグ無効かつ未捕捉例外が要るため、Feature テストで検証する",
};

const SPEC_FILE_PATTERN = /\.spec\.[cm]?[jt]sx?$/;

function walkFiles(
  dir: string,
  predicate: (entryName: string) => boolean,
  skipDirectory: (entryName: string) => boolean = () => false,
): string[] {
  const results: string[] = [];

  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      if (!skipDirectory(entry.name)) {
        results.push(...walkFiles(fullPath, predicate, skipDirectory));
      }
    } else if (entry.isFile() && predicate(entry.name)) {
      results.push(fullPath);
    }
  }

  return results;
}

export function listInertiaPages(pagesDir: string): string[] {
  return walkFiles(
    pagesDir,
    // _ 始まりのディレクトリ・ファイルはページ配下の補助部品として扱う。
    (name) => !name.startsWith("_") && name.endsWith(".tsx") && !name.endsWith(".test.tsx"),
    (dirName) => dirName.startsWith("_"),
  )
    .map((filePath) =>
      path.relative(pagesDir, filePath).slice(0, -".tsx".length).split(path.sep).join("/"),
    )
    .toSorted();
}

export function listSpecFiles(testDir: string): string[] {
  return walkFiles(testDir, (name) => SPEC_FILE_PATTERN.test(name))
    .map((filePath) => path.resolve(filePath))
    .toSorted();
}

export function findUncoveredPages(
  allPages: readonly string[],
  visitedPages: ReadonlySet<string>,
  excludedPages: Readonly<Record<string, string>> = EXCLUDED_PAGES,
): string[] {
  return allPages
    .filter((page) => !visitedPages.has(page) && !Object.hasOwn(excludedPages, page))
    .toSorted();
}

const TEST_FILTER_PREFIXES = [
  "-g",
  "-G",
  "--grep",
  "--grep-invert",
  "--test-list",
  "--test-list-invert",
];
const TEST_FILTER_EXACT = new Set(TEST_FILTER_PREFIXES);

export function hasTestFilterArg(argv: readonly string[]): boolean {
  return argv.some(
    (arg) =>
      TEST_FILTER_EXACT.has(arg) ||
      TEST_FILTER_PREFIXES.some((prefix) => arg.startsWith(`${prefix}=`)),
  );
}

export function coverageSkipReason(options: {
  hasShard: boolean;
  hasTestFilter: boolean;
  allSpecFiles: readonly string[];
  executedSpecFiles: ReadonlySet<string>;
  scheduledTests: number;
  completedTests: number;
}): string | null {
  if (options.hasShard) {
    return "画面網羅の検査を省略しました（shard による分割実行のため）";
  }

  if (options.hasTestFilter) {
    return "画面網羅の検査を省略しました（grep / test-list による絞り込み実行のため）";
  }

  if (options.allSpecFiles.length === 0) {
    return "画面網羅の検査を省略しました（e2e/tests に spec ファイルがないため）";
  }

  const missingSpecs = options.allSpecFiles.filter((file) => !options.executedSpecFiles.has(file));

  if (missingSpecs.length > 0) {
    if (missingSpecs.length <= 3) {
      const names = missingSpecs.map((file) => path.basename(file)).join(", ");

      return `画面網羅の検査を省略しました（未実行の spec: ${names}）`;
    }

    const executedCount = options.allSpecFiles.length - missingSpecs.length;

    return `画面網羅の検査を省略しました（全 ${options.allSpecFiles.length} 件中 ${executedCount} 件の spec のみ対象のため）`;
  }

  if (options.scheduledTests === 0 || options.completedTests < options.scheduledTests) {
    return "画面網羅の検査を省略しました（すべてのテストが実行完了していないため）";
  }

  return null;
}
