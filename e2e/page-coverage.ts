import fs from "node:fs";
import path from "node:path";

export const INERTIA_PAGE_ANNOTATION = "inertia-page";

// E2E で到達できない画面だけ理由を添えて除外する。
export const EXCLUDED_PAGES: Readonly<Record<string, string>> = {
  "errors/server-error": "500 応答はデバッグ無効かつ未捕捉例外が要るため、Feature テストで検証する",
};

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

export function findUncoveredPages(
  allPages: readonly string[],
  visitedPages: ReadonlySet<string>,
  excludedPages: Readonly<Record<string, string>> = EXCLUDED_PAGES,
): string[] {
  return allPages
    .filter((page) => !visitedPages.has(page) && !Object.hasOwn(excludedPages, page))
    .toSorted();
}

const NON_FULL_RUN_PREFIXES = [
  "-g",
  "-G",
  "--grep",
  "--grep-invert",
  "--only-changed",
  "--shard",
  "--test-list",
  "--test-list-invert",
];
const NON_FULL_RUN_EXACT = new Set(["--last-failed", "--list", "--ui", ...NON_FULL_RUN_PREFIXES]);

// playwright test で別トークンとして値を取るオプション。位置引数（[test-filter...]）と区別する。
const OPTIONS_WITH_REQUIRED_VALUE = new Set([
  "--add-reporter",
  "--browser",
  "-c",
  "--config",
  "--global-timeout",
  "--last-failed-file",
  "--max-failures",
  "--output",
  "--repeat-each",
  "--reporter",
  "--retries",
  "--run-agents",
  "--timeout",
  "--trace",
  "--tsconfig",
  "--ui-host",
  "--ui-port",
  "--update-source-method",
  "-j",
  "--workers",
]);

const OPTIONAL_VALUE_CHOICES: Readonly<Record<string, ReadonlySet<string>>> = {
  "--debug": new Set(["inspector", "cli"]),
  "-u": new Set(["all", "changed", "missing", "none", "default"]),
  "--update-snapshots": new Set(["all", "changed", "missing", "none", "default"]),
};

function testSubcommandArgs(argv: readonly string[]): readonly string[] {
  const cliArgs = argv.slice(2);
  const testIndex = cliArgs.indexOf("test");

  return testIndex === -1 ? cliArgs : cliArgs.slice(testIndex + 1);
}

function hasPartialRunCliArg(
  argv: readonly string[],
  projectNames: ReadonlySet<string> = new Set(),
): boolean {
  const args = testSubcommandArgs(argv);

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index]!;

    if (arg === "--") {
      return index + 1 < args.length;
    }

    if (
      NON_FULL_RUN_EXACT.has(arg) ||
      NON_FULL_RUN_PREFIXES.some((prefix) => arg.startsWith(`${prefix}=`))
    ) {
      return true;
    }

    if (arg === "--project") {
      if (index + 1 < args.length && !args[index + 1]!.startsWith("-")) {
        index += 1;
        while (index + 1 < args.length && projectNames.has(args[index + 1]!)) {
          index += 1;
        }
      }
      continue;
    }

    if (OPTIONS_WITH_REQUIRED_VALUE.has(arg)) {
      index += 1;
      continue;
    }

    const choices = OPTIONAL_VALUE_CHOICES[arg];
    if (choices && index + 1 < args.length && choices.has(args[index + 1]!)) {
      index += 1;
      continue;
    }

    if (arg === "--shuffle" && index + 1 < args.length && /^\d+$/.test(args[index + 1]!)) {
      index += 1;
      continue;
    }

    if (!arg.startsWith("-")) {
      return true;
    }
  }

  return false;
}

export type InspectableSuite = {
  _only?: boolean;
  suites: readonly InspectableSuite[];
  tests: readonly object[];
};

const isOnlyMarked = (item: object): boolean =>
  "_only" in item && (item as { _only?: unknown })._only === true;

export function hasFocusedOnly(suite: InspectableSuite): boolean {
  if (isOnlyMarked(suite)) {
    return true;
  }

  if (suite.tests.some(isOnlyMarked)) {
    return true;
  }

  return suite.suites.some((child) => hasFocusedOnly(child));
}

export function isFullSpecRun(options: {
  hasShard: boolean;
  hasGrep: boolean;
  hasOnly?: boolean;
  argv: readonly string[];
  projectNames?: ReadonlySet<string>;
}): boolean {
  if (options.hasShard || options.hasGrep || options.hasOnly === true) {
    return false;
  }

  return !hasPartialRunCliArg(options.argv, options.projectNames);
}
