<?php

declare(strict_types=1);

namespace Tests\Support\PHPStan;

use Illuminate\Database\ConnectionInterface;
use Illuminate\Database\Eloquent\Builder as EloquentBuilder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use PhpParser\Node;
use PhpParser\Node\Expr\CallLike;
use PhpParser\Node\Expr\MethodCall;
use PhpParser\Node\Expr\StaticCall;
use PhpParser\Node\Identifier;
use PhpParser\Node\Name;
use PHPStan\Analyser\Scope;
use PHPStan\Reflection\ReflectionProvider;
use PHPStan\Rules\Rule;
use PHPStan\Rules\RuleErrorBuilder;

/**
 * @implements Rule<CallLike>
 */
final readonly class RepositoryOwnedModelRule implements Rule
{
    private const array METHODS = [
        'save', 'saveorfail', 'savequietly', 'push', 'update', 'updateorfail', 'updatequietly', 'touch',
        'increment', 'decrement', 'delete', 'deleteorfail', 'deletequietly', 'forcedelete', 'fresh', 'refresh', 'newquery',
    ];

    private const array QUERIES = [
        'table', 'select', 'selectone', 'scalar', 'cursor', 'insert', 'update', 'delete', 'statement', 'affectingstatement', 'unprepared',
    ];

    private const array TABLES = ['from', 'join', 'leftjoin', 'rightjoin', 'crossjoin'];

    public function __construct(private ReflectionProvider $reflection) {}

    public function getNodeType(): string
    {
        return CallLike::class;
    }

    public function processNode(Node $node, Scope $scope): array
    {
        if ($this->mayTouchModels($scope)) {
            return [];
        }

        foreach ([...$this->calledClasses($node, $scope), ...$this->queriedClasses($node, $scope)] as $class) {
            $model = preg_replace('/^App\\\\Models\\\\/', '', $class, count: $matched);

            if ($matched === 1 && $this->reflection->hasClass("App\\Repositories\\{$model}\\{$model}RepositoryContract")) {
                return [
                    RuleErrorBuilder::message("{$model} は {$model}RepositoryContract を通して読み書きする（TADR-0005）。")
                        ->identifier('app.repositoryOwnedModel')
                        ->build(),
                ];
            }
        }

        return [];
    }

    private function mayTouchModels(Scope $scope): bool
    {
        return preg_match('/^(App\\\\(Models|Repositories)|Database|Tests)(\\\\|$)/', $scope->getNamespace() ?? '') === 1
            || $scope->getClassReflection()?->is(Migration::class) === true;
    }

    /**
     * @return array<string>
     */
    private function calledClasses(Node $node, Scope $scope): array
    {
        if ($node instanceof StaticCall && $node->class instanceof Name) {
            return $node->class->isSpecialClassName() ? [] : [$scope->resolveName($node->class)];
        }

        // PHPStan は `?->` の呼び出しを MethodCall としても渡す。
        if ($node instanceof MethodCall
            && $node->name instanceof Identifier
            && in_array($node->name->toLowerString(), self::METHODS, true)
        ) {
            return $scope->getType($node->var)->getObjectClassNames();
        }

        return [];
    }

    /**
     * 表の名前は Laravel の規約でモデルに読み替える。
     *
     * @return list<string>
     */
    private function queriedClasses(CallLike $node, Scope $scope): array
    {
        $queriesTable = in_array(FacadeCall::method($node, $scope, DB::class, ConnectionInterface::class), self::QUERIES, true)
            || in_array(FacadeCall::method($node, $scope, DB::class, Builder::class, EloquentBuilder::class), self::TABLES, true);

        if (! $queriesTable || $node->isFirstClassCallable() || ! isset($node->getArgs()[0])) {
            return [];
        }

        $classes = [];

        foreach ($scope->getType($node->getArgs()[0]->value)->getConstantStrings() as $query) {
            preg_match_all('/(?:\b(?:from|into|update|join)\s+|^)[`"]?(\w+)/i', $query->getValue(), $matches);

            foreach ($matches[1] as $table) {
                $classes[] = 'App\\Models\\'.Str::studly(Str::singular($table));
            }
        }

        return $classes;
    }
}
