import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { it, onTestFinished } from "vite-plus/test";

import { isPartialRun, listInertiaPages } from "./page-coverage";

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

const fullRun = {
  shard: null,
  argv: ["node", "playwright", "test", "--project=chromium"],
  allSpecs: ["a.spec.ts", "auth/b.spec.ts"],
  loadedSpecs: new Set(["a.spec.ts", "auth/b.spec.ts"]),
};

it.each([[], ["--headed"], ["--workers=1"], ["--workers", "1"], ["--reporter=dot"]])(
  "テストを絞らない引数では、全件の実行として画面網羅を確かめる: %s",
  (...args) => {
    assert.equal(isPartialRun({ ...fullRun, argv: [...fullRun.argv, ...args] }), false);
  },
);

it.each([
  ["-g", "ログイン"],
  ["-G", "ログイン"],
  ["--grep=ログイン"],
  ["--grep-invert", "ログイン"],
  ["--test-list", "tests.txt"],
  ["--test-list-invert=tests.txt"],
  ["--list"],
])("テストを絞る引数では、一部の実行とみなす: %s", (...args) => {
  assert.equal(isPartialRun({ ...fullRun, argv: [...fullRun.argv, ...args] }), true);
});

it("shard で分けた実行と、読み込まれない spec がある実行は、一部の実行とみなす", () => {
  assert.equal(isPartialRun({ ...fullRun, shard: { current: 1, total: 2 } }), true);
  assert.equal(isPartialRun({ ...fullRun, loadedSpecs: new Set(["a.spec.ts"]) }), true);
});
