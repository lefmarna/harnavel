#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, extname, join } from "node:path";

const isAntigravity = process.argv.includes("--format=antigravity");

// 直せない失敗で停止できなくなるのを防ぐ。stop_hook_active は「2回目以降か」しか表さないため、回数は自分で数える。
const MAX_BLOCKS = 3;

// run-pest-locked.sh が、ほかの Pest の実行中に返す終了コード。
const PEST_LOCKED = 75;

// 失敗ごとに付くコードの抜粋と、進捗・罫線・空行。残すと、後ろの失敗が省かれて伝わらない。
const PEST_NOISE = /^\s*(?:(?:➜\s*)?\d+▕.*|[.⨯!]+|─+)?\s*$/;

const OXFMT_EXTS = new Set([
  ".cjs",
  ".css",
  ".cts",
  ".html",
  ".js",
  ".jsx",
  ".json",
  ".jsonc",
  ".md",
  ".mjs",
  ".mts",
  ".toml",
  ".ts",
  ".tsx",
  ".yaml",
  ".yml",
]);
const LINT_EXTS = new Set([".cjs", ".cts", ".js", ".jsx", ".mjs", ".mts", ".ts", ".tsx"]);
const FRONTEND_TOOLCHAIN_FILES = new Set([
  "knip.jsonc",
  "mise.toml",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
]);
const PHP_EXTS = new Set([".php"]);
const TS_EXTS = new Set([".cts", ".mts", ".ts", ".tsx"]);
const MD_EXTS = new Set([".md"]);
const CSS_EXTS = new Set([".css"]);

function emitOk() {
  // Antigravity は {} で停止を許可し、Claude Code / Codex は空出力で許可する。
  if (isAntigravity) {
    console.log(JSON.stringify({}));
  }
}

function emitNotice(systemMessage) {
  // Antigravity には利用者向けの表示欄がない。
  console.log(JSON.stringify(isAntigravity ? {} : { systemMessage }));
}

function emitBlock(reason) {
  console.log(
    JSON.stringify({
      decision: isAntigravity ? "continue" : "block",
      reason,
    }),
  );
}

