<?php

declare(strict_types=1);

// どのコンテナも mutates() と covers() を宣言したテストファイルをすべて読み込むため、ミュータントを撃破できる
// テストは分けないときと変わらない。

require __DIR__.'/../../vendor/autoload.php';
require __DIR__.'/../mutation-declarations.php';

$arguments = is_array($_SERVER['argv'] ?? null) ? $_SERVER['argv'] : [];
$index = (int) ($arguments[1] ?? 0);
$total = max(1, (int) ($arguments[2] ?? 1));

$declarations = declaredMutations();
$files = array_keys($declarations);
$sizes = [];
foreach (array_merge(...array_values($declarations)) as $class) {
    $source = (new ReflectionClass($class))->getFileName();
    $sizes[$class] = $source === false ? 0 : (int) filesize($source);
}

if ($sizes === []) {
    exitWithError('mutates() で宣言したクラスがありません。');
}

// pest は名前空間とクラス名の前方一致でファイルを選ぶため、同じファイルに当たりうるクラスを別々のコンテナへ
// 分けると同じ変異を二度試す。
ksort($sizes);
$groups = [];
foreach (array_keys($sizes) as $class) {
    $related = array_keys(array_filter($groups, fn (array $group): bool => array_filter(
        $group,
        fn (string $member): bool => overlaps($class, $member),
    ) !== []));
    $groups[] = array_merge([$class], ...array_map(fn (int $key): array => $groups[$key], $related));
    $groups = array_values(array_diff_key($groups, array_flip($related)));
}

$weights = array_map(fn (array $group): int => array_sum(array_map(fn (string $class): int => $sizes[$class], $group)), $groups);
uksort($groups, fn (int $a, int $b): int => [$weights[$b], min($groups[$a])] <=> [$weights[$a], min($groups[$b])]);
$loads = array_fill(0, $total, 0);
$assigned = [];
foreach ($groups as $key => $group) {
    $lightest = array_search(min($loads), $loads, true);
    $loads[$lightest] += $weights[$key];
    if ($lightest === $index) {
        $assigned = [...$assigned, ...$group];
    }
}

if ($assigned !== []) {
    echo '--class='.implode(',', $assigned)."\n".implode("\n", $files)."\n";
}

function overlaps(string $class, string $other): bool
{
    $prefixed = fn (string $a, string $b): bool => str_starts_with($a, $b) || str_starts_with($b, $a);
    $split = fn (string $name): array => [(string) substr($name, 0, (int) strrpos($name, '\\')), substr((string) strrchr('\\'.$name, '\\'), 1)];
    [$namespace, $name] = $split($class);
    [$otherNamespace, $otherName] = $split($other);

    return $prefixed($namespace, $otherNamespace) && $prefixed($name, $otherName);
}
