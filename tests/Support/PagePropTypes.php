<?php

declare(strict_types=1);

namespace Tests\Support;

use App\Http\Middleware\HandleInertiaRequests;
use LogicException;
use PHPStan\PhpDocParser\Ast\ConstExpr\ConstExprIntegerNode;
use PHPStan\PhpDocParser\Ast\ConstExpr\ConstExprStringNode;
use PHPStan\PhpDocParser\Ast\PhpDoc\PhpDocNode;
use PHPStan\PhpDocParser\Ast\PhpDoc\TypeAliasImportTagValueNode;
use PHPStan\PhpDocParser\Ast\PhpDoc\TypeAliasTagValueNode;
use PHPStan\PhpDocParser\Ast\Type\ArrayShapeNode;
use PHPStan\PhpDocParser\Ast\Type\ConstTypeNode;
use PHPStan\PhpDocParser\Ast\Type\GenericTypeNode;
use PHPStan\PhpDocParser\Ast\Type\IdentifierTypeNode;
use PHPStan\PhpDocParser\Ast\Type\NullableTypeNode;
use PHPStan\PhpDocParser\Ast\Type\TypeNode;
use PHPStan\PhpDocParser\Ast\Type\UnionTypeNode;
use PHPStan\PhpDocParser\Lexer\Lexer;
use PHPStan\PhpDocParser\Parser\ConstExprParser;
use PHPStan\PhpDocParser\Parser\PhpDocParser;
use PHPStan\PhpDocParser\Parser\TokenIterator;
use PHPStan\PhpDocParser\Parser\TypeParser;
use PHPStan\PhpDocParser\ParserConfig;
use ReflectionClass;
use Symfony\Component\Finder\Finder;
use Symfony\Component\Finder\SplFileInfo;

/**
 * PHPStan が確かめた @return の形から、画面が受け取る props の TypeScript 型を作る（TADR-0005）。
 */
final class PagePropTypes
{
    public static function generate(): string
    {
        $root = dirname(__DIR__, 2);
        $types = ['SharedProps' => self::ofMethod(HandleInertiaRequests::class, 'sharedProps')];

        $paths = array_map(
            fn (SplFileInfo $file): string => $file->getRelativePathname(),
            iterator_to_array(Finder::create()->files()->in("{$root}/app/ViewModels")->name('*ViewModel.php')->sortByName(), false),
        );

        foreach (self::names($paths) as $name => $class) {
            $types[$name] = self::ofMethod($class, 'toInertiaProperties') ?? self::ofMethod($class, 'toArray');
        }

        $source = "// PHP の @return から作る。手で直さず、`mise run page-props` で作り直す。\n";

        foreach (array_filter($types) as $name => $type) {
            $source .= "\nexport type {$name} = {$type};\n";
        }

        return $source;
    }

    /**
     * @param  list<string>  $paths  app/ViewModels からの相対パス
     * @return array<string, class-string> 型の名前 => クラス
     */
    public static function names(array $paths): array
    {
        $names = [];

        foreach ($paths as $path) {
            $name = basename($path, 'ViewModel.php').'Props';
            /** @var class-string $class */
            $class = 'App\\ViewModels\\'.strtr($path, ['/' => '\\', '.php' => '']);

            if (isset($names[$name])) {
                throw new LogicException("{$names[$name]} と {$class} が、どちらも {$name} になります。どちらかの名前を変えてください。");
            }

            $names[$name] = $class;
        }

        return $names;
    }

