import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { describe, it } from "vite-plus/test";

const ROOT = path.resolve(import.meta.dirname, "..");

function matchAll(file: string, re: RegExp): string[] {
  const content = fs.readFileSync(path.join(ROOT, file), "utf8");
  const values = [...content.matchAll(re)].map((match) => match[1] ?? "");

  assert.notEqual(
    values.length,
    0,
    `Could not find expected PHP series in ${file} (pattern: ${re}).`,
  );

  return values;
}

function phpSeries(): string {
  const [series] = matchAll(".docker/php/Dockerfile", /^FROM php:(\d+\.\d+)\.\d+-fpm/gm);

  return series ?? assert.fail("Could not determine PHP series from .docker/php/Dockerfile.");
}

describe("PHP の版", function () {
  for (const [file, pattern] of [
    [".github/workflows/delivery.yml", /\/usr\/bin\/php(\d+\.\d+)/g],
    [".github/workflows/reusable-quality.yml", /^\s+php-version:\s*["']?(\d+\.\d+)["']?\s*$/gm],
    [".github/workflows/mutation.yml", /^\s+php-version:\s*["']?(\d+\.\d+)["']?\s*$/gm],
    [".circleci/config.yml", /image: cimg\/php:(\d+\.\d+)\./g],
  ] as const) {
    it(`${file} は Dockerfile と同じ版を使う`, function () {
      const expected = phpSeries();
      const mismatches = matchAll(file, pattern).filter((value) => value !== expected);

      assert.deepEqual(
        mismatches,
        [],
        `PHP series mismatch in ${file}: expected ${expected}, found ${mismatches.join(", ")}.`,
      );
    });
  }
});
