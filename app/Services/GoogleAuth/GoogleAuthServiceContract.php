<?php

declare(strict_types=1);

namespace App\Services\GoogleAuth;

use App\Exceptions\GoogleAuthException;
use App\Exceptions\GoogleLinkConfirmationPendingException;
use App\Models\User;
use Illuminate\Database\QueryException;

interface GoogleAuthServiceContract
{
    /**
     * 既存の未連携メールと一致したときは確認メールを送信したうえで GoogleLinkConfirmationPendingException を投げる。
     *
     * @throws GoogleAuthException
     * @throws GoogleLinkConfirmationPendingException
     * @throws QueryException
     */
    public function findOrCreate(string $googleId, string $email, ?string $name): User;

    public function confirmLink(string $userId, string $googleId, string $email, string $sessionGeneration): bool;
}
