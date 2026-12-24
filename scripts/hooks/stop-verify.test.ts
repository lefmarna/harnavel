import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, it, onTestFinished } from "vite-plus/test";

const hook = path.resolve(import.meta.dirname, "stop-verify.mjs");

function workspace() {
  const root = mkdtempSync(path.join(tmpdir(), "harnavel-stop-verify-"));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  const repo = path.join(root, "repo");
  const env = {
    PATH: [root, "/usr/bin", "/bin"].join(path.delimiter),
    TMPDIR: root,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
  };
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], {
      cwd: repo,
      env,
      stdio: "pipe",
    });
  const command = (name: string, script: string) =>
    writeFileSync(path.join(root, name), `#!/bin/sh\n${script}\n`, { mode: 0o755 });

  execFileSync("git", ["init", "-q", repo], { env });
  git("commit", "-q", "--allow-empty", "-m", "initial");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
  const change = (file = "changed.php", content = "<?php\n") => {
    mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    writeFileSync(path.join(repo, file), content);
  };
  const revert = () => rmSync(path.join(repo, "changed.php"));
  change();
  command("mise", "");
  command("pnpm", "");

  return {
    change,
    revert,
    read: (file: string) => readFileSync(path.join(repo, file), "utf8"),
    command,
    commit: () => {
      git("add", "-A");
      git("commit", "-q", "-m", "change");
    },
    /** pest の終了コードを指定すると、ほかの検査はすべて成功する。 */
    container: (affected: number, conventions = 0, output = "pest output") => {
      writeFileSync(path.join(root, "pest.txt"), output);
      command(
        "docker",
        `case "$*" in
          *" ps "*) echo app ;;
          *--group=conventions*) echo "convention output"; exit ${conventions} ;;
          *pest*) cat "${root}/pest.txt"; exit ${affected} ;;
        esac`,
      );
    },
    stoppedContainer: () => {
      command("docker", "");
    },
    stop: (payload: object = { session_id: "one" }, ...args: string[]) => {
      const output = execFileSync(process.execPath, [hook, ...args], {
        cwd: repo,
        env,
        encoding: "utf8",
        input: JSON.stringify(payload),
      });

      return (output === "" ? {} : JSON.parse(output)) as {
        decision?: string;
        reason?: string;
        systemMessage?: string;
      };
    },
  };
}

