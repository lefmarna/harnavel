<?php

declare(strict_types=1);

namespace App\Services\GoogleAuth;

use App\Exceptions\GoogleAuthException;
use App\Exceptions\GoogleLinkConfirmationPendingException;
use App\Mail\LinkGoogleAccountMail;
use App\Models\User;
use App\Repositories\User\UserRepositoryContract;
use App\Services\Account\SecurityNotifier;
use App\Support\EmailAddress;
use App\Support\SignedPayloadLink;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class GoogleAuthService implements GoogleAuthServiceContract
{
    public function __construct(
        private readonly UserRepositoryContract $userRepository,
        private readonly SecurityNotifier $securityNotifier,
    ) {}

    public function findOrCreate(string $googleId, string $email, ?string $name): User
    {
        $signIn = fn (): User => DB::transaction(fn (): User => $this->findOrCreateWithinTransaction(
            $googleId,
            EmailAddress::normalize($email),
            $this->normalizeName($name, $email),
        ), attempts: 5);

        try {
            try {
                return $signIn();
            } catch (UniqueConstraintViolationException) {
                // まだ無い行はロックできるとは限らない（READ COMMITTED など）。同時に作られたユーザーを探し直す。
                return $signIn();
            }
        } catch (GoogleLinkConfirmationPendingException $e) {
            $this->sendLinkConfirmationEmail($e->user, $e->googleId);

            throw $e;
        }
    }

    public function confirmLink(string $userId, string $googleId, string $email, string $sessionGeneration): bool
    {
        $linkedUser = null;

        try {
            $confirmed = DB::transaction(function () use ($userId, $googleId, $email, $sessionGeneration, &$linkedUser): bool {
                $user = $this->userRepository->find($userId, lock: true);

                if (! $user instanceof User) {
                    Log::warning('Google link confirmation failed because the user was not found.', [
                        'user_id' => $userId,
                    ]);

                    return false;
                }

                if (! EmailAddress::same($user->email, $email)) {
                    Log::warning('Google link confirmation failed because the email did not match.', [
                        'user_id' => $userId,
                    ]);

                    return false;
                }

                if ($user->google_id === $googleId) {
                    return true;
                }

                if ($user->google_id !== null) {
                    Log::warning('Google link confirmation failed because a different Google account is already linked.', [
                        'user_id' => $userId,
                    ]);

                    return false;
                }

                // 送った後にセッションを失効させていれば、解除した連携を古いリンクで戻させない（TADR-0016）。
                if ((string) $user->session_generation !== $sessionGeneration) {
                    Log::warning('Google link confirmation failed because the sessions were revoked after the link was sent.', [
                        'user_id' => $userId,
                    ]);

                    return false;
                }

                $revokesExistingCredentials = $user->email_verified_at === null;

                if ($revokesExistingCredentials) {
                    $user->reclaimForEmailOwner();
                }

                $user->google_id = $googleId;
                $this->userRepository->save($user);

                Log::info('Google account was linked.', [
                    'user_id' => $user->getKey(),
                    'existing_credentials_revoked' => $revokesExistingCredentials,
                ]);

                $linkedUser = $user;

                return true;
            });
        } catch (UniqueConstraintViolationException) {
            // 同じ Google アカウントが、別のユーザーに連携されている。
            return false;
        }

        if ($linkedUser instanceof User) {
            $this->securityNotifier->notify($linkedUser, 'google_linked');
        }

        return $confirmed;
    }

    private function findOrCreateWithinTransaction(string $googleId, string $email, string $name): User
    {
        $candidates = $this->userRepository->findCandidates($googleId, $email, lock: true);

        // Google ID が一致するユーザーがいなければ、残る候補はメールアドレスが一致したユーザー。
        $user = $candidates->firstWhere('google_id', $googleId)
            ?? $candidates->first()
            ?? new User(['name' => $name, 'email' => $email, 'google_id' => $googleId]);

        if ($user->google_id === null) {
            throw new GoogleLinkConfirmationPendingException($user, $googleId);
        }

        if ($user->google_id !== $googleId) {
            throw new GoogleAuthException(__('auth.google.email_taken'));
        }

        // Google ID の一致はログインの根拠になるが、メールの所有を示すのは同じアドレスのときだけ。
        // 違うアドレスを確認済みにしたり、本人が設定画面で変えたアドレスを書き戻したりしない。
        if (EmailAddress::same($user->email, $email)) {
            $user->email_verified_at ??= now()->toImmutable();
            $user->email = EmailAddress::normalize($user->email);
        }

        $this->userRepository->save($user);

        return $user;
    }

    private function sendLinkConfirmationEmail(User $user, string $googleId): void
    {
        $signedUrl = SignedPayloadLink::make('auth.google.link.verify', now()->addHour(), $user->id, [
            'google_id' => $googleId,
            'email' => $user->email,
            'session_generation' => (string) $user->session_generation,
        ]);

        Mail::to($user->email)->send(new LinkGoogleAccountMail($user, $signedUrl));
    }

    private function normalizeName(?string $name, string $email): string
    {
        $trimmed = preg_replace('/^\s++|\s++$/u', '', (string) $name) ?? '';

        return $trimmed !== '' ? $trimmed : $email;
    }
}
