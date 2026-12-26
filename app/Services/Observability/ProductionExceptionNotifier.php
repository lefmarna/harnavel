<?php

declare(strict_types=1);

namespace App\Services\Observability;

use App\Support\SensitiveUrl;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use PDOException;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\Mailer\Exception\TransportExceptionInterface;
use Throwable;

class ProductionExceptionNotifier
{
    public function report(Throwable $exception, ?Request $request = null): void
    {
        try {
            $webhookUrl = config('observability.discord.webhook_url');

            if (! is_string($webhookUrl)
                || $webhookUrl === ''
                || ! $this->shouldNotify($exception)
                || ! $this->reserveNotificationSlot($exception, $request)) {
                return;
            }

            $payload = $this->payload($exception, $request);

            app()->terminating(fn () => $this->send($webhookUrl, $payload));
        } catch (Throwable $notifierException) {
            try {
                Log::warning('Discord exception notification was skipped.', [
                    'exception_class' => $notifierException::class,
                ]);
            } catch (Throwable) {
            }
        }
    }

    private function shouldNotify(Throwable $exception): bool
    {
        if (! app()->environment(['production', 'develop'])) {
            return false;
        }

        // 回数制限の拒否は総当たりや大量登録の兆候なので、500系でなくても知らせる。
        return $exception instanceof ThrottleRequestsException || $this->statusCode($exception) >= 500;
    }

    private function reserveNotificationSlot(Throwable $exception, ?Request $request): bool
    {
        $seconds = Config::integer('observability.discord.deduplication_seconds');

        if ($seconds < 1) {
            return true;
        }

        try {
            return Cache::add($this->deduplicationKey($exception, $request), $exception::class, $seconds);
        } catch (Throwable) {
            return true;
        }
    }

    /**
     * @param  array<string, mixed>  $payload
     */
    private function send(string $webhookUrl, array $payload): void
    {
        try {
            Http::timeout(Config::float('observability.discord.timeout'))
                ->connectTimeout(Config::float('observability.discord.connect_timeout'))
                ->post($webhookUrl, $payload)
                ->throw();
        } catch (Throwable $exception) {
            Log::warning('Discord exception notification failed.', [
                'exception_class' => $exception::class,
            ]);
        }
    }

    /**
     * @return array{content: string, embeds: list<array<string, mixed>>}
     */
    private function payload(Throwable $exception, ?Request $request): array
    {
        $appName = Config::string('app.name');
        $requestId = $this->requestId($request);
        $title = ucfirst(app()->environment()).' exception';

        return [
            'content' => sprintf('[%s][%s] %s: %s', $appName, $requestId, $title, $exception::class),
            'embeds' => [
                [
                    'title' => $title,
                    'color' => 15_141_160,
                    'fields' => $this->fields([
                        'app' => $appName,
                        'request_id' => $requestId,
                        'environment' => app()->environment(),
                        'status' => $this->statusCode($exception),
                        'exception' => $exception::class,
                        'method' => $request?->method(),
                        'url' => $request !== null ? SensitiveUrl::redact($request) : null,
                        'route' => $request?->route()?->getName(),
                        'ip' => $request?->ip(),
                        'user_agent' => $this->userAgent($request),
                        'user_id' => $this->userId(),
                        'file' => $exception->getFile().':'.$exception->getLine(),
                    ]),
                ],
            ],
        ];
    }

    /**
     * @param  array<string, string|int|null>  $values
     * @return list<array{name: string, value: string, inline: bool}>
     */
    private function fields(array $values): array
    {
        $fields = [];

        foreach ($values as $name => $value) {
            if ($value === null || $value === '') {
                continue;
            }

            $fields[] = [
                'name' => $name,
                // Discord のフィールド値上限は1024文字。Str::limit が付ける省略記号のぶんを引く。
                // 文字コードの壊れた User-Agent などが混ざると JSON にできず、通知ごと失われる。
                'value' => Str::limit(mb_scrub((string) $value), 1021),
                'inline' => true,
            ];
        }

        return $fields;
    }

    private function deduplicationKey(Throwable $exception, ?Request $request): string
    {
        $isMailFailure = $exception instanceof TransportExceptionInterface;

        $hash = hash('sha256', implode('|', [
            app()->environment(),
            $exception::class,
            // DB の例外は値ごとに、SMTP の応答は宛先ごとにメッセージが変わるため、同じ経路の障害としてまとめる。
            $exception instanceof PDOException || $isMailFailure ? null : hash('sha256', $exception->getMessage()),
            // 回数制限はパスの ID を変えれば別キーになり、メール送信の失敗は利用者ごとのパスで分かれるので、
            // ルートのテンプレートでまとめる。
            $exception instanceof ThrottleRequestsException || $isMailFailure ? $request?->route()?->uri() : $request?->path(),
            $request?->route()?->getName(),
        ]));

        return "observability:discord-exception:{$hash}";
    }

    private function statusCode(Throwable $exception): int
    {
        return $exception instanceof HttpExceptionInterface
            ? $exception->getStatusCode()
            : 500;
    }

    private function requestId(?Request $request): string
    {
        $requestId = $request?->attributes->get('request_id');

        return is_string($requestId) && $requestId !== '' ? $requestId : 'unavailable';
    }

    private function userAgent(?Request $request): ?string
    {
        $userAgent = $request?->userAgent();

        return is_string($userAgent) ? Str::limit($userAgent, 200) : null;
    }

    private function userId(): int|string|null
    {
        return Auth::hasUser() ? Auth::id() : null;
    }
}