async function main() {
  const payload = JSON.parse(readFileSync(0, "utf8"));

  const blocksFile = join(tmpdir(), `stop-verify-${payload.session_id ?? payload.conversationId}`);
  const blocks = existsSync(blocksFile) ? Number(readFileSync(blocksFile, "utf8")) : 0;

  const repo = run(["git", "rev-parse", "--show-toplevel"]).stdout.trim();
  const { all, existing } = changedFiles(repo);
  const committed = unmergedFiles(repo);

  // コミット時の検査は Pest を走らせないので、変更をコミットし終えていても、取り込み前ならテストは確かめる。
  if (all.length === 0 && committed.length === 0) {
    rmSync(blocksFile, { force: true });
    emitOk();

    return;
  }

  const isBlade = (file) => file.endsWith(".blade.php");
  // 翻訳・Blade・画面の変更も PHP のテストに影響する。
  const affectsTests = (files) => files.length > byExt(files, MD_EXTS).length;
  const isTypeConfig = (file) => /(^|\/)tsconfig(?:\.[^/]+)?\.json$/.test(file);

  const oxfmtAll = byExt(all, OXFMT_EXTS);
  const oxfmtFiles = byExt(existing, OXFMT_EXTS);
  const lintAll = byExt(all, LINT_EXTS);
  const lintFiles = byExt(existing, LINT_EXTS);
  const phpAll = byExt(all, PHP_EXTS).filter((file) => !isBlade(file));
  const phpExisting = byExt(existing, PHP_EXTS).filter((file) => !isBlade(file));
  const hasTs = byExt(all, TS_EXTS).length > 0;
  const hasMd = byExt(all, MD_EXTS).length > 0;
  const hasJsTsDeletions = lintAll.length > lintFiles.length;
  const hasOxfmtDeletions = oxfmtAll.length > oxfmtFiles.length;
  const hasViteConfigChange = all.includes("vite.config.ts");
  const hasTypeConfigChange = all.some(isTypeConfig);
  const hasFrontendToolchainChange = all.some((file) => FRONTEND_TOOLCHAIN_FILES.has(file));
  const hasCiChange = all.some((file) => /^(\.circleci|\.github|scripts)\//.test(file));
  const hasPhp = phpAll.length > 0;
  const hasPnpm = hasCommand("pnpm");
  const dockerReady = hasCommand("docker") && dockerAppRunning(repo);

  const fixFailures = [];
  let testsSkippedBecause = "";

  if (!hasPnpm && (oxfmtAll.length || hasCiChange)) {
    fixFailures.push({
      title: "Frontend tools",
      output: "pnpm is required to verify these changes.",
    });
  }

  if (!dockerReady && !affectsTests(all) && affectsTests(committed)) {
    testsSkippedBecause = "app コンテナが動いていない";
  }

  if (!dockerReady && affectsTests(all) && blocks === 0) {
    fixFailures.push({
      title: "PHP checks",
      output:
        "The app container is not running, so Pint, Larastan and Pest were skipped. " +
        "Start it with `mise run up` and stop again, or report that PHP checks did not run.",
    });
  }

  if (dockerReady && phpExisting.length) {
    captureFailure(
      [
        "docker",
        "compose",
        "exec",
        "-T",
        "app",
        "vendor/bin/pint",
        "--format=agent",
        ...phpExisting,
      ],
      repo,
      "Pint format",
      fixFailures,
    );
  }

  // 生成物は Git の管理外にあり、古いままだと消えたルートを使う画面の型検査が通ってしまう。
  const regeneratesRoutes = dockerReady && hasPhp && hasPnpm;

  if (regeneratesRoutes) {
    captureFailure(["sh", ".vite-hooks/wayfinder"], repo, "Wayfinder", fixFailures);
  }

  if (lintFiles.length && hasPnpm) {
    // 直せなかったものは、後の lint がまとめて報告する。
    run(
      ["pnpm", "exec", "vp", "lint", "--fix", "--no-error-on-unmatched-pattern", ...lintFiles],
      repo,
    );
  }

  if (oxfmtFiles.length && hasPnpm) {
    captureFailure(
      ["pnpm", "exec", "vp", "fmt", "--no-error-on-unmatched-pattern", ...oxfmtFiles],
      repo,
      "Oxfmt format",
      fixFailures,
    );
  }

  const tasks = [];

  if (
    hasPnpm &&
    (lintAll.length || hasViteConfigChange || hasTypeConfigChange || hasFrontendToolchainChange)
  ) {
    if (
      hasTs ||
      hasJsTsDeletions ||
      hasViteConfigChange ||
      hasTypeConfigChange ||
      hasFrontendToolchainChange
    ) {
      tasks.push(runAsync(["pnpm", "lint:check"], repo, "Frontend lint"));
    } else {
      tasks.push(
        runAsync(
          [
            "pnpm",
            "exec",
            "vp",
            "lint",
            "--type-aware",
            "--no-error-on-unmatched-pattern",
            ...lintFiles,
          ],
          repo,
          "Oxlint",
        ),
      );
    }
  }

  if (hasPnpm && (hasOxfmtDeletions || hasViteConfigChange || hasFrontendToolchainChange)) {
    tasks.push(runAsync(["pnpm", "format:check"], repo, "Frontend format"));
  }

  if (
    hasPnpm &&
    (hasTs || hasTypeConfigChange || hasFrontendToolchainChange || regeneratesRoutes)
  ) {
    tasks.push(runAsync(["pnpm", "types:check"], repo, "Types"));
  }

  if (
    hasPnpm &&
    (lintAll.length || byExt(all, CSS_EXTS).length > 0 || hasFrontendToolchainChange)
  ) {
    tasks.push(runAsync(["pnpm", "unused:check"], repo, "Unused files and dependencies"));
  }

  if (hasPnpm && (lintAll.length || hasFrontendToolchainChange || hasCiChange)) {
    tasks.push(runAsync(["pnpm", "test:unit"], repo, "Unit tests"));
  }

  if (hasMd && hasPnpm) {
    tasks.push(runAsync(["pnpm", "lint:docs"], repo, "Markdown links"));
  }

  // 変更していない呼び出し側のエラーも拾い、結果キャッシュも使えるよう、全体を解析する。
  if (dockerReady && hasPhp) {
    tasks.push(
      runAsync(
        ["docker", "compose", "exec", "-T", "app", "composer", "analyse", "--", "--no-progress"],
        repo,
        "Larastan",
      ),
    );
  }

  if (dockerReady) {
    tasks.push(runPest(repo));
  }

  const results = [...fixFailures, ...(await Promise.all(tasks)).flat()];
  const failures = results.filter(({ status, locked }) => status !== 0 && !locked);

  if (results.some(({ locked }) => locked)) {
    testsSkippedBecause = "ほかの Pest が実行中の";
  }

  if (failures.length === 0) {
    rmSync(blocksFile, { force: true });

    if (testsSkippedBecause) {
      emitNotice(`${testsSkippedBecause}ため、停止前のテストは実行していません。`);
    } else {
      emitOk();
    }

    return;
  }

  const details = failures.map((f) => `\n[${f.title}]\n${trim(f.output)}`);

  if (blocks >= MAX_BLOCKS) {
    rmSync(blocksFile, { force: true });
    emitNotice(["検証に失敗したまま停止しました。", ...details].join("\n"));

    return;
  }

  writeFileSync(blocksFile, String(blocks + 1));
  emitBlock(
    [
      "Verification failed before completion. Fix these issues before completing the task.",
      ...details,
    ].join("\n"),
  );
}

try {
  await main();
} catch (error) {
  if (isAntigravity) {
    const detail = error instanceof Error ? (error.stack ?? error.message) : String(error);
    emitBlock(`stop-verify.mjs crashed. Blocking stop.\n${detail}`);
  } else {
    throw error;
  }
}

function changedFiles(cwd) {
  const tracked = run(["git", "diff", "--name-only", "-z", "HEAD"], cwd);
  const untracked = run(["git", "ls-files", "--others", "--exclude-standard", "-z"], cwd);
  const merged = [...tracked.stdout.split("\0"), ...untracked.stdout.split("\0")];
  const changed = [...new Set(merged)]
    .filter(Boolean)
    .toSorted((left, right) => left.localeCompare(right));
  const present = changed.filter((file) => existsSync(join(cwd, file)));

  return { all: changed, existing: present };
}

function unmergedFiles(cwd) {
  const base = ["origin/develop", "origin/main"].find(
    (ref) => run(["git", "rev-parse", "--verify", "-q", ref], cwd).status === 0,
  );

  return base === undefined
    ? []
    : run(["git", "diff", "--name-only", "-z", `${base}...HEAD`], cwd)
        .stdout.split("\0")
        .filter(Boolean);
}

function byExt(files, extensions) {
  return files.filter((file) => extensions.has(extname(file)));
}

function dockerAppRunning(cwd) {
  const result = run(["docker", "compose", "ps", "--services", "--filter", "status=running"], cwd);

  return result.status === 0 && result.stdout.split("\n").includes("app");
}

function hasCommand(command) {
  return (process.env.PATH ?? "")
    .split(delimiter)
    .some((directory) => existsSync(join(directory, command)));
}

function run(command, cwd) {
  return spawnSync(command[0], command.slice(1), {
    cwd,
    encoding: "utf8",
  });
}

function captureFailure(command, cwd, title, failures) {
  const result = run(command, cwd);

  if (result.status === 0) {
    return;
  }

  const output = `${result.stdout}\n${result.stderr}`.trim();
  failures.push({
    title,
    output: output || `Exited with ${result.status}.`,
  });
}

async function runPest(cwd) {
  const pest = async (title, option) => {
    const result = await runAsync(
      [
        "docker",
        "compose",
        "exec",
        "-T",
        "app",
        "scripts/run-pest-locked.sh",
        "vendor/bin/pest",
        option,
        "--compact",
        "--colors=never",
      ],
      cwd,
      title,
    );

    const output = result.output
      .split("\n")
      .filter((line) => !PEST_NOISE.test(line))
      .join("\n");

    return { ...result, output, locked: result.status === PEST_LOCKED };
  };

  // 規約のテストは、TIA が影響なしとみなす変更でも落ちうる（tests/Pest.php）。DB を使う Pest は同時に走らせられない。
  const conventions = await pest("Convention tests", "--group=conventions");

  return [conventions, await pest("Affected tests", "--tia")];
}

function runAsync(command, cwd, title) {
  return new Promise((resolve) => {
    const child = spawn(command[0], command.slice(1), { cwd });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      resolve({ title, status: null, output: `Failed to spawn: ${error.message}` });
    });
    child.on("close", (status) => {
      const combined = `${stdout}\n${stderr}`.trim() || `Exited with ${status}.`;
      resolve({ title, status, output: combined });
    });
  });
}

function trim(output) {
  const lines = output.split("\n");

  if (lines.length <= 40) {
    return output;
  }

  const file = join(mkdtempSync(join(tmpdir(), "stop-verify-")), "output.txt");
  writeFileSync(file, output);

  return [
    ...lines.slice(0, 40),
    `... truncated ${lines.length - 40} lines. Full output: ${file}`,
  ].join("\n");
}
