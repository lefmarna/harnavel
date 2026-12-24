<?php

declare(strict_types=1);

require __DIR__.'/../../vendor/autoload.php';
require __DIR__.'/../mutation-declarations.php';

$arguments = is_array($_SERVER['argv'] ?? null) ? $_SERVER['argv'] : [];
$index = (int) ($arguments[1] ?? 0);
$total = max(1, (int) ($arguments[2] ?? 1));

$sizes = [];
foreach (array_merge(...array_values(declaredMutations())) as $class) {
    $sizes[$class] = (int) filesize((string) (new ReflectionClass($class))->getFileName());
}

// 大きいクラスから、割り当ての少ないほうへ配る。
ksort($sizes);
arsort($sizes);
$loads = array_fill(0, $total, 0);
$assigned = [];
foreach ($sizes as $class => $size) {
    $lightest = array_search(min($loads), $loads, true);
    $loads[$lightest] += $size;
    if ($lightest === $index) {
        $assigned[] = $class;
    }
}

echo implode(',', $assigned);
