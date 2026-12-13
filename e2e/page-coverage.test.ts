import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, it, onTestFinished } from "vite-plus/test";

import {
  findUncoveredPages,
  hasFocusedOnly,
  isFullSpecRun,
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

describe("全件実行かどうかの判定", () => {
  const projectNames = new Set(["chromium", "firefox", "webkit"]);

  it("絞り込みオプションも位置引数もなければ全件実行とみなす", () => {
    for (const argv of [
      ["node", "playwright", "test", "--project=chromium"],
      ["node", "playwright", "test", "--project", "chromium"],
      ["node", "playwright", "test", "--project", "chromium", "firefox", "--headed"],
      ["node", "playwright", "test", "-j", "1", "--reporter", "list"],
      ["node", "playwright", "test", "--shuffle", "42", "-u", "changed"],
    ]) {
      assert.equal(
        isFullSpecRun({
          hasShard: false,
          hasGrep: false,
          argv,
          projectNames,
        }),
        true,
        `expected full run for: ${argv.join(" ")}`,
      );
    }
  });

  it("一部の spec を位置引数で指定したときは全件実行とみなさない", () => {
    for (const argv of [
      ["node", "playwright", "test", "e2e/tests/smoke.spec.ts"],
      ["node", "playwright", "test", "--project=chromium", "e2e/tests/smoke.spec.ts:4"],
      ["node", "playwright", "test", "--project", "chromium", "e2e/tests/smoke.spec.ts"],
      ["node", "playwright", "test", "--project=chromium", "--", "e2e/tests/smoke.spec.ts"],
    ]) {
      assert.equal(
        isFullSpecRun({
          hasShard: false,
          hasGrep: false,
          argv,
          projectNames,
        }),
        false,
        `expected partial run for: ${argv.join(" ")}`,
      );
    }
  });

  it("一覧取得や grep・test-list・shard などの絞り込みがあるときは全件実行とみなさない", () => {
    for (const options of [
      {
        hasShard: true,
        hasGrep: false,
        argv: ["node", "playwright", "test", "--shard=1/2"],
      },
      {
        hasShard: false,
        hasGrep: true,
        argv: ["node", "playwright", "test"],
      },
      {
        hasShard: false,
        hasGrep: false,
        argv: ["node", "playwright", "test", "--list"],
      },
      {
        hasShard: false,
        hasGrep: false,
        argv: ["node", "playwright", "test", "-g", "ログイン"],
      },
      {
        hasShard: false,
        hasGrep: false,
        argv: ["node", "playwright", "test", "-G", "パスワードリセット"],
      },
      {
        hasShard: false,
        hasGrep: false,
        argv: ["node", "playwright", "test", "--grep-invert=パスワードリセット"],
      },
      {
        hasShard: false,
        hasGrep: false,
        argv: ["node", "playwright", "test", "--test-list", "tests.txt"],
      },
      {
        hasShard: false,
        hasGrep: false,
        argv: ["node", "playwright", "test", "--test-list-invert=tests.txt"],
      },
      {
        hasShard: false,
        hasGrep: false,
        argv: ["node", "playwright", "test", "--last-failed"],
      },
      {
        hasShard: false,
        hasGrep: false,
        argv: ["node", "playwright", "test", "--only-changed"],
      },
      {
        hasShard: false,
        hasGrep: false,
        argv: ["node", "playwright", "test", "--ui"],
      },
    ]) {
      assert.equal(
        isFullSpecRun({
          ...options,
          projectNames,
        }),
        false,
        `expected non-full run for: ${options.argv.join(" ")}`,
      );
    }
  });

  it("test.only や test.describe.only を含む実行は全件実行とみなさない", () => {
    assert.equal(
      hasFocusedOnly({
        suites: [{ suites: [], tests: [{}] }],
        tests: [],
      }),
      false,
    );
    assert.equal(
      hasFocusedOnly({
        suites: [{ suites: [], tests: [{ _only: true }] }],
        tests: [],
      }),
      true,
    );
    assert.equal(
      hasFocusedOnly({
        suites: [{ _only: true, suites: [], tests: [{}] }],
        tests: [],
      }),
      true,
    );
    assert.equal(
      isFullSpecRun({
        hasShard: false,
        hasGrep: false,
        hasOnly: true,
        argv: ["node", "playwright", "test", "--project=chromium"],
        projectNames,
      }),
      false,
    );
  });
});
