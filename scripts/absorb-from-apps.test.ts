import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { it, onTestFinished } from "vite-plus/test";

const inventory = path.resolve(
  import.meta.dirname,
  "../.agents/skills/absorb-from-apps/scripts/inventory.mjs",
);

it("派生アプリ間でパスか内容が一致する新規ファイルを還元候補にする", function () {
  const template = mkdtempSync(path.join(tmpdir(), "harnavel-absorb-"));
  onTestFinished(() => rmSync(template, { recursive: true, force: true }));
  const env = { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_NOSYSTEM: "1" };
  const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], {
      cwd,
      env,
      stdio: "pipe",
    });

  git(template, "init", "-b", "main");
  writeFileSync(path.join(template, "retired"), "former template file");
  writeFileSync(path.join(template, "shared"), "template version");
  git(template, "add", ".");
  git(template, "commit", "-m", "template");

  const apps = ["one", "two"].map((name) => path.join(template, name));
  for (const app of apps) {
    git(template, "clone", "-o", "template", ".", app);
    const name = path.basename(app);
    writeFileSync(path.join(app, "shared"), name);
    writeFileSync(path.join(app, "same path"), name + " implementation");
    writeFileSync(path.join(app, name + ".sh"), "shared implementation");
    writeFileSync(path.join(app, name + ".txt"), "only in " + name);
    git(app, "add", ".");
    git(app, "commit", "-m", name);
  }
  git(template, "rm", "retired");
  git(template, "commit", "-m", "retire template file");
  for (const app of apps) git(app, "fetch", "template");

  const output = execFileSync(process.execPath, [inventory, "template", ...apps], {
    cwd: template,
    env,
    encoding: "utf8",
  });
  type Candidate = { app: string; path: string };
  const result = JSON.parse(output) as {
    trackedDrift: { app: string; paths: string[] }[];
    samePath: Candidate[][];
    sameContent: Candidate[][];
  };
  assert.deepEqual(
    result.trackedDrift,
    apps.map((app) => ({ app, paths: ["shared"] })),
  );
  const locations = (group: Candidate[]) => group.map(({ app, path }) => [app, path]);
  assert.deepEqual(result.samePath.map(locations), [apps.map((app) => [app, "same path"])]);
  assert.deepEqual(result.sameContent.map(locations), [
    apps.map((app) => [app, path.basename(app) + ".sh"]),
  ]);
});
