<?php

declare(strict_types=1);

namespace Tests\Support\PHPStan;

use PhpParser\Node;
use PhpParser\Node\Expr\MethodCall;
use PhpParser\Node\Expr\StaticCall;
use PhpParser\Node\Identifier;
use PhpParser\Node\Name;
use PHPStan\Analyser\Scope;
use PHPStan\Type\ObjectType;
use PHPStan\Type\TypeCombinator;

final class FacadeCall
{
    /**
     * ファサード越しの呼び出しと、その実体への呼び出しを区別せずに扱う。
     *
     * @param  class-string  $facade
     * @param  class-string  ...$instances
     * @return string|null 小文字のメソッド名。どちらでもなければ null
     */
    public static function method(Node $node, Scope $scope, string $facade, string ...$instances): ?string
    {
        // PHPStan は `?->` の呼び出しを MethodCall としても渡す。
        $matches = match (true) {
            $node instanceof StaticCall => $node->class instanceof Name && $scope->resolveName($node->class) === $facade,
            $node instanceof MethodCall => array_any(
                $instances,
                fn (string $instance): bool => new ObjectType($instance)
                    ->isSuperTypeOf(TypeCombinator::removeNull($scope->getType($node->var)))
                    ->yes(),
            ),
            default => false,
        };

        return $matches && $node->name instanceof Identifier ? $node->name->toLowerString() : null;
    }
}
