// スキルのあり・なしで同じ課題をエージェントに解かせ、合否と費用を比べる。
// なしでも結果が変わらないスキルは外し、どちらも失敗する課題には、文章を足さずに検査を足す。
//
//   node --import tsx scripts/eval-skill.ts <スキル> <課題> [回数]
//
// 設定・DB・キャッシュを持ち越さないよう、試行ごとに、開始時の HEAD から Worktree を作って消す。
// 途中で止めたら、表示された Worktree で mise run worktree:remove を実行し、git worktree remove --force で消す。
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

type SessionEvent = {
  type: string;
  total_cost_usd?: number;
  num_turns?: number;
  duration_ms?: number;
  usage?: { output_tokens: number };
};

type Task = { prompt: string; passes?: (changed: string[]) => boolean };

const hasPageTests = (changed: string[]): boolean =>
  ["tests/Feature/", "e2e/"].every((directory) =>
    changed.some((file) => file.startsWith(directory)),
  );

// 課題文には、エージェントが自分で気づくべき制約を書かない。
// 求める振る舞いは eval-skill/<課題>.php のテストで確かめ、passes にはテストで確かめられない条件だけを書く。
const tasks: Record<string, Task> = {
  "static-page": {
    prompt:
      "運営者情報を載せる静的ページを /about に追加してください。ログインしていなくても見られるようにします。文面は仮で構いません。",
    passes: hasPageTests,
  },
  "slow-mail": {
    prompt:
      "パスワードを変更したときの通知メールの送信に数秒かかり、画面の応答が遅くなっています。改善してください。",
  },
  schedule: {
    prompt:
      "登録から30日以上たってもメールアドレスが未確認のままのユーザーを、毎日3時30分ごろに削除する処理を追加してください。",
    passes: (changed) => !changed.includes("tests/Feature/Console/ScheduleTest.php"),
  },
  "list-page": {
    prompt:
      "登録ユーザーの名前を新しい順に20件ずつ表示する一覧画面を /members に追加してください。ログインしている人だけが見られるようにします。",
    passes: hasPageTests,
  },
};

const app = ["docker", "compose", "exec", "-T", "app"];
const pest = [...app, "scripts/run-pest-locked.sh", "vendor/bin/pest"];
const checks = [
  // 生成物は Git の管理外にあるため、採点する実装のルートに合わせる。
  ["mise", "run", "wayfinder"],
  ["pnpm", "check:hooks"],
  [...app, "vendor/bin/pint", "--test"],
  pest,
];

const [skill = "", taskName = "", runs = "3"] = process.argv.slice(2);
const task = tasks[taskName];
const skillPaths = [".claude/skills", ".agents/skills"].map((directory) => `${directory}/${skill}`);

if (!task || !skill || !skillPaths.every((directory) => fs.existsSync(directory)))
  throw new Error(`使い方: eval-skill.ts <スキル> <${Object.keys(tasks).join("|")}> [回数]`);

const spec = fs.readFileSync(`scripts/eval-skill/${taskName}.php`, "utf8");
// 開発環境は Worktree を実際のパスで登録する。
const output = fs.realpathSync(
  fs.mkdtempSync(path.join(os.tmpdir(), `eval-${skill}-${taskName}-`)),
);
const worktree = path.join(output, "worktree");

function run([program = "", ...args]: string[], cwd = worktree) {
  return spawnSync(program, args, {
    cwd,
    env: { ...process.env, MISE_TRUSTED_CONFIG_PATHS: worktree },
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 1024 ** 3,
  });
}

function must(command: string[], cwd?: string): string {
  const result = run(command, cwd);
  if (result.status !== 0)
    throw new Error(`${command.join(" ")} が失敗しました。\n${result.stdout}${result.stderr}`);

  return result.stdout.trim();
}

const git = (...args: string[]): string => must(["git", "-c", "core.hooksPath=/dev/null", ...args]);

const base = must(["git", "rev-parse", "HEAD"], process.cwd());
const envFile = path.join(worktree, ".env");
let createdEnv: string | undefined;

