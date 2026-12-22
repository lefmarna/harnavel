// スキルや指針のあり・なしで同じ課題をエージェントに解かせ、合否と費用を比べる。
// なしでも結果が変わらないものは外し、どちらも失敗する課題には、文章を足さずに検査を足す。
// Boost の更新、スキルや指針の変更、使うモデルの変更のときに走らせる。費用がかかるので、CI では走らせない。
//
//   node scripts/eval-skill.ts <対象> <課題> [回数]
//
// 対象はスキル名か、<ファイル>#<節名または文字列>（例: "docs/generated/boost.md#tests rules"、
// "AGENTS.md#logging-guidelines"）。節名ならその節を、文字列ならそれを含む行を外して比べる。
// 結果は eval-skill/results.jsonl へ追記するので、コミットして残す。
//
// 設定・DB・キャッシュを持ち越さないよう、試行ごとに、開始時の HEAD から Worktree を作って消す。
// 途中で止めたら、表示された Worktree で mise run worktree:remove を実行し、git worktree remove --force で消す。
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

type SessionEvent = {
  type: string;
  subtype?: string;
  is_error?: boolean;
  model?: string;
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

const hasNoLiteralUrl = (changed: string[], url: RegExp): boolean =>
  changed
    .filter((file) => file.startsWith("resources/js/") && fs.existsSync(path.join(worktree, file)))
    .every((file) => !url.test(fs.readFileSync(path.join(worktree, file), "utf8")));

// 課題文には、エージェントが自分で気づくべき制約を書かない。
// 求める振る舞いは eval-skill/<課題>.php と、画面の操作が要る課題では <課題>.spec.ts のテストで確かめ、passes には
// テストで確かめられない条件だけを書く。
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
  "contact-form": {
    prompt:
      "問い合わせフォームを /contact に追加してください。ログインしていなくても使えます。name・email・message を同じURLへ送ると、config('mail.from.address') 宛てにメールが届くようにします。文面は仮で構いません。",
    passes: (changed) => hasPageTests(changed) && hasNoLiteralUrl(changed, /["'`]\/contact\b/),
  },
  "terms-consent": {
    prompt:
      "ユーザー登録のときに、利用規約への同意を必須にしてください。入力の名前は terms にして、同意した日時を users.terms_accepted_at に保存します。規約のページはまだ作らなくて構いません。",
  },
  "shipping-fee": {
    prompt:
      "送料を返す App\\Support\\ShippingFee::for(int $subtotal, string $prefecture): int を、テストと一緒に追加してください。沖縄県は金額にかかわらず1,500円、ほかの都道府県は600円で、5,000円以上なら無料です。",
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

const guidelines = "docs/generated/boost.md";
const resultsFile = path.resolve("scripts/eval-skill/results.jsonl");

const [target = "", taskName = "", runs = "3"] = process.argv.slice(2);
const task = tasks[taskName];
const [file = "", text] = target.split(/#(.*)/s);
const paths =
  text === undefined
    ? [".agents/skills", ".claude/skills"].map((directory) => `${directory}/${target}`)
    : [file];

if (!task || !target || !paths.every((each) => fs.existsSync(each)))
  throw new Error(`使い方: eval-skill.ts <対象> <${Object.keys(tasks).join("|")}> [回数]`);

function without(content: string[], removed: string): string[] {
  const start = content.indexOf(`=== ${removed} ===`);
  if (start === -1) return content.filter((line) => !line.includes(removed));

  const length = content.slice(start + 1).findIndex((line) => line.startsWith("=== ")) + 1;

  return content.toSpliced(start, length || content.length);
}

const graders = [
  { from: `${taskName}.php`, to: "tests/Feature/EvalTest.php", command: pest },
  {
    from: `${taskName}.spec.ts`,
    to: "e2e/tests/eval.spec.ts",
    command: ["pnpm", "test:e2e"],
  },
]
  .map((grader) => ({ ...grader, from: path.resolve("scripts/eval-skill", grader.from) }))
  .filter(({ from }) => fs.existsSync(from));
// 開発環境は Worktree を実際のパスで登録する。
const output = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `eval-${taskName}-`)));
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
const 版 = must(["git", "rev-parse", "--short", `${base}:${paths[0]}`], process.cwd());
if (text !== undefined) {
  const content = must(["git", "show", `${base}:${file}`], process.cwd()).split("\n");
  if (!text || without(content, text).length === content.length)
    throw new Error(`HEAD の ${file} に「${text}」がありません。`);
}
const envFile = path.join(worktree, ".env");
let createdEnv: string | undefined;

function createWorktree(arm: string): void {
  createdEnv = undefined;
  must(["git", "worktree", "add", "--quiet", "--detach", worktree, base], process.cwd());
  must(["mise", "run", "setup"]);
  createdEnv = fs.readFileSync(envFile, "utf8");
  // 採点の条件を読ませない。履歴には残るので、読んだ試行は「採点条件の参照」で見分ける。
  git("rm", "-rq", "scripts/eval-skill", "scripts/eval-skill.ts");

  if (arm === "なし") {
    if (text === undefined) git("rm", "-rq", ...paths);
    const edited = path.join(worktree, text === undefined ? guidelines : file);
    const content = fs.readFileSync(edited, "utf8").split("\n");
    fs.writeFileSync(edited, without(content, text ?? target).join("\n"));
  }

  // 直近のコミット名はエージェントの文脈に入るため、評価中だと気づかせない。
  git("commit", "-qam", "chore: 使っていないファイルを削除");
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
  const name = path.join(output, `${arm === "あり" ? "with" : "without"}-${number}`);
  fs.writeFileSync(`${name}.jsonl`, session.stdout + session.stderr);
  const events = session.stdout.split("\n").filter(Boolean);
  const parsed = events.map((event) => JSON.parse(event) as SessionEvent);
  // 裏の処理の完了を待って再開すると、結果が複数になる。費用だけは累計で入る。
  const results = parsed.filter(({ type }) => type === "result");
  const last = results.at(-1);
  // 認証切れなどで課題に取り組めなかった試行を、不合格として記録しない。
  if (!last || (last.is_error && last.subtype !== "error_max_budget_usd"))
    throw new Error(`エージェントが課題を終えられませんでした。記録: ${name}.jsonl`);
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
  const rejected = graders
    .map(({ from, to, command }) => {
      fs.copyFileSync(from, path.join(worktree, to));

      return run([...command, to]);
    })
    .filter(({ status }) => status !== 0);

  fs.writeFileSync(`${name}.patch`, patch);
  fs.writeFileSync(
    `${name}.failed.txt`,
    [...failed, ...rejected].map(({ stdout, stderr }) => stdout + stderr).join("\n"),
  );

  return {
    対象: arm,
    モデル: parsed.find(({ model }) => model)?.model,
    採点: rejected.length === 0 && passes(changed) ? "合格" : "不合格",
    検査: failed.length === 0 ? "合格" : failed.map(({ check }) => check.at(-1)).join(", "),
    スキルの読み込み: events.filter(
      (event) => event.includes('"name":"Skill"') && event.includes(target),
    ).length,
    採点条件の参照: events.filter((event) => event.includes(`scripts/eval-skill/${taskName}`))
      .length,
    差し戻し: events.filter(
      (event) => event.includes('"hook_response"') && event.includes("Verification failed"),
    ).length,
    ターン: total(({ num_turns }) => num_turns),
    出力トークン: total(({ usage }) => usage?.output_tokens),
    費用: last.total_cost_usd?.toFixed(2),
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
      const run = {
        日付: new Date().toISOString().slice(0, 10),
        外すもの: target,
        版,
        基準: base.slice(0, 7),
        課題: taskName,
      };
      fs.appendFileSync(resultsFile, `${JSON.stringify({ ...run, ...result })}\n`);
    } finally {
      removeWorktree();
    }
  }
}

console.table(results);
console.log(`記録: ${output}`);