    /**
     * PHPStan は型の別名を解決して合格とするが、ここでは読み取れず、黙って型が欠けるので止める。
     *
     * @param  string  $classPhpDoc  クラスの PHPDoc。型の別名は、メソッドにもクラスにも書ける
     * @return string|null 配列の形を宣言していなければ null
     */
    public static function fromReturnTag(string $phpDoc, string $classPhpDoc = '/** */'): ?string
    {
        $config = new ParserConfig([]);
        $constants = new ConstExprParser($config);
        $parser = new PhpDocParser($config, new TypeParser($config, $constants), $constants);
        $parse = fn (string $source): PhpDocNode => $parser->parse(new TokenIterator(new Lexer($config)->tokenize($source)));
        $method = $parse($phpDoc);
        $tag = $method->getReturnTagValues()[0] ?? null;
        $aliases = [];

        foreach ([$method, $parse($classPhpDoc)] as $doc) {
            array_push(
                $aliases,
                ...array_map(fn (TypeAliasTagValueNode $value): string => $value->alias, $doc->getTypeAliasTagValues()),
                ...array_map(fn (TypeAliasImportTagValueNode $value): string => $value->importedAs ?? $value->importedAlias, $doc->getTypeAliasImportTagValues()),
            );
        }

        foreach (array_intersect($aliases, preg_split('/\W+/', (string) $tag?->type) ?: []) as $alias) {
            throw new LogicException("型の別名 {$alias} は TypeScript の型にできません。@return に形を直接書いてください。");
        }

        $shapes = $tag?->type instanceof UnionTypeNode ? $tag->type->types : [$tag?->type];

        return $tag !== null && array_all($shapes, fn (?TypeNode $shape): bool => $shape instanceof ArrayShapeNode)
            ? self::typeScript($tag->type)
            : null;
    }

    /**
     * @param  class-string  $class
     */
    private static function ofMethod(string $class, string $method): ?string
    {
        $reflection = new ReflectionClass($class);
        $phpDoc = $reflection->hasMethod($method) ? $reflection->getMethod($method)->getDocComment() : false;

        return $phpDoc === false ? null : self::fromReturnTag($phpDoc, $reflection->getDocComment() ?: '/** */');
    }

    private static function typeScript(TypeNode $type, string $indent = ''): string
    {
        return match (true) {
            $type instanceof NullableTypeNode => self::typeScript($type->type, $indent).' | null',
            $type instanceof UnionTypeNode => implode(' | ', array_map(fn (TypeNode $member): string => self::typeScript($member, $indent), $type->types)),
            $type instanceof ArrayShapeNode => self::shape($type, $indent),
            $type instanceof GenericTypeNode => self::generic($type, $indent),
            $type instanceof ConstTypeNode => match (true) {
                $type->constExpr instanceof ConstExprStringNode => self::quoted($type->constExpr->value),
                $type->constExpr instanceof ConstExprIntegerNode => $type->constExpr->value,
                default => 'unknown',
            },
            $type instanceof IdentifierTypeNode => self::identifier($type->name),
            default => 'unknown',
        };
    }

    private static function shape(ArrayShapeNode $shape, string $indent): string
    {
        $lines = [];

        foreach ($shape->items as $item) {
            if ($item->keyName === null) {
                return 'unknown';
            }

            $key = $item->keyName instanceof ConstExprStringNode ? $item->keyName->value : (string) $item->keyName;
            $name = preg_match('/^[a-z_]\w*$/i', $key) === 1 ? $key : self::quoted($key);
            $lines[] = "{$indent}  {$name}".($item->optional ? '?' : '').': '.self::typeScript($item->valueType, "{$indent}  ").";\n";
        }

        return "{\n".implode('', $lines)."{$indent}}";
    }

    private static function generic(GenericTypeNode $type, string $indent): string
    {
        $name = (string) $type->type;
        $arguments = array_map(fn (TypeNode $argument): string => self::typeScript($argument, $indent), $type->genericTypes);

        return match (true) {
            in_array($name, ['list', 'non-empty-list'], true) && isset($arguments[0]) => "Array<{$arguments[0]}>",
            // 整数のキーは、連番かどうかで JSON の配列にもオブジェクトにもなる。
            $name === 'array' && ($arguments[0] ?? null) === 'string' && isset($arguments[1]) => "Record<string, {$arguments[1]}>",
            default => 'unknown',
        };
    }

    private static function quoted(string $value): string
    {
        return json_encode($value, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    private static function identifier(string $name): string
    {
        return match (true) {
            in_array($name, ['int', 'float', 'positive-int', 'non-negative-int'], true) => 'number',
            $name === 'bool' => 'boolean',
            in_array($name, ['string', 'non-empty-string', 'numeric-string', 'class-string'], true) => 'string',
            in_array($name, ['null', 'true', 'false'], true) => $name,
            preg_match('/(^|\\\\)Carbon(Immutable|Interface)?$/', $name) === 1 => 'string',
            default => 'unknown',
        };
    }
}
