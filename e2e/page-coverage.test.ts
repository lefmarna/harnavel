import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { it, onTestFinished } from "vite-plus/test";

import { listInertiaPages } from "./page-coverage";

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
