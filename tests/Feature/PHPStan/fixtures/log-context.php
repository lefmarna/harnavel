<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\Log;
use Psr\Log\LoggerInterface;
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

function otherWaysToLog(User $user, Throwable $e, LoggerInterface $logger, ?LoggerInterface $nullable): void
{
    Log::channel('daily')->info('Account was deleted.', ['user_id' => $user->getKey()]);
    logger()->info('Account was deleted.');
    logger('Account was deleted.');
    Log::log('info', 'Account was deleted.', ['user_id' => $user->getKey()]);
    Log::shareContext(['user_id' => $user->getKey()]);

    Log::channel('daily')->info($e->getMessage());
    logger()->warning('Delivery failed.', ['reason' => $e->getMessage()]);
    logger('送信に失敗しました。');
    info('Delivery failed.', ['recipient' => $user->email]);
    $logger->error("Delivery failed: {$e->getMessage()}");
    $nullable?->error("Delivery failed: {$e->getMessage()}");
    Log::log('info', 'Delivery failed.', ['email' => 'x']);
    Log::shareContext(['email' => 'x']);
    Log::withContext(['user' => $user]);
}

function personalNames(User $user, ?User $nullable, Role $role): void
{
    Log::info('Role was assigned.', ['role' => $role->name]);

    Log::info('Profile was updated.', ['label' => $user->name]);
    Log::info('Profile was updated.', ['label' => $nullable?->name]);
    Log::info('Profile was updated.', ['label' => $nullable?->email]);
}

final class Role
{
    public string $name = 'admin';
}
