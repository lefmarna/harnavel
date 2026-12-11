import inertia from "@inertiajs/vite";
import { wayfinder } from "@laravel/vite-plugin-wayfinder";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import laravel from "laravel-vite-plugin";
import { defineConfig, lazyPlugins, loadEnv } from "vite-plus";

const isCI = !!process.env.CI;

const wayfinderGenerateCommand = isCI
  ? "php artisan wayfinder:generate"
  : "docker compose exec -T app php artisan wayfinder:generate";

const parsePort = (value: string | undefined, fallback: number): number => {
  const port = Number.parseInt(value ?? "", 10);

  return Number.isNaN(port) ? fallback : port;
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const vitePort = parsePort(env.VITE_PORT, 5173);

  return {
    staged: {
      "*.php": [
        ["sh .vite-hooks/wayfinder", "docker compose exec -T app vendor/bin/pint --format=agent"],
      ],
      "*.{cjs,cts,js,jsx,mjs,mts,ts,tsx}": "vp lint --fix --no-error-on-unmatched-pattern",
      "*.{cjs,css,cts,html,js,json,jsx,md,mjs,mts,toml,ts,tsx,yaml,yml}":
        "vp fmt --no-error-on-unmatched-pattern",
      // 全体検証を staged の外へ出すと、未ステージ差分の復元後に検証してしまう。
      "*": () => "pnpm check:hooks",
    },
    server: {
      port: vitePort,
      strictPort: true,
      watch: {
        ignored: ["**/playwright-report/**"],
      },
    },
    optimizeDeps: {
      entries: ["resources/js/app.tsx", "resources/js/pages/**/*.tsx"],
    },
    plugins: lazyPlugins(() => [
      laravel({
        input: ["resources/css/app.css", "resources/js/app.tsx"],
        refresh: true,
      }),
      // 既定では app.tsx を SSR エントリとみなして dev サーバーが読み込もうとする。
      inertia({ ssr: false }),
      react(),
      babel({
        presets: [reactCompilerPreset()],
      }),
      tailwindcss(),
      wayfinder({
        formVariants: true,
        command: wayfinderGenerateCommand,
      }),
    ]),
    lint: {
      categories: {
        correctness: "error",
      },
      plugins: ["import", "jsx-a11y", "typescript", "unicorn", "oxc", "react"],
      options: {
        reportUnusedDisableDirectives: "error",
      },
      rules: {
        "eslint/no-fallthrough": "error",
        "import/default": "off",
        "import/namespace": "off",
        // 正しい ARIA の部品や props で中身を渡す部品にも反応するため、外す。
        "jsx-a11y/control-has-associated-label": "off",
        "jsx-a11y/heading-has-content": "off",
        "jsx-a11y/interactive-supports-focus": "off",
        "jsx-a11y/no-autofocus": "off",
        "jsx-a11y/no-noninteractive-element-interactions": "off",
        "jsx-a11y/no-noninteractive-element-to-interactive-role": "off",
        "jsx-a11y/no-redundant-roles": "off",
        "jsx-a11y/prefer-tag-over-role": "off",
        "jsx-a11y/tabindex-no-positive": "off",
        "react/rules-of-hooks": "error",
        "react/capitalized-calls": "warn",
        "typescript/ban-ts-comment": "error",
        "typescript/no-empty-object-type": "error",
        "typescript/no-explicit-any": "error",
        "typescript/no-floating-promises": [
          "error",
          {
            allowForKnownSafeCalls: [
              {
                from: "package",
                name: ["describe", "it", "test"],
                package: "node:test",
              },
            ],
          },
        ],
        "typescript/no-misused-promises": [
          "error",
          {
            checksVoidReturn: {
              attributes: false,
            },
          },
        ],
        "typescript/no-unsafe-assignment": "error",
        "typescript/no-unsafe-argument": "error",
        "typescript/no-unsafe-call": "error",
        "typescript/no-unsafe-function-type": "error",
        "typescript/no-unsafe-member-access": "error",
        "typescript/no-unsafe-return": "error",
        "typescript/switch-exhaustiveness-check": "error",
        "typescript/no-useless-default-assignment": "off",
      },
      overrides: [
        {
          files: ["resources/js/**/*.{cjs,cts,js,jsx,mjs,mts,ts,tsx}"],
          env: {
            browser: true,
          },
          rules: {
            "import/no-nodejs-modules": "error",
          },
        },
        {
          files: ["resources/js/**/*.test.{cts,mts,ts,tsx}"],
          env: {
            node: true,
          },
          rules: {
            "import/no-nodejs-modules": "off",
          },
        },
        {
          files: [
            "scripts/**/*.{cjs,cts,js,mjs,mts,ts,tsx}",
            "e2e/**/*.{cjs,cts,js,jsx,mjs,mts,ts,tsx}",
            "*.config.{cjs,cts,js,mjs,mts,ts}",
          ],
          env: {
            node: true,
          },
        },
        {
          files: ["**/*.{js,mjs,cjs}"],
          rules: {
            "typescript/no-unsafe-assignment": "off",
            "typescript/no-unsafe-argument": "off",
            "typescript/no-unsafe-call": "off",
            "typescript/no-unsafe-member-access": "off",
            "typescript/no-unsafe-return": "off",
          },
        },
      ],
    },
    fmt: {
      sortImports: true,
      sortTailwindcss: {
        stylesheet: "resources/css/app.css",
        functions: ["clsx", "cn", "cva"],
      },
      ignorePatterns: [
        "/boost.json",
        ".agents/skills/**",
        ".claude/skills/**",
        ".kiro/**/*.md",
        "docs/generated/**/*.md",
        "storage/inertia-devtools/",
      ],
      overrides: [
        {
          files: ["*.md"],
          options: {
            embeddedLanguageFormatting: "off",
          },
        },
      ],
    },
  };
});
