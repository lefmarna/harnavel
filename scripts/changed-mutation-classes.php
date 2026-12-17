<?php

declare(strict_types=1);

// 標準入力の変更したパス（NUL 区切り）から、変異を試すクラスを --class の形で出す。引数は変更前のテストを置いた場所。
// テストの変更は撃破の漏れを生みうるので、変更したテストが変更の前後に宣言するクラスも含める。

require __DIR__.'/../vendor/autoload.php';
require __DIR__.'/mutation-declarations.php';

$arguments = is_array($_SERVER['argv'] ?? null) ? $_SERVER['argv'] : [];
$changed = array_flip(explode("\0", (string) stream_get_contents(STDIN)));
$current = declaredMutations();
$before = declarationsIn((string) ($arguments[1] ?? '.'));
$classes = array_unique(array_merge(...array_values($current)));
$affected = array_merge(
    ...array_values(array_intersect_key($current, $changed)),
    ...array_values(array_intersect_key($before, $changed)),
);
$root = dirname(__DIR__).'/';

$selected = array_filter($classes, fn (string $class): bool => in_array($class, $affected, true)
    || isset($changed[substr((string) (new ReflectionClass($class))->getFileName(), strlen($root))]));

sort($selected);
echo implode(',', $selected);
