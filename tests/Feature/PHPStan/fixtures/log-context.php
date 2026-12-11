<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * @param  array<string, mixed>  $context
 */
function logging(User $user, Throwable $e, array $context, bool $failed): void
{
    Log::info('Account was deleted.', ['user_id' => $user->getKey(), 'exception_class' => $e::class]);
    Log::warning($failed ? 'Delivery failed.' : 'Delivery was skipped.');
    Log::info('Display name was changed.', ['name_changed' => true, 'name' => 'mail_driver']);

    Log::warning('送信に失敗しました。');
    Log::warning("Delivery failed: {$user->getKey()}");
    Log::warning('Delivery failed.', $context);
    Log::warning('Delivery failed.', ['recipient_email' => 'x']);
    Log::warning('Delivery failed.', ['recipient' => $user->email]);
    Log::warning('Delivery failed.', ['exception' => $e]);
    Log::warning('Delivery failed.', ['reason' => $e->getMessage()]);
}