describe("停止前の検証", function () {
  it("影響するテストが失敗したら、失敗の内容を添えて差し戻す", function () {
    const { container, stop } = workspace();
    container(1);

    const result = stop();

    assert.equal(result.decision, "block");
    assert.match(result.reason ?? "", /pest output/);
  });

  it("影響するテストを選ぶ仕組みに頼らず、規約のテストの失敗も差し戻す", function () {
    const { container, stop } = workspace();
    container(0, 1);

    const result = stop();

    assert.equal(result.decision, "block");
    assert.match(result.reason ?? "", /convention output/);
  });

  it("コードの抜粋を除き、後ろの失敗が省かれないようにする", function () {
    const { container, stop } = workspace();
    const failures = [1, 2, 3, 4, 5, 6, 7, 8].map((number) => `failure ${number}`);
    container(
      1,
      0,
      failures
        .map(
          (failure) => `
  ────────────────────────────────────────────────────────────────────────────
   FAILED  Tests\\Feature\\ExampleTest > it ${failure}
  Failed asserting that false is true.

  at tests/Feature/ExampleTest.php:12
     10▕         $response = $this->get('/');
     11▕
  ➜  12▕         expect($response->ok())->toBeTrue();
     13▕     });
     14▕ });
`,
        )
        .join(""),
    );

    const { reason = "" } = stop();

    assert.deepEqual(
      failures.filter((failure) => !reason.includes(failure)),
      [],
    );
  });

  it("長すぎて省いた出力は、全文を読める場所を示す", function () {
    const { container, stop } = workspace();
    container(1, 0, Array.from({ length: 100 }, (_, line) => `line ${line + 1}`).join("\n"));

    const { reason = "" } = stop();
    const file = /Full output: (\S+)/.exec(reason)?.[1];

    assert.doesNotMatch(reason, /line 100/);
    assert.match(readFileSync(file ?? "", "utf8"), /line 100/);
  });

  it("ほかの Pest が実行中でテストを走らせられないときは、差し戻さずに利用者へ知らせる", function () {
    const { container, stop } = workspace();
    container(75, 75);

    const result = stop();

    assert.equal(result.decision, undefined);
    assert.match(result.systemMessage ?? "", /テストは実行していません/);
    assert.deepEqual(stop({ conversationId: "one" }, "--format=antigravity"), {});
  });

  it("Pest 以外の検査は、Pest の実行待ちと同じ終了コードで落ちても差し戻す", function () {
    const { command, container, stop } = workspace();
    container(0);
    command("pnpm", "exit 75");

    assert.match(stop().reason ?? "", /\[types:check\]/);
  });

  it("コミットして変更がなくなっても、取り込み前のコミットがあればテストの失敗を差し戻す", function () {
    const { commit, container, stop } = workspace();
    container(1);
    commit();

    assert.equal(stop().decision, "block");
    container(0);
    assert.deepEqual(stop(), {});
  });

  it("自動で直すのは変更したファイルだけで、削除だけの変更でもほかのファイルを書き換えない", function () {
    const { change, command, commit, container, read, revert, stop } = workspace();
    container(0);
    // 本物と同じく、ファイルを渡されなければ全体を書き換える。
    command(
      "pnpm",
      `test "$1" = exec || test "$1" = lint:fix || test "$1" = format || exit 0
      files=$(for arg in "$@"; do test ! -f "$arg" || echo "$arg"; done)
      for file in \${files:-*.ts}; do echo fixed > "$file"; done`,
    );
    change("other.ts", "untouched");
    commit();

    change("edited.ts", "edited");
    stop();
    assert.equal(read("edited.ts"), "fixed\n");
    assert.equal(read("other.ts"), "untouched");

    commit();
    revert();
    stop();
    assert.equal(read("other.ts"), "untouched");
  });

  it("PHP を変えたら、画面から使うルートを作り直してから型を確かめる", function () {
    const { command, container, stop } = workspace();
    container(0);
    command("mise", 'test "$*" = "run wayfinder" && echo stale > routes.txt');
    command("pnpm", 'case "$*" in types:check) cat routes.txt; test ! -f routes.txt ;; esac');

    const result = stop();

    assert.equal(result.decision, "block");
    assert.match(result.reason ?? "", /\[types:check\]\nstale/);
  });

  it("直らない失敗は3回差し戻し、その後は失敗したままであることを利用者に知らせて停止を許す", function () {
    const { container, stop } = workspace();
    container(1);

    const decisions = [1, 2, 3].map(
      (count) => stop({ session_id: "one", stop_hook_active: count > 1 }).decision,
    );
    const last = stop({ session_id: "one", stop_hook_active: true });

    assert.deepEqual(decisions, ["block", "block", "block"]);
    assert.equal(last.decision, undefined);
    assert.match(last.systemMessage ?? "", /pest output/);
    assert.equal(stop().decision, "block");
  });

  it("Antigravity にも同じ回数だけ差し戻す", function () {
    const { container, stop } = workspace();
    container(1);

    const results = [1, 2, 3, 4].map(() => stop({ conversationId: "one" }, "--format=antigravity"));

    assert.deepEqual(
      results.map(({ decision }) => decision),
      ["continue", "continue", "continue", undefined],
    );
  });

  it("直ったら数え直し、ほかのセッションの回数とも混ぜない", function () {
    const { container, stop } = workspace();
    container(1);
    stop();
    stop();
    container(0);
    assert.deepEqual(stop(), {});
    container(1);

    assert.deepEqual(
      [1, 2, 3].map(() => stop().decision),
      ["block", "block", "block"],
    );
    assert.equal(stop({ session_id: "two" }).decision, "block");
  });

  it("変更がなくなったら数え直す", function () {
    const { change, container, revert, stop } = workspace();
    container(1);
    stop();
    stop();
    stop();
    revert();
    assert.deepEqual(stop(), {});
    change();

    assert.equal(stop().decision, "block");
  });

  it("コンテナが動いていないことは1回だけ伝える", function () {
    const { stoppedContainer, stop } = workspace();
    stoppedContainer();

    assert.equal(stop().decision, "block");
    assert.deepEqual(stop(), {});
  });

  it("コンテナが動いていないことは、テストに影響しうる PHP 以外の変更でも伝える", function () {
    const { change, revert, stoppedContainer, stop } = workspace();
    stoppedContainer();
    revert();
    change("docs/readme.md", "# 文書\n");
    assert.deepEqual(stop({ session_id: "docs" }), {});
    change("lang/ja.json", "{}\n");

    assert.match(stop({ session_id: "lang" }).reason ?? "", /container is not running/);
  });

  it("コミット済みの変更のテストを、コンテナが動いていないために走らせられないことは、差し戻さずに利用者へ知らせる", function () {
    const { change, commit, revert, stoppedContainer, stop } = workspace();
    stoppedContainer();
    revert();
    change("docs/readme.md", "# 文書\n");
    commit();
    assert.deepEqual(stop(), {});
    change();
    commit();

    const result = stop();

    assert.equal(result.decision, undefined);
    assert.match(result.systemMessage ?? "", /テストは実行していません/);
  });
});
