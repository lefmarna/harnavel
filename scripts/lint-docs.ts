import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const files = fs.globSync(["*.md", "docs/**/*.md"], { cwd: root }).toSorted();

const broken = files.flatMap((file) =>
  fs
    .readFileSync(path.join(root, file), "utf8")
    .split("\n")
    .flatMap((line, index) =>
      [...line.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)]
        .map((match) => match[1] ?? "")
        .filter((link) => !/^(https?:\/\/|mailto:|#)/.test(link))
        .filter(
          (link) =>
            !fs.existsSync(path.resolve(root, path.dirname(file), link.split("#")[0] ?? "")),
        )
        .map((link) => `${file}:${index + 1} → ${link}`),
    ),
);

if (broken.length > 0) {
  console.error(`✗ Found ${broken.length} broken link(s):\n${broken.join("\n")}`);
  process.exitCode = 1;
} else {
  console.log(`✓ ${files.length} markdown files checked, no broken links found.`);
}
