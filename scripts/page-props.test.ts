import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

import { parseSync } from "vite";
import { describe, it } from "vite-plus/test";

import { listInertiaPages } from "../e2e/page-coverage.ts";

const frontend = path.resolve(import.meta.dirname, "../resources/js");
const read = (file: string) => readFileSync(path.join(frontend, file), "utf8");

/** PHP から作った型の名前と、PHP では形を宣言できず unknown になった props。 */
function generatedTypes(source: string): Map<string, Set<string>> {
  return new Map(
    parseSync("page-props.ts", source).program.body.flatMap((node) => {
      const alias = node.type === "ExportNamedDeclaration" ? node.declaration : null;

      if (alias?.type !== "TSTypeAliasDeclaration") {
        return [];
      }

      const type = alias.typeAnnotation;
      const unknown = (type.type === "TSTypeLiteral" ? type.members : []).flatMap((member) =>
        member.type === "TSPropertySignature" &&
        member.key.type === "Identifier" &&
        member.typeAnnotation?.typeAnnotation.type === "TSUnknownKeyword"
          ? [member.key.name]
          : [],
      );

      return [[alias.id.name, new Set(unknown)] as const];
    }),
  );
}

/** 画面の props の型を返す。PHP から作った型か、props を使わない画面なら null。 */
function handwrittenType(source: string, generated: Map<string, Set<string>>): string | null {
  const { body } = parseSync("page.tsx", source).program;
  const exported = body.find((node) => node.type === "ExportDefaultDeclaration")?.declaration;
  const page =
    exported?.type === "Identifier"
      ? (body.find(
          (node) => node.type === "FunctionDeclaration" && node.id?.name === exported.name,
        ) ??
        body
          .flatMap((node) => (node.type === "VariableDeclaration" ? node.declarations : []))
          .find(({ id }) => id.type === "Identifier" && id.name === exported.name)?.init)
      : exported;

  if (page?.type !== "FunctionDeclaration" && page?.type !== "ArrowFunctionExpression") {
    return "画面の関数を読み取れません";
  }

  const [props] = page.params;

  if (props === undefined) {
    return null;
  }

  const type = "typeAnnotation" in props ? props.typeAnnotation?.typeAnnotation : undefined;

  if (!type) {
    return "型がありません";
  }

  const text = ({ start, end }: { start: number; end: number }) => source.slice(start, end);
  // 作った型と同じ名前の型を手書きしても通らないよう、import の元まで見る。
  const imported = new Map(
    body
      .flatMap((node) =>
        node.type === "ImportDeclaration" &&
        ["@/types", "@/types/page-props"].includes(node.source.value)
          ? node.specifiers
          : [],
      )
      .flatMap((specifier) => {
        const unknown =
          specifier.type === "ImportSpecifier" && specifier.imported.type === "Identifier"
            ? generated.get(specifier.imported.name)
            : undefined;

        return unknown ? [[specifier.local.name, unknown] as const] : [];
      }),
  );
  const [base, ...shapes] = type.type === "TSIntersectionType" ? type.types : [type];
  const unknown = base && imported.get(text(base));
  // Inertia::scroll() などの unknown になった props だけは、A & { ... } で形を足せる。
  const isGenerated =
    unknown !== undefined &&
    shapes.every(
      (shape) =>
        shape.type === "TSTypeLiteral" &&
        shape.members.every(
          (member) =>
            member.type === "TSPropertySignature" &&
            member.key.type === "Identifier" &&
            unknown.has(member.key.name),
        ),
    );

  return isGenerated ? null : text(type);
}

describe("画面が受け取る props の型", () => {
  const example = generatedTypes(
    "export type StaticPageProps = { seo: string | null; posts: unknown };",
  );

  it("PHP の宣言から作った型（@/types の *PageProps）で受け取る（TADR-0005）", () => {
    const generated = generatedTypes(read("types/page-props.ts"));
    const handwritten = listInertiaPages(path.join(frontend, "pages"))
      .map((page) => [page, handwrittenType(read(`pages/${page}.tsx`), generated)])
      .filter(([, type]) => type !== null);

    assert.deepEqual(Object.fromEntries(handwritten), {});
  });

  it.each([
    [
      "作った型",
      'import type { StaticPageProps } from "@/types"; export default function Page({ seo }: StaticPageProps) {}',
    ],
    [
      "別名を付けた、作った型",
      'import type { StaticPageProps as Props } from "@/types/page-props"; const Page = (props: Props) => null; export default Page;',
    ],
    [
      "PHP で宣言できない props の形だけを足した、作った型",
      'import type { StaticPageProps } from "@/types"; export default function Page(props: StaticPageProps & { posts: string[] }) {}',
    ],
    ["props を使わない画面", "export default function Page() {}"],
    ["宣言の後で export する画面", "function Page() {} export default Page;"],
  ])("%s は受け入れる", (_, source) => {
    assert.equal(handwrittenType(source, example), null);
  });

  it.each([
    [
      "画面に書いた型",
      "interface Props { seo: string } export default function Page({ seo }: Props) {}",
    ],
    ["その場に書いた形", "export default function Page({ seo }: { seo: string }) {}"],
    [
      "作った型と同じ名前の、画面に書いた型",
      "interface StaticPageProps { seo: string } export default function Page(props: StaticPageProps) {}",
    ],
    [
      "作った型と同じ名前の、別の場所の型",
      'import type { StaticPageProps } from "@/types/other"; const Page = (props: StaticPageProps) => null; export default Page;',
    ],
    [
      "PHP の宣言より狭めた props",
      'import type { StaticPageProps } from "@/types"; export default function Page(props: StaticPageProps & { seo: string }) {}',
    ],
    [
      "PHP が宣言していない props",
      'import type { StaticPageProps } from "@/types"; export default function Page(props: StaticPageProps & { drafts: string[] }) {}',
    ],
    [
      "作った型に重ねた、別に書いた型",
      'import type { StaticPageProps } from "@/types"; interface Extra { posts: string[] } export default function Page(props: StaticPageProps & Extra) {}',
    ],
    ["読み取れない書き方", 'import { memo } from "react"; export default memo(() => null);'],
  ])("%s は受け入れない", (_, source) => {
    assert.notEqual(handwrittenType(source, example), null);
  });
});
