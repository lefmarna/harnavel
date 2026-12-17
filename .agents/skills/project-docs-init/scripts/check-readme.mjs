// 派生アプリのルートで実行し、README.md が、雛形とブロックの外で一致し、ブロックを1組ずつ持つかを確かめる。
import { readFileSync } from "node:fs";

const blocks = ["overview", "development", "notices"];
const marker = (block, edge) => `<!-- app:${block}:${edge} -->`;

export function readmeProblems() {
  const scaffold = readFileSync(".agents/skills/project-docs-init/assets/README.md", "utf8");
  const readme = readFileSync("README.md", "utf8");
  const broken = blocks.filter((block) =>
    ["start", "end"].some((edge) => readme.split(marker(block, edge)).length !== 2),
  );
  if (broken.length > 0) {
    return broken.map((block) => `app:${block} のブロックが1組ではありません`);
  }

  const problems = (scaffold.match(/\{\{[A-Z_]+\}\}/g) ?? [])
    .filter((placeholder) => readme.includes(placeholder))
    .map((placeholder) => `雛形の穴埋めが残っています: ${placeholder}`);
  const expected = sharedLines(scaffold);
  const actual = sharedLines(readme);
  for (let i = 0; i < Math.max(expected.length, actual.length); i++) {
    if (expected[i]?.text !== actual[i]?.text) {
      const line = actual[i] ?? { number: "末尾", text: "" };
      problems.push(
        `README.md:${line.number}: 「${line.text}」は、雛形では「${expected[i]?.text ?? ""}」`,
      );
      break;
    }
  }

  return problems;
}

function sharedLines(content) {
  let end = null;

  return content.split("\n").flatMap((text, index) => {
    if (end !== null) {
      if (text !== end) {
        return [];
      }
      end = null;
    }
    const block = blocks.find((name) => text === marker(name, "start"));
    if (block) {
      end = marker(block, "end");
    }

    return [{ number: index + 1, text }];
  });
}

if (import.meta.main) {
  const problems = readmeProblems();
  console.log(problems.join("\n"));
  process.exitCode = problems.length > 0 ? 1 : 0;
}
