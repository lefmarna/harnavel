import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, it, onTestFinished } from "vite-plus/test";

import {
  coverageSkipReason,
  findUncoveredPages,
  hasTestFilterArg,
  listInertiaPages,
} from "./page-coverage";

describe("画面網羅の判定", () => {
  it("一度も表示されず除外リストにもない画面だけを未到達として返す", () => {
    const allPages = ["auth/forgot-password", "auth/login", "errors/server-error", "welcome"];
    const visited = new Set(["auth/login", "welcome"]);
    const excluded = { "errors/server-error": "500 応答は Feature テストで検証する" };

    assert.deepEqual(findUncoveredPages(allPages, visited, excluded), ["auth/forgot-password"]);
  });

  it("pages ディレクトリ配下の tsx ファイルから画面名を収集し、テストや _ 始まりの補助部品を除く", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "harnavel-pages-"));
    onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
    mkdirSync(path.join(dir, "auth/google-link"), { recursive: true });
    mkdirSync(path.join(dir, "pokedex/_components/show"), { recursive: true });
    writeFileSync(path.join(dir, "welcome.tsx"), "");
    writeFileSync(path.join(dir, "auth/login.tsx"), "");
    writeFileSync(path.join(dir, "auth/google-link/confirm.tsx"), "");
    writeFileSync(path.join(dir, "auth/login.test.tsx"), "");
    writeFileSync(path.join(dir, "pokedex/_components/show/hero-card.tsx"), "");
    writeFileSync(path.join(dir, "pokedex/_helper.tsx"), "");

    assert.deepEqual(listInertiaPages(dir), ["auth/google-link/confirm", "auth/login", "welcome"]);
  });
});

describe("画面網羅検査の省略判定", () => {
  const allSpecFiles = [
    "/repo/e2e/tests/a.spec.ts",
    "/repo/e2e/tests/b.spec.ts",
    "/repo/e2e/tests/c.spec.ts",
    "/repo/e2e/tests/d.spec.ts",
    "/repo/e2e/tests/e.spec.ts",
  ];
  const base = {
    hasShard: false,
    hasTestFilter: false,
    allSpecFiles,
    executedSpecFiles: new Set(allSpecFiles),
    scheduledTests: 10,
    completedTests: 10,
  };

  it("全 spec のテストがすべて完了し、shard と絞り込みの指定もなければ検査を行う", () => {
    assert.equal(coverageSkipReason(base), null);
  });

  it("shard や grep・test-list が指定されているときは理由を返して省略する", () => {
    assert.match(coverageSkipReason({ ...base, hasShard: true }) ?? "", /shard/);
    assert.match(coverageSkipReason({ ...base, hasTestFilter: true }) ?? "", /grep \/ test-list/);

    assert.equal(hasTestFilterArg(["node", "playwright", "test", "--project=chromium"]), false);
    for (const argv of [
      ["node", "playwright", "test", "-g", "ログイン"],
      ["node", "playwright", "test", "-G", "パスワードリセット"],
      ["node", "playwright", "test", "--grep=ログイン"],
      ["node", "playwright", "test", "--grep-invert=パスワードリセット"],
      ["node", "playwright", "test", "--test-list", "tests.txt"],
      ["node", "playwright", "test", "--test-list-invert=tests.txt"],
    ]) {
      assert.equal(hasTestFilterArg(argv), true, `expected filter for: ${argv.join(" ")}`);
    }
  });

  it("一部の spec しか対象になっていないときは理由を返して省略する", () => {
    const oneMissing = coverageSkipReason({
      ...base,
      executedSpecFiles: new Set(allSpecFiles.slice(0, 4)),
    });
    assert.match(oneMissing ?? "", /e\.spec\.ts/);

    const manyMissing = coverageSkipReason({
      ...base,
      executedSpecFiles: new Set([allSpecFiles[0]!]),
    });
    assert.match(manyMissing ?? "", /全 5 件中 1 件/);
  });

  it("--list などでテストが最後まで実行されていないときは理由を返して省略する", () => {
    assert.match(coverageSkipReason({ ...base, completedTests: 0 }) ?? "", /実行完了していない/);
    assert.match(coverageSkipReason({ ...base, completedTests: 9 }) ?? "", /実行完了していない/);
  });
});
