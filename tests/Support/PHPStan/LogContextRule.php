<?php

declare(strict_types=1);

namespace Tests\Support\PHPStan;

use Illuminate\Support\Facades\Log;
use PhpParser\Node;
use PhpParser\Node\Expr;
use PhpParser\Node\Expr\CallLike;
use PhpParser\Node\Expr\FuncCall;
use PhpParser\Node\Expr\MethodCall;
use PhpParser\Node\Expr\PropertyFetch;
use PhpParser\Node\Identifier;
use PhpParser\Node\Name;
use PhpParser\NodeFinder;
use PHPStan\Analyser\Scope;
use PHPStan\Rules\Rule;
use PHPStan\Rules\RuleErrorBuilder;
use Psr\Log\LoggerInterface;

/**
 * @implements Rule<CallLike>
 */
final class LogContextRule implements Rule
{
    private const array LEVELS = ['emergency', 'alert', 'critical', 'error', 'warning', 'notice', 'info', 'debug'];

    private const string SENSITIVE = '/password|token|secret|e?mail$|phone/i';

    public function getNodeType(): string
    {
        return CallLike::class;
    }

    public function processNode(Node $node, Scope $scope): array
    {
        if ($node->isFirstClassCallable()) {
            return [];
        }

        $arguments = $node->getArgs();
        $method = $node instanceof FuncCall && $node->name instanceof Name && in_array($node->name->toLowerString(), ['logger', 'info'], true)
            ? 'info'
            : FacadeCall::method($node, $scope, Log::class, LoggerInterface::class);

        [$message, $context] = match (true) {
            in_array($method, self::LEVELS, true) => [$arguments[0] ?? null, $arguments[1] ?? null],
            in_array($method, ['log', 'write'], true) => [$arguments[1] ?? null, $arguments[2] ?? null],
            in_array($method, ['sharecontext', 'withcontext'], true) => [null, $arguments[0] ?? null],
            default => [null, null],
        };

        return array_map(
            fn (string $error) => RuleErrorBuilder::message("{$error}（docs/logging-guidelines.md）。")
                ->identifier('app.logContext')
                ->build(),
            array_values(array_unique([
                ...($message === null ? [] : $this->messageErrors($message->value, $scope)),
                ...($context === null ? [] : $this->contextErrors($context->value, $scope)),
            ])),
        );
    }

    /**
     * @return list<string>
     */
    private function messageErrors(Expr $message, Scope $scope): array
    {
        $strings = $scope->getType($message)->getConstantStrings();

        if ($strings === []) {
            return ['ログのメッセージは固定の文字列にし、値はコンテキストで渡す'];
        }

        foreach ($strings as $string) {
            if (preg_match('/[^\x20-\x7E]/', $string->getValue()) === 1) {
                return ['ログのメッセージは英語にする'];
            }
        }

        return [];
    }

    /**
     * @return list<string>
     */
    private function contextErrors(Expr $context, Scope $scope): array
    {
        $errors = [];
        $arrays = $scope->getType($context)->getConstantArrays();

        if ($arrays === []) {
            $errors[] = 'ログのコンテキストはキーの決まった配列にする';
        }

        foreach ($arrays as $array) {
            foreach ($array->getKeyTypes() as $key) {
                if (preg_match(self::SENSITIVE, (string) $key->getValue()) === 1) {
                    $errors[] = "機微な値 {$key->getValue()} をログに残さない";
                }

                if ($array->getOffsetValueType($key)->isObject()->yes()) {
                    $errors[] = "オブジェクト {$key->getValue()} をログに渡さない";
                }
            }
        }

        $nodes = new NodeFinder;

        foreach ($nodes->findInstanceOf($context, PropertyFetch::class) as $property) {
            if ($property->name instanceof Identifier && preg_match(self::SENSITIVE, $property->name->name) === 1) {
                $errors[] = "機微な値 {$property->name->name} をログに残さない";
            }
        }

        foreach ($nodes->findInstanceOf($context, MethodCall::class) as $call) {
            if ($call->name instanceof Identifier && $call->name->toLowerString() === 'getmessage') {
                $errors[] = '例外のメッセージをログに残さない';
            }
        }

        return $errors;
    }
}
