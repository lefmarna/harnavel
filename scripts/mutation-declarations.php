<?php

declare(strict_types=1);

// 宣言を読み違えるとクラスが黙って変異から漏れるので、読めない書き方は落とす。

/**
 * @return array<string, list<class-string>> 今のテストのうち、mutates() か covers() を宣言したファイルごとのクラス
 */
function declaredMutations(): array
{
    $declarations = declarationsIn('.');

    foreach ($declarations as $path => $classes) {
        foreach ($classes as $class) {
            if (! class_exists($class) && ! interface_exists($class) && ! trait_exists($class) && ! enum_exists($class)) {
                exitWithError("{$path}: {$class} を読み込めません。");
            }
        }
    }

    if (array_merge(...array_values($declarations)) === []) {
        exitWithError('mutates() で宣言したクラスがありません。');
    }

    /** @var array<string, list<class-string>> $declarations */
    return $declarations;
}

/**
 * @return array<string, list<string>> $root から見たパスごとの、もう無いかもしれないクラス
 */
function declarationsIn(string $root): array
{
    $declarations = [];

    foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator("{$root}/tests", FilesystemIterator::SKIP_DOTS)) as $file) {
        if ($file instanceof SplFileInfo && $file->getExtension() === 'php') {
            $declarations[substr($file->getPathname(), strlen($root) + 1)] = declaredClasses($file->getPathname());
        }
    }

    ksort($declarations);

    return array_filter($declarations, fn (?array $classes): bool => $classes !== null);
}

/**
 * @return list<string>|null
 */
function declaredClasses(string $path): ?array
{
    $tokens = array_values(array_filter(
        PhpToken::tokenize((string) file_get_contents($path)),
        fn (PhpToken $token): bool => ! $token->isIgnorable(),
    ));

    $namespace = '';
    $imports = [];
    $classes = null;
    $braces = 0;
    $parentheses = 0;

    foreach ($tokens as $position => $token) {
        $braces += match ($token->text) {
            '{' => 1, '}' => -1, default => 0
        };
        $parentheses += match ($token->text) {
            '(' => 1, ')' => -1, default => 0
        };
        $previous = $tokens[$position - 1] ?? null;
        $next = $tokens[$position + 1] ?? null;
        $name = strtolower(ltrim($token->text, '\\'));

        if ($token->is(T_NAMESPACE) && $next?->is([T_STRING, T_NAME_QUALIFIED])) {
            $namespace = $next->text;
        } elseif ($token->is(T_USE) && $braces === 0 && $parentheses === 0) {
            $imports = [...$imports, ...imports($tokens, $position + 1, $path)];
        } elseif ($previous?->is([T_OBJECT_OPERATOR, T_NULLSAFE_OBJECT_OPERATOR])
            && in_array($name, ['covers', 'coversclass', 'coverstrait'], true)) {
            exitWithError("{$path}:{$token->line}: テストごとの covers は振り分けられません。ファイルの mutates() にしてください。");
        } elseif (in_array($name, ['mutates', 'covers'], true)
            && $token->is([T_STRING, T_NAME_FULLY_QUALIFIED])
            && $next?->text === '('
            && ! $previous?->is([T_FUNCTION, T_OBJECT_OPERATOR, T_NULLSAFE_OBJECT_OPERATOR, T_DOUBLE_COLON, T_NEW])) {
            $classes = [...($classes ?? []), ...targets($tokens, $position + 2, $namespace, $imports, $path)];
        }
    }

    return $classes;
}

/**
 * @param  list<PhpToken>  $tokens
 * @return array<string, string>
 */
function imports(array $tokens, int $position, string $path): array
{
    if ($tokens[$position]->is([T_FUNCTION, T_CONST]) || $tokens[$position]->text === '(') {
        return [];
    }

    $imports = [];

    for (; $tokens[$position]->text !== ';'; $position++) {
        $token = $tokens[$position];

        if ($token->is([T_STRING, T_NAME_QUALIFIED, T_NAME_FULLY_QUALIFIED])) {
            $name = ltrim($token->text, '\\');
            $alias = $tokens[$position + 1]->is(T_AS) ? $tokens[$position += 2]->text : substr(strrchr('\\'.$name, '\\'), 1);
            $imports[strtolower($alias)] = $name;
        } elseif ($token->text !== ',') {
            exitWithError("{$path}:{$token->line}: この use 文は読めません。");
        }
    }

    return $imports;
}

/**
 * @param  list<PhpToken>  $tokens
 * @param  array<string, string>  $imports
 * @return list<string>
 */
function targets(array $tokens, int $position, string $namespace, array $imports, string $path): array
{
    $targets = [];

    for ($token = $tokens[$position]; $token->text !== ')'; $token = $tokens[++$position]) {
        if ($token->is([T_STRING, T_NAME_QUALIFIED, T_NAME_FULLY_QUALIFIED])
            && $tokens[$position + 1]->is(T_DOUBLE_COLON) && $tokens[$position + 2]->is(T_CLASS)) {
            $targets[] = resolveClassName($token, $namespace, $imports);
            $position += 2;
        } elseif ($token->is(T_CONSTANT_ENCAPSED_STRING)) {
            $targets[] = ltrim(str_replace(['\\\\', "\\'"], ['\\', "'"], substr($token->text, 1, -1)), '\\');
        } elseif (! in_array($token->text, [',', '[', ']'], true)) {
            exitWithError("{$path}:{$token->line}: 宣言の引数は ::class か文字列で書いてください。");
        }
    }

    return $targets;
}

/**
 * @param  array<string, string>  $imports
 */
function resolveClassName(PhpToken $name, string $namespace, array $imports): string
{
    if ($name->is(T_NAME_FULLY_QUALIFIED)) {
        return ltrim($name->text, '\\');
    }

    [$first, $rest] = array_pad(explode('\\', $name->text, 2), 2, null);
    $imported = $imports[strtolower($first)] ?? null;

    if ($imported === null) {
        return ltrim($namespace.'\\'.$name->text, '\\');
    }

    return $rest === null ? $imported : $imported.'\\'.$rest;
}

// CLI の例外は標準出力に出て pest の引数として読まれるため、理由は標準エラーへ書く。
function exitWithError(string $message): never
{
    fwrite(STDERR, $message."\n");
    exit(1);
}
