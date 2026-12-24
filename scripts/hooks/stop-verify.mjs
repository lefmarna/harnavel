#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const isAntigravity = process.argv.includes("--format=antigravity");

// 直せない失敗で停止できなくなるのを防ぐ。stop_hook_active は「2回目以降か」しか表さないため、回数は自分で数える。
const MAX_BLOCKS = 3;

// run-pest-locked.sh が、ほかの Pest の実行中に返す終了コード。
const PEST_LOCKED = 75;

// 失敗ごとに付くコードの抜粋と、進捗・罫線・空行。残すと、後ろの失敗が省かれて伝わらない。
const PEST_NOISE = /^\s*(?:(?:➜\s*)?\d+▕.*|[.⨯!]+|─+)?\s*$/;

// Antigravity は {} で停止を許可し、利用者向けの表示欄がない。Claude Code / Codex は空出力で許可する。
function allowStop(systemMessage) {
  if (isAntigravity) {
    console.log("{}");
  } else if (systemMessage) {
    console.log(JSON.stringify({ systemMessage }));
  }
}

function blockStop(reason) {
  console.log(JSON.stringify({ decision: isAntigravity ? "continue" : "block", reason }));
}

async function main() {
  const payload = JSON.parse(readFileSync(0, "utf8"));

  const blocksFile = join(tmpdir(), `stop-verify-${payload.session_id ?? payload.conversationId}`);
  const blocks = existsSync(blocksFile) ? Number(readFileSync(blocksFile, "utf8")) : 0;

  const repo = run(["git", "rev-parse", "--show-toplevel"]).stdout.trim();
  const changed = [
    ...gitFiles(["diff", "--name-only", "HEAD"], repo),
    ...gitFiles(["ls-files", "--others", "--exclude-standard"], repo),
  ];
  const committed = unmergedFiles(repo);

  // コミット時の検査は Pest を走らせないので、変更をコミットし終えていても、取り込み前ならテストは確かめる。
  if (changed.length === 0 && committed.length === 0) {
    rmSync(blocksFile, { force: true });
    allowStop();

    return;
  }

  // 翻訳・Blade・画面の変更も PHP のテストに影響するので、文書だけの変更を除いて全部を確かめる。
  const affectsCode = (files) => files.some((file) => !file.endsWith(".md"));
  const dockerReady = run(["docker", "compose", "ps", "--services", "--status=running"], repo)
    .stdout?.split("\n")
    .includes("app");
  const tasks = [];
  let testsSkippedBecause = "";

  if (!dockerReady && affectsCode(changed) && blocks === 0) {
    tasks.push({
      title: "PHP checks",
      output:
        "The app container is not running, so Pint, Larastan and Pest were skipped. " +
        "Start it with `mise run up` and stop again, or report that PHP checks did not run.",
    });
  } else if (!dockerReady && !affectsCode(changed) && affectsCode(committed)) {
    testsSkippedBecause = "app コンテナが動いていない";
  }

  if (changed.length > 0) {
    // 直せなかったものは、後の検査が報告する。ファイルを渡さないと、変更していないファイルまで書き換える。
    const existing = changed.filter((file) => existsSync(join(repo, file)));

    if (existing.length > 0) {
      const target = ["--no-error-on-unmatched-pattern", ...existing];
      run(["pnpm", "exec", "vp", "lint", "--fix", ...target], repo);
      run(["pnpm", "exec", "vp", "fmt", ...target], repo);
    }

    if (dockerReady && changed.some((file) => file.endsWith(".php"))) {
      tasks.push(await runAsync(["mise", "run", "pint"], repo, "Pint"));
      // 生成物は Git の管理外にあり、古いままだと消えたルートを使う画面の型検査が通ってしまう。
      tasks.push(await runAsync(["mise", "run", "wayfinder"], repo, "Wayfinder"));
    }

    const checks = ["format:check", "lint:docs"];

    if (affectsCode(changed)) {
      checks.push("lint:check", "types:check", "unused:check", "test:unit");
      checks.push(...(dockerReady ? ["analyse"] : []));
    }

    tasks.push(...checks.map((check) => runAsync(["pnpm", check], repo, check)));
  }

  if (dockerReady) {
    tasks.push(runPest(repo));
  }

  const results = (await Promise.all(tasks)).flat();
  const failures = results.filter(({ status, locked }) => status !== 0 && !locked);

  if (results.some(({ locked }) => locked)) {
    testsSkippedBecause = "ほかの Pest が実行中の";
  }

  if (failures.length === 0) {
    rmSync(blocksFile, { force: true });
    allowStop(
      testsSkippedBecause && `${testsSkippedBecause}ため、停止前のテストは実行していません。`,
    );

    return;
  }

  const details = failures.map(({ title, output }) => `\n[${title}]\n${trim(output)}`);

  if (blocks >= MAX_BLOCKS) {
    rmSync(blocksFile, { force: true });
    allowStop(["検証に失敗したまま停止しました。", ...details].join("\n"));

    return;
  }

  writeFileSync(blocksFile, String(blocks + 1));
  blockStop(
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
    blockStop(`stop-verify.mjs crashed. Blocking stop.\n${detail}`);
  } else {
    throw error;
  }
}

function gitFiles(command, cwd) {
  return run(["git", ...command, "-z"], cwd)
    .stdout.split("\0")
    .filter(Boolean);
}

function unmergedFiles(cwd) {
  const base = ["origin/develop", "origin/main"].find(
    (ref) => run(["git", "rev-parse", "--verify", "-q", ref], cwd).status === 0,
  );

  return base === undefined ? [] : gitFiles(["diff", "--name-only", `${base}...HEAD`], cwd);
}

function run([command, ...args], cwd) {
  return spawnSync(command, args, { cwd, encoding: "utf8" });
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

function runAsync([command, ...args], cwd, title) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd });
    let output = "";

    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", (error) => {
      resolve({ title, status: null, output: `Failed to spawn: ${error.message}` });
    });
    child.on("close", (status) => {
      resolve({ title, status, output: output.trim() || `Exited with ${status}.` });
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
