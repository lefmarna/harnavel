import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, it } from "vite-plus/test";
import { parse } from "yaml";

const ROOT = path.resolve(import.meta.dirname, "..");

const PROTECTED_PATHS = [
  ".env",
  ".user.ini",
  "public/storage",
  "vendor/autoload.php",
  "storage/app/private/user-upload.txt",
  "storage/app/public/user-upload.txt",
  "storage/logs/laravel.log",
  "storage/framework/cache/data/production-cache.php",
  "storage/framework/down",
  "storage/framework/maintenance.php",
  "storage/framework/sessions/session-id",
  "storage/framework/views/compiled.php",
  "dev.example.com/index.html",
  ".well-known/acme-challenge/certificate-renewal-token",
];

type Workflow = { jobs?: { deploy?: { steps?: { name?: string; run?: string }[] } } };

const workflow = parse(
  fs.readFileSync(path.join(ROOT, ".github/workflows/delivery.yml"), "utf8"),
) as Workflow;
const rsyncRun =
  workflow.jobs?.deploy?.steps?.find((step) => step.name === "Deploy to XServer via Rsync")?.run ??
  "";
const excludes = [...rsyncRun.matchAll(/--exclude='([^']+)'/g)].map((match) => match[1] ?? "");

function writeFixtureFile(root: string, relativePath: string): void {
  const filePath = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${relativePath}\n`);
}

describe("配備の rsync --delete", function () {
  let tmp: string;
  let output: string;

  beforeAll(function () {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "deploy-rsync-excludes-"));
    const source = path.join(tmp, "source");
    const remote = path.join(tmp, "remote");
    writeFixtureFile(source, "index.php");
    writeFixtureFile(remote, "stale-unprotected.txt");

    for (const protectedPath of PROTECTED_PATHS) {
      writeFixtureFile(remote, protectedPath);
    }

    output = execFileSync(
      "rsync",
      [
        "-ain",
        "--delete",
        ...excludes.map((exclude) => `--exclude=${exclude}`),
        `${source}/`,
        `${remote}/`,
      ],
      { encoding: "utf8" },
    );
  });

  afterAll(function () {
    fs.rmSync(tmp, { force: true, recursive: true });
  });

  it("配備手順に --exclude を指定している", function () {
    assert.notEqual(
      excludes.length,
      0,
      "No rsync --exclude entries were found in the deploy step.",
    );
  });

  it("保護しないファイルは削除する", function () {
    assert.ok(
      output.includes("stale-unprotected.txt"),
      "Expected rsync --delete dry-run to delete stale-unprotected.txt",
    );
  });

  for (const protectedPath of PROTECTED_PATHS) {
    it(`配備先の ${protectedPath} を削除しない`, function () {
      assert.ok(
        !output.includes(protectedPath),
        `Protected path appeared in rsync --delete dry-run: ${protectedPath}`,
      );
    });
  }
});
