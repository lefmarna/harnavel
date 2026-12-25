<?php

declare(strict_types=1);

namespace App\Services\Account;

use App\Services\Observability\ProductionExceptionNotifier;
use Illuminate\Auth\Events\Registered;
use Illuminate\Auth\Listeners\SendEmailVerificationNotification;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * 送信に失敗しても登録は済んでいるので、失敗は報告だけにして、確認メールを再送できる画面へ進ませる。
 */
class RegistrationVerificationMailer extends SendEmailVerificationNotification
{
    public function __construct(private readonly ProductionExceptionNotifier $exceptionNotifier) {}

    public function handle(Registered $event): void
    {
        try {
            parent::handle($event);
        } catch (Throwable $e) {
            Log::warning('Registration verification mail could not be sent.', ['exception_class' => $e::class]);
            $this->exceptionNotifier->report($e, request());
        }
    }
}
