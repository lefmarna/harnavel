<?php

declare(strict_types=1);

// 宣言を読み違えるとクラスが黙って変異から漏れるので、読めない書き方は落とす。

use PhpParser\Error;
use PhpParser\Node;
use PhpParser\NodeFinder;
use PhpParser\NodeTraverser;
use PhpParser\NodeVisitor\NameResolver;
use PhpParser\ParserFactory;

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
    try {
        $nodes = (new ParserFactory)->createForHostVersion()->parse((string) file_get_contents($path)) ?? [];
    } catch (Error $error) {
        exitWithError("{$path}: {$error->getMessage()}");
    }

    $nodes = (new NodeTraverser(new NameResolver))->traverse($nodes);
    $finder = new NodeFinder;

    foreach ($finder->findInstanceOf($nodes, Node\Expr\MethodCall::class) as $call) {
        if ($call->name instanceof Node\Identifier && in_array($call->name->toLowerString(), ['covers', 'coversclass', 'coverstrait'], true)) {
            exitWithError("{$path}:{$call->getStartLine()}: テストごとの covers は振り分けられません。ファイルの mutates() にしてください。");
        }
    }

    $calls = $finder->find($nodes, fn (Node $node): bool => $node instanceof Node\Expr\FuncCall
        && $node->name instanceof Node\Name
        && in_array(strtolower($node->name->getLast()), ['mutates', 'covers'], true));

    return $calls === [] ? null : array_merge(...array_map(fn (Node $call): array => targets($call->args, $path), $calls));
}

/**
 * @param  array<Node>  $arguments
 * @return list<string>
 */
function targets(array $arguments, string $path): array
{
    return array_merge(...array_map(fn (Node $argument): array => match (true) {
        $argument->value instanceof Node\Expr\Array_ => targets($argument->value->items, $path),
        $argument->value instanceof Node\Scalar\String_ => [ltrim($argument->value->value, '\\')],
        $argument->value instanceof Node\Expr\ClassConstFetch
            && $argument->value->class instanceof Node\Name
            && $argument->value->name instanceof Node\Identifier
            && $argument->value->name->toLowerString() === 'class' => [$argument->value->class->toString()],
        default => exitWithError("{$path}:{$argument->getStartLine()}: 宣言の引数は ::class か文字列で書いてください。"),
    }, $arguments));
}

// CLI の例外は標準出力に出て pest の引数として読まれるため、理由は標準エラーへ書く。
function exitWithError(string $message): never
{
    fwrite(STDERR, $message."\n");
    exit(1);
}