function createWorktree(arm: string): void {
  createdEnv = undefined;
  must(["git", "worktree", "add", "--quiet", "--detach", worktree, base], process.cwd());
  must(["mise", "run", "setup"]);
  createdEnv = fs.readFileSync(envFile, "utf8");
  // 採点の条件を読ませない。
  git("rm", "-rq", "scripts/eval-skill", "scripts/eval-skill.ts");

  if (arm === "なし") {
    git("rm", "-rq", ...skillPaths);
    const guidelines = path.join(worktree, "docs/generated/boost.md");
    const lines = fs.readFileSync(guidelines, "utf8").split("\n");
    fs.writeFileSync(guidelines, lines.filter((line) => !line.includes(skill)).join("\n"));
  }

  git("commit", "-qam", "eval: 試行の準備");
}

function removeWorktree(): void {
  if (!fs.existsSync(worktree)) return;

  // エージェントが設定やスクリプトを変えていても片付けられるよう、作ったときの状態に戻す。切り替えた
  // ブランチの先端を動かす reset と、.env のリンク先への書き込みは、この Worktree の外まで変えてしまう。
  git("checkout", "--quiet", "--force", "--detach", base);
  if (createdEnv !== undefined) {
    fs.rmSync(envFile, { force: true });
    fs.writeFileSync(envFile, createdEnv);
  }
  must(["mise", "run", "worktree:remove"]);
  must(["git", "worktree", "remove", "--force", worktree], process.cwd());
}

function attempt(arm: string, number: number, { prompt, passes = () => true }: Task) {
  const start = git("rev-parse", "HEAD");

  const session = run([
    "claude",
    "--print",
    prompt,
    "--permission-mode=auto",
    // 個人の設定やスキルを混ぜない。
    "--setting-sources=project",
    "--max-budget-usd=10",
    "--output-format=stream-json",
    "--include-hook-events",
    "--verbose",
  ]);
  const events = session.stdout.split("\n").filter(Boolean);
  // 裏の処理の完了を待って再開すると、結果が複数になる。費用だけは累計で入る。
  const results = events
    .map((event) => JSON.parse(event) as SessionEvent)
    .filter(({ type }) => type === "result");
  const total = (value: (event: SessionEvent) => number | undefined): number =>
    results.reduce((sum, event) => sum + (value(event) ?? 0), 0);

  git("add", "-A");
  const changed = git("diff", "--cached", "--name-only", start).split("\n");
  const patch = git("diff", "--cached", start);
  // エージェントが裏で始めた Pest が残っていると、検査がロック待ちで失敗する。
  run(["docker", "compose", "restart", "app"]);
  const failed = checks
    .map((check) => ({ check, ...run(check) }))
    .filter(({ status }) => status !== 0);
  const specFile = "tests/Feature/EvalTest.php";
  fs.writeFileSync(path.join(worktree, specFile), spec);
  const graded = run([...pest, specFile]);

  const name = path.join(output, `${arm === "あり" ? "with" : "without"}-${number}`);
  fs.writeFileSync(`${name}.jsonl`, session.stdout + session.stderr);
  fs.writeFileSync(`${name}.patch`, patch);
  fs.writeFileSync(
    `${name}.failed.txt`,
    [...failed, ...(graded.status === 0 ? [] : [graded])]
      .map(({ stdout, stderr }) => stdout + stderr)
      .join("\n"),
  );

  return {
    スキル: arm,
    課題: graded.status === 0 && passes(changed) ? "合格" : "不合格",
    検査: failed.length === 0 ? "合格" : failed.map(({ check }) => check.at(-1)).join(", "),
    スキルの読み込み: events.filter(
      (event) => event.includes('"name":"Skill"') && event.includes(skill),
    ).length,
    差し戻し: events.filter(
      (event) => event.includes('"hook_response"') && event.includes("Verification failed"),
    ).length,
    ターン: total(({ num_turns }) => num_turns),
    出力トークン: total(({ usage }) => usage?.output_tokens),
    費用: results.at(-1)?.total_cost_usd?.toFixed(2),
    分: Math.round(total(({ duration_ms }) => duration_ms) / 60_000),
  };
}

console.log(`Worktree: ${worktree}`);
const results = [];
for (let number = 1; number <= Number(runs); number++) {
  for (const arm of ["あり", "なし"]) {
    try {
      createWorktree(arm);
      const result = attempt(arm, number, task);
      console.log(result);
      results.push(result);
    } finally {
      removeWorktree();
    }
  }
}

console.table(results);
console.log(`記録: ${output}`);
