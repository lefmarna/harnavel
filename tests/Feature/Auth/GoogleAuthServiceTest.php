<?php

declare(strict_types=1);

use App\Exceptions\GoogleAuthException;
use App\Exceptions\GoogleLinkConfirmationPendingException;
use App\Mail\LinkGoogleAccountMail;
use App\Models\User;
use App\Repositories\User\EloquentUserRepository;
use App\Repositories\User\UserRepositoryContract;
use App\Services\GoogleAuth\GoogleAuthService;
use App\Support\EmailAddress;
use Illuminate\Database\QueryException;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Tests\Support\FakeUserRepository;

mutates(EmailAddress::class, GoogleAuthService::class);

describe('Google 認証サービス', function () {
    it('新規ユーザーを作成する', function () {
        $service = app(GoogleAuthService::class);

        $user = $service->findOrCreate('google-123', 'new@example.com', 'New User');

        expect($user->google_id)->toBe('google-123')
            ->and($user->email)->toBe('new@example.com')
            ->and($user->name)->toBe('New User')
            ->and($user->email_verified_at)->not->toBeNull();

        $this->assertDatabaseHas('users', [
            'google_id' => 'google-123',
            'email' => 'new@example.com',
            'name' => 'New User',
        ]);
    });

    it('Google プロフィール名が null、空、空白のみ、UTF-8 として不正のときは email を name に使う', function (?string $blankName) {
        $service = app(GoogleAuthService::class);

        $user = $service->findOrCreate('google-blank', 'blank@example.com', $blankName);

        expect($user->name)->toBe('blank@example.com');

        $this->assertDatabaseHas('users', [
            'google_id' => 'google-blank',
            'email' => 'blank@example.com',
            'name' => 'blank@example.com',
        ]);
    })->with([
        'null' => [null],
        'empty string' => [''],
        'ascii whitespace' => ['   '],
        'unicode whitespace' => ["\u{3000}\u{3000}"],
        'UTF-8 として不正' => ["\xB1\x31"],
    ]);

    it('既存メールユーザーには確認メールを送信し即時連携せず、URL に連携 payload を含める', function () {
        Mail::fake();

        $existing = User::factory()->create([
            'email' => 'existing@example.com',
            'google_id' => null,
            'session_generation' => 3,
        ]);

        $service = app(GoogleAuthService::class);

        expect(fn () => $service->findOrCreate('google-456', 'existing@example.com', 'Existing User'))
            ->toThrow(GoogleLinkConfirmationPendingException::class);

        $this->assertDatabaseHas('users', [
            'id' => $existing->id,
            'google_id' => null,
        ]);

        Mail::assertSent(LinkGoogleAccountMail::class, function (LinkGoogleAccountMail $mail) use ($existing): bool {
            $parts = parse_url($mail->url);
            expect($parts['path'] ?? null)->toBe('/auth/google/link/verify/'.$existing->getKey());

            parse_str((string) ($parts['query'] ?? ''), $query);

            expect($query)
                ->toHaveKeys(['expires', 'payload', 'signature'])
                ->and($query['payload'])->toBeString()->not->toBeEmpty();

            $payload = json_decode(Crypt::decryptString($query['payload']), true, flags: JSON_THROW_ON_ERROR);

            expect($payload)->toBe([
                'google_id' => 'google-456',
                'email' => 'existing@example.com',
                'session_generation' => '3',
            ]);

            return true;
        });
    });

    it('lowercase usernamesが無効なら lowercase のGoogleメールでも mixed-case メールの既存ユーザーに確認メールを送信し casing を維持する', function () {
        Mail::fake();
        config(['fortify.lowercase_usernames' => false]);

        $existing = User::factory()->create([
            'email' => 'Test.User@Example.COM',
            'google_id' => null,
        ]);

        $service = app(GoogleAuthService::class);

        expect(fn () => $service->findOrCreate('google-mixed-case', 'test.user@example.com', 'Existing User'))
            ->toThrow(GoogleLinkConfirmationPendingException::class);

        expect(User::query()->sole()->email)->toBe('Test.User@Example.COM')
            ->and(User::query()->sole()->google_id)->toBeNull()
            ->and(User::query()->count())->toBe(1);

        Mail::assertSent(LinkGoogleAccountMail::class);
    });

    it('lowercase usernamesが有効でレガシーな大小混在メールの既存ユーザーがいる場合も連携確認待ちになる', function () {
        Mail::fake();
        config(['fortify.lowercase_usernames' => true]);

        $existing = User::factory()->create([
            'email' => 'Mixed.Case@Example.COM',
            'google_id' => null,
        ]);

        $service = app(GoogleAuthService::class);

        expect(fn () => $service->findOrCreate('google-legacy-mixed', 'mixed.case@example.com', 'Legacy User'))
            ->toThrow(GoogleLinkConfirmationPendingException::class);

        expect(User::query()->count())->toBe(1)
            ->and(User::query()->sole()->email)->toBe('Mixed.Case@Example.COM')
            ->and(User::query()->sole()->google_id)->toBeNull();

        Mail::assertSent(LinkGoogleAccountMail::class);
    });

    it('変わったところのない連携済みユーザーは、何も変えずにログインさせる', function () {
        $existing = User::factory()->create([
            'google_id' => 'google-789',
            'email' => 'googleuser@example.com',
            'email_verified_at' => now()->subDay(),
        ])->refresh();
        $attributes = $existing->getAttributes();

        $user = app(GoogleAuthService::class)->findOrCreate('google-789', 'googleuser@example.com', 'Google User');

        expect($user->is($existing))->toBeTrue()
            ->and($existing->refresh()->getAttributes())->toBe($attributes);
        $this->assertDatabaseCount('users', 1);
    });

    it('google_id 未連携の既存ユーザーは email_verified_at が null でも確認メール待ちにする', function () {
        Mail::fake();

        $existing = User::factory()->unverified()->create([
            'email' => 'unverified@example.com',
            'google_id' => null,
        ]);

        $service = app(GoogleAuthService::class);

        expect(fn () => $service->findOrCreate('google-abc', 'unverified@example.com', 'Unverified User'))
            ->toThrow(GoogleLinkConfirmationPendingException::class);

        expect($existing->fresh())
            ->google_id->toBeNull()
            ->email_verified_at->toBeNull();

        Mail::assertSent(LinkGoogleAccountMail::class);
    });

    it('別の google_id がすでに連携済みの場合 GoogleAuthException を投げる', function () {
        User::factory()->create([
            'email' => 'linked@example.com',
            'google_id' => 'old-google-id',
        ]);

        $service = app(GoogleAuthService::class);

        expect(fn () => $service->findOrCreate('new-google-id', 'linked@example.com', 'User'))
            ->toThrow(GoogleAuthException::class, 'このメールアドレスは別のGoogleアカウントに連携済みです。');
    });

    it('連携済みの Google ID なら、Google のメールアドレスを別のユーザーが使っていてもそのユーザーでログインする', function () {
        $other = User::factory()->create([
            'google_id' => null,
            'email' => 'y@example.com',
        ]);
        $linked = User::factory()->create([
            'google_id' => 'google-X',
            'email' => 'x@example.com',
        ]);

        $user = app(GoogleAuthService::class)->findOrCreate('google-X', 'y@example.com', 'User');

        expect($user->is($linked))->toBeTrue()
            ->and($linked->refresh()->email)->toBe('x@example.com')
            ->and($other->refresh()->google_id)->toBeNull();
    });

    it('confirmLink はメール未確認のアカウントへ連携してメール認証済みにし、既存のパスワード・パスキー・セッションを無効にする', function () {
        Log::spy();
        $existing = User::factory()->unverified()->create([
            'email' => 'confirm@example.com',
            'google_id' => null,
            'remember_token' => 'old-remember-token',
        ]);
        $existing->passkeys()->create([
            'name' => 'Attacker key',
            'credential_id' => 'credential-1',
            'credential' => ['id' => 'credential-1'],
        ]);

        expect(app(GoogleAuthService::class)->confirmLink((string) $existing->getKey(), 'google-confirm', 'confirm@example.com', '0'))->toBeTrue();

        $existing->refresh();

        expect($existing->google_id)->toBe('google-confirm')
            ->and($existing->email_verified_at)->not->toBeNull()
            ->and($existing->password)->toBeNull()
            ->and($existing->remember_token)->not->toBe('old-remember-token')
            ->and($existing->passkeys()->count())->toBe(0)
            ->and($existing->session_generation)->toBe(1);
        Log::shouldHaveReceived('info')->with('Google account was linked.', [
            'user_id' => $existing->getKey(),
            'existing_credentials_revoked' => true,
        ])->once();
    });

    it('confirmLink はメール確認済みのアカウントへ連携しても既存のパスワード・パスキー・セッションを維持する', function () {
        Log::spy();
        $existing = User::factory()->create([
            'email' => 'confirm@example.com',
            'google_id' => null,
            'remember_token' => 'old-remember-token',
        ]);
        $existing->passkeys()->create([
            'name' => 'MacBook Pro',
            'credential_id' => 'credential-1',
            'credential' => ['id' => 'credential-1'],
        ]);
        $password = $existing->password;

        expect(app(GoogleAuthService::class)->confirmLink((string) $existing->getKey(), 'google-confirm', 'confirm@example.com', '0'))->toBeTrue();

        $existing->refresh();

        expect($existing->password)->toBe($password)
            ->and($existing->remember_token)->toBe('old-remember-token')
            ->and($existing->passkeys()->count())->toBe(1)
            ->and($existing->session_generation)->toBe(0);
        Log::shouldHaveReceived('info')->with('Google account was linked.', [
            'user_id' => $existing->getKey(),
            'existing_credentials_revoked' => false,
        ])->once();
    });

    it('confirmLink は payload email の casing が異なっても署名メールの対象ユーザーへ連携する', function () {
        $existing = User::factory()->unverified()->create([
            'email' => 'Confirm.User@Example.COM',
            'google_id' => null,
        ]);

        $service = app(GoogleAuthService::class);

        expect($service->confirmLink((string) $existing->getKey(), 'google-confirm', 'confirm.user@example.com', '0'))->toBeTrue();

        expect($existing->fresh())
            ->google_id->toBe('google-confirm')
            ->email->toBe('Confirm.User@Example.COM')
            ->email_verified_at->not->toBeNull();
    });

    it('confirmLink は署名メールの userId を lock 付きで取得する', function () {
        $existing = User::factory()->unverified()->create([
            'email' => 'confirm@example.com',
            'google_id' => null,
        ]);

        $foundId = null;
        $foundWithLock = false;

        $fakeRepo = new FakeUserRepository(
            find: function (string|int $id, bool $lock) use ($existing, &$foundId, &$foundWithLock): User {
                $foundId = $id;
                $foundWithLock = $lock;

                return $existing;
            },
            save: fn (User $user) => $user->save(),
        );

        app()->instance(UserRepositoryContract::class, $fakeRepo);
        $service = app(GoogleAuthService::class);

        expect($service->confirmLink((string) $existing->getKey(), 'google-confirm', 'confirm@example.com', '0'))->toBeTrue()
            ->and($foundId)->toBe((string) $existing->getKey())
            ->and($foundWithLock)->toBeTrue();
    });

    it('confirmLink は連携できないとき、何も変えずに理由を記録して false を返す', function (array $attributes, array $link, string $message) {
        $existing = User::factory()->unverified()->create([
            'email' => 'confirm@example.com',
            'google_id' => null,
            ...$attributes,
        ]);
        $link = [
            'userId' => (string) $existing->getKey(),
            'googleId' => 'google-confirm',
            'email' => 'confirm@example.com',
            'sessionGeneration' => '0',
            ...$link,
        ];
        Log::spy();

        expect(app(GoogleAuthService::class)->confirmLink(...$link))->toBeFalse();

        expect($existing->refresh())
            ->google_id->toBe($attributes['google_id'] ?? null)
            ->email_verified_at->toBeNull();
        Log::shouldHaveReceived('warning')->with($message, ['user_id' => $link['userId']])->once();
    })->with([
        '対象ユーザーがいない' => [[], ['userId' => '999999'], 'Google link confirmation failed because the user was not found.'],
        'メールアドレスが違う' => [[], ['email' => 'other@example.com'], 'Google link confirmation failed because the email did not match.'],
        '別の Google アカウントと連携済み' => [['google_id' => 'old-google'], [], 'Google link confirmation failed because a different Google account is already linked.'],
        '送った後にセッションを失効させた' => [['session_generation' => 1], [], 'Google link confirmation failed because the sessions were revoked after the link was sent.'],
    ]);

    it('findOrCreate は findCandidates を行ロック付きで取得する', function () {
        $findCandidatesWithLock = false;
        $fakeRepo = new FakeUserRepository(
            findCandidates: function (string $googleId, string $email, bool $lock) use (&$findCandidatesWithLock): Collection {
                $findCandidatesWithLock = $lock;

                return collect();
            },
            save: fn (User $user) => $user->save(),
        );

        app()->instance(UserRepositoryContract::class, $fakeRepo);

        app(GoogleAuthService::class)->findOrCreate('lock-google', 'lock@example.com', 'Lock User');

        expect($findCandidatesWithLock)->toBeTrue();
    });

    it('探した後に同じ人が別のリクエストで登録されたら、探し直してそのユーザーを扱う', function (?string $googleId, ?string $exception) {
        Mail::fake();
        $existing = User::factory()->create(['email' => 'race@example.com', 'google_id' => $googleId]);
        $searches = 0;
        app()->instance(UserRepositoryContract::class, new FakeUserRepository(
            findCandidates: function (string $googleId, string $email) use (&$searches): Collection {
                return $searches++ === 0 ? collect() : (new EloquentUserRepository)->findCandidates($googleId, $email);
            },
            save: fn (User $user) => $user->save(),
        ));
        $signIn = fn (): User => app(GoogleAuthService::class)->findOrCreate('race-google', 'race@example.com', 'Race');

        $exception === null
            ? expect($signIn()->is($existing))->toBeTrue()
            : expect($signIn)->toThrow($exception);

        expect(User::query()->where('email', 'race@example.com')->count())->toBe(1);
        Mail::assertSent(LinkGoogleAccountMail::class, $exception === null ? 0 : 1);
    })->with([
        '同じ Google アカウントで登録された' => ['race-google', null],
        '同じメールアドレスで登録された' => [null, GoogleLinkConfirmationPendingException::class],
    ]);

    it('ほかの登録とのデッドロックは、5回まで試し直す', function (int $deadlocks, bool $succeeds) {
        $searches = 0;
        app()->instance(UserRepositoryContract::class, new FakeUserRepository(
            findCandidates: function () use (&$searches, $deadlocks): Collection {
                return $searches++ < $deadlocks
                    ? throw new QueryException('mysql', 'select', [], new PDOException('Deadlock found when trying to get lock'))
                    : collect();
            },
            save: function (): void {},
        ));
        $signIn = fn (): User => app(GoogleAuthService::class)->findOrCreate('deadlock-google', 'deadlock@example.com', 'New');

        // RefreshDatabase のトランザクションの中では、Laravel はデッドロックを試し直さない。
        DB::rollBack();

        $succeeds
            ? expect($signIn()->email)->toBe('deadlock@example.com')
            : expect($signIn)->toThrow(QueryException::class);

        DB::beginTransaction();
    })->with([
        '4回続いた後に作れたら、ログインさせる' => [4, true],
        '5回続いたら、失敗させる' => [5, false],
    ]);

    it('confirmLink は、別のユーザーに連携済みの Google アカウントを連携せず false を返す', function () {
        User::factory()->create(['google_id' => 'google-linked']);
        $user = User::factory()->create(['email' => 'confirm@example.com', 'google_id' => null]);

        expect(app(GoogleAuthService::class)->confirmLink((string) $user->getKey(), 'google-linked', 'confirm@example.com', '0'))->toBeFalse()
            ->and($user->refresh()->google_id)->toBeNull();
    });

    describe('既存 Google アカウントの同期', function () {
        it('既存 google_id ユーザーの email_verified_at が未設定の場合補完できる', function () {
            $existing = User::factory()->unverified()->create([
                'email' => 'unverified-google@example.com',
                'google_id' => 'unverified-google',
            ]);

            $service = app(GoogleAuthService::class);

            $user = $service->findOrCreate('unverified-google', 'unverified-google@example.com', 'Google User');

            expect($user->is($existing))->toBeTrue()
                ->and($existing->fresh()->email_verified_at)->not->toBeNull();
        });

        it('lowercase usernames が有効な場合既存 google_id ユーザーの email を lowercase に同期できる', function () {
            config(['fortify.lowercase_usernames' => true]);

            $existing = User::factory()->create([
                'email' => 'Mixed.User@Example.COM',
                'google_id' => 'mixed-google',
            ]);

            $service = app(GoogleAuthService::class);

            $user = $service->findOrCreate('mixed-google', 'Mixed.User@Example.COM', 'Google User');

            expect($user->is($existing))->toBeTrue()
                ->and($existing->fresh()->email)->toBe('mixed.user@example.com');
        });

        it('既存 google_id ユーザーのメールが Google と異なる場合は書き換えず確認済みにもしない', function (bool $lowercaseUsernames) {
            config(['fortify.lowercase_usernames' => $lowercaseUsernames]);

            $existing = User::factory()->unverified()->create([
                'email' => 'changed@example.com',
                'google_id' => 'changed-google',
            ]);

            $user = app(GoogleAuthService::class)->findOrCreate('changed-google', 'original@example.com', 'Google User');

            $existing->refresh();

            expect($user->is($existing))->toBeTrue()
                ->and($existing->email)->toBe('changed@example.com')
                ->and($existing->email_verified_at)->toBeNull();
        })->with([
            '小文字化あり' => [true],
            '小文字化なし' => [false],
        ]);

        it('lowercase usernames が無効でも大文字小文字だけ異なる未確認メールは確認済みにする', function () {
            config(['fortify.lowercase_usernames' => false]);

            $existing = User::factory()->unverified()->create([
                'email' => 'Mixed.User@Example.COM',
                'google_id' => 'mixed-google',
            ]);

            app(GoogleAuthService::class)->findOrCreate('mixed-google', 'mixed.user@example.com', 'Google User');

            $existing->refresh();

            expect($existing->email)->toBe('Mixed.User@Example.COM')
                ->and($existing->email_verified_at)->not->toBeNull();
        });
    });
});
