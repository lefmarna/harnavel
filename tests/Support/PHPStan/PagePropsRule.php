<?php

declare(strict_types=1);

namespace Tests\Support\PHPStan;

use App\ViewModels\PageViewModel;
use Illuminate\Routing\Router;
use Illuminate\Support\Facades\Route;
use Inertia\Inertia;
use Inertia\Response;
use Inertia\ResponseFactory;
use PhpParser\Node;
use PhpParser\Node\Expr\CallLike;
use PhpParser\Node\Expr\FuncCall;
use PhpParser\Node\Name;
use PHPStan\Analyser\Scope;
use PHPStan\Rules\Rule;
use PHPStan\Rules\RuleErrorBuilder;
use PHPStan\Type\MixedType;
use PHPStan\Type\NullType;
use PHPStan\Type\ObjectType;
use PHPStan\Type\Type;
use PHPStan\Type\UnionType;

/**
 * @implements Rule<CallLike>
 */
final class PagePropsRule implements Rule
{
    private const string UNDECLARED = 'Inertia の画面には、@return で props の形を宣言した PageViewModel だけを渡す';

    public function getNodeType(): string
    {
        return CallLike::class;
    }

    public function processNode(Node $node, Scope $scope): array
    {
        return array_map(
            fn (string $error) => RuleErrorBuilder::message("{$error}（TADR-0005）。")
                ->identifier('app.pageProps')
                ->build(),
            $this->errors($node, $scope),
        );
    }

    /**
     * @return list<string>
     */
    private function errors(CallLike $node, Scope $scope): array
    {
        if ($node->isFirstClassCallable()) {
            return [];
        }

        // ViewModel が宣言した形の外から props を足す。
        if (FacadeCall::method($node, $scope, Response::class, Response::class) === 'with') {
            return [self::UNDECLARED];
        }

        $position = match (true) {
            $node instanceof FuncCall => $node->name instanceof Name && $node->name->toLowerString() === 'inertia' && $node->getArgs() !== [] ? 1 : null,
            FacadeCall::method($node, $scope, Inertia::class, ResponseFactory::class) === 'render' => 1,
            FacadeCall::method($node, $scope, Route::class, Router::class) === 'inertia' => 2,
            default => null,
        };

        if ($position === null) {
            return [];
        }

        $page = $this->propsType($node, $position, $scope);

        if (! new ObjectType(PageViewModel::class)->isSuperTypeOf($page)->yes()) {
            return [self::UNDECLARED];
        }

        $errors = [];

        foreach ($page->getObjectClassReflections() as $class) {
            $shape = $class->getMethod('toInertiaProperties', $scope)->getOnlyVariant()->getReturnType();
            $keys = array_unique($this->mixedKeys($shape));

            if (! $shape->isConstantArray()->yes()) {
                $errors[] = self::UNDECLARED;
            } elseif ($keys !== []) {
                $errors[] = "{$class->getNativeReflection()->getShortName()} の @return で、".implode('、', $keys).' の形も宣言する';
            }
        }

        return $errors;
    }

    private function propsType(CallLike $node, int $position, Scope $scope): Type
    {
        foreach ($node->getArgs() as $index => $argument) {
            if ($argument->name === null ? $index === $position : $argument->name->name === 'props') {
                return $scope->getType($argument->value);
            }
        }

        return new NullType;
    }

    /**
     * 配列の中だけをたどる。ScrollProp などのオブジェクトの中身は Inertia が mixed と宣言しており、使う側では狭められない。
     *
     * @return list<string>
     */
    private function mixedKeys(Type $type, string $path = ''): array
    {
        if ($type instanceof MixedType) {
            return [$path];
        }

        if ($type instanceof UnionType) {
            return array_merge(...array_map(fn (Type $member): array => $this->mixedKeys($member, $path), $type->getTypes()));
        }

        $keys = [];

        foreach ($type->getArrays() as $array) {
            $values = $array->getConstantArrays() === [] ? ['*' => $array->getIterableValueType()] : [];

            foreach ($array->getConstantArrays() as $shape) {
                foreach ($shape->getKeyTypes() as $key) {
                    $values[$key->getValue()] = $shape->getOffsetValueType($key);
                }
            }

            foreach ($values as $key => $value) {
                $keys = [...$keys, ...$this->mixedKeys($value, ltrim("{$path}.{$key}", '.'))];
            }
        }

        return $keys;
    }
}
