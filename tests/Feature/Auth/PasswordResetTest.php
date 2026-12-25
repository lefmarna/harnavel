<?php

declare(strict_types=1);

use App\Actions\Fortify\ResetUserPassword;
use App\Models\User;
use App\Repositories\User\UserRepositoryContract;
use App\Services\Observability\ProductionExceptionNotifier;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Database\Events\QueryExecuted;
use Illuminate\Database\Events\TransactionCommitted;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Password;
use Symfony\Component\Mailer\Exception\InvalidArgumentException;
use Symfony\Component\Mailer\Exception\TransportException;
use Symfony\Component\Mime\Exception\RfcComplianceException;
use Tests\Support\FakeUserRepository;

mutates(ResetUserPassword::class);

describe('パスワード再設定', function () {
    it('未登録や送信直後のメールアドレスにも送信時と同じ応答を返す', function (Closure $email) {
        Notification::fake();

        $this->from(route('password.request'))
            ->post(route('password.email'), ['email' => $email()])
            ->assertRedirect(route('password.request'))
            ->assertSessionHasNoErrors()
            ->assertSessionHas('status', '登録済みのメールアドレスであれば、パスワード再設定メールを送信しました。');
    })->with([
        '登録済み' => [fn (): string => User::factory()->create()->email],
        '未登録' => [fn (): string => 'unknown@example.com'],
        '送信直後で再送できない' => [function (): string {
            $user = User::factory()->create();
            Password::broker()->sendResetLink(['email' => $user->email]);

            return $user->email;
        }],
    ]);

    it('再設定メールを送れなくても送信時と同じ応答を返し、個人情報を含めずに失敗を記録して Discord へ知らせる', function (Throwable $exception) {
        config(['mail.default' => 'failing', 'mail.mailers.failing' => ['transport' => 'failing']]);
        Mail::extend('failing', fn () => throw $exception);
        Exceptions::fake();
        Log::spy();
        $this->mock(ProductionExceptionNotifier::class)
            ->shouldReceive('report')->once()->with($exception, Mockery::type(Request::class));

        $this->from(route('password.request'))
            ->post(route('password.email'), ['email' => User::factory()->create()->email])
            ->assertRedirect(route('password.request'))
            ->assertSessionHasNoErrors()
            ->assertSessionHas('status', '登録済みのメールアドレスであれば、パスワード再設定メールを送信しました。');

        Exceptions::assertNothingReported();
        Log::shouldHaveReceived('warning')->with('Password reset mail could not be sent.', [
            'exception_class' => $exception::class,
        ])->once();
    })->with([
        'メールサーバーの失敗' => fn () => new TransportException('550 <user@example.com> User unknown'),
        '送信処理の例外' => fn () => new InvalidArgumentException('failure'),
        'メール作成の例外' => fn () => new RfcComplianceException('failure'),
    ]);

    it('再設定の受付で DB に障害があれば 500 にする', function () {
        config(['auth.passwords.users.table' => 'missing_table']);

        $this->post(route('password.email'), ['email' => User::factory()->create()->email])
            ->assertInternalServerError();
    });

    it('bcrypt形式の文字列でパスワード再設定しても平文としてハッシュ化される', function () {
        Notification::fake();

        $user = User::factory()->create();
        $password = Hash::make('known-plain');

        $this->post(route('password.email'), ['email' => $user->email]);

        Notification::assertSentTo($user, ResetPassword::class, function ($notification) use ($user, $password) {
            $response = $this->post(route('password.update'), [
                'token' => $notification->token,
                'email' => $user->email,
                'password' => $password,
                'password_confirmation' => $password,
            ]);

            $response
                ->assertSessionHasNoErrors()
                ->assertRedirect(route('login'));

            $storedPassword = $user->refresh()->password;

            expect($storedPassword)
                ->not->toBe($password)
                ->and(Hash::check($password, $storedPassword))->toBeTrue()
                ->and(Hash::check('known-plain', $storedPassword))->toBeFalse();

            return true;
        });
    });

    it('無効なトークンではパスワードを再設定できない', function () {
        $user = User::factory()->create();

        $response = $this->post(route('password.update'), [
            'token' => 'invalid-token',
            'email' => $user->email,
            'password' => 'newpassword123',
            'password_confirmation' => 'newpassword123',
        ]);

        $response->assertSessionHasErrors('email');
    });

    it('再設定の失敗では、メールアドレスが登録済みかどうかを伝えない', function (Closure $email) {
        $this->post(route('password.update'), [
            'token' => 'invalid-token',
            'email' => $email(),
            'password' => 'new-password1',
            'password_confirmation' => 'new-password1',
        ])->assertSessionHasErrors(['email' => 'このパスワード再設定トークンは無効です。']);
    })->with([
        '登録済み' => [fn (): string => User::factory()->create()->email],
        '未登録' => [fn (): string => 'unknown@example.com'],
    ]);

    it('パスワードを再設定すると全端末のセッションを失効させる', function () {
        config(['session.driver' => 'database']);
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        $sessionId = loginFromNewDevice($user);
        $otherUsersSessionId = loginFromNewDevice($otherUser);

        forgetRequestState();
        $this->post(route('password.update'), [
            'token' => Password::createToken($user),
            'email' => $user->email,
            'password' => 'new-password1',
            'password_confirmation' => 'new-password1',
        ])->assertSessionHasNoErrors();

        visitProtectedPageFrom($sessionId)->assertRedirect(route('login'));
        visitProtectedPageFrom($otherUsersSessionId)->assertOk();
    });

    it('メール未確認のアカウントを再設定するとパスキーと Google 連携を外して確認済みにする', function () {
        Log::spy();
        $user = User::factory()->unverified()->create(['google_id' => 'registrant-google']);
        $user->passkeys()->create([
            'name' => '先に登録した第三者のパスキー',
            'credential_id' => 'registrant-credential',
            'credential' => [],
        ]);

        $this->post(route('password.update'), [
            'token' => Password::createToken($user),
            'email' => $user->email,
            'password' => 'owner-password1',
            'password_confirmation' => 'owner-password1',
        ])->assertSessionHasNoErrors()->assertRedirect(route('login'));

        $user->refresh();

        expect(Hash::check('owner-password1', $user->password))->toBeTrue()
            ->and($user->email_verified_at)->not->toBeNull()
            ->and($user->google_id)->toBeNull()
            ->and($user->passkeys()->count())->toBe(0);
        Log::shouldHaveReceived('info')->with('Unverified account credentials were revoked by password reset.', [
            'user_id' => $user->getKey(),
        ])->once();
    });

    it('再設定する利用者の行をロックし、渡された利用者にも確定した値を写す', function () {
        $user = User::factory()->create();
        $foundWithLock = false;
        app()->instance(UserRepositoryContract::class, new FakeUserRepository(
            find: function (string|int $id, bool $lock) use (&$foundWithLock): ?User {
                $foundWithLock = $lock;

                return User::query()->find($id);
            },
            save: fn (User $saved) => $saved->save(),
        ));

        app(ResetUserPassword::class)->reset($user, [
            'token' => Password::createToken($user),
            'password' => 'new-password1',
            'password_confirmation' => 'new-password1',
        ]);

        $saved = User::query()->findOrFail($user->getKey());

        expect($foundWithLock)->toBeTrue()
            ->and(Hash::check('new-password1', $saved->password))->toBeTrue()
            ->and($user->password)->toBe($saved->password)
            ->and($user->session_generation)->toBe($saved->session_generation)
            ->and($user->isDirty())->toBeFalse();
    });

    // 旧アドレス宛てのトークンで、変更後のアドレスまで所有を示したことにさせない。
    it('トークンを確かめた後にメールアドレスが変わっていたら再設定しない', function () {
        $user = User::factory()->unverified()->create(['email' => 'owner@example.com']);
        $password = $user->password;
        $token = Password::createToken($user);

        $changed = false;
        User::retrieved(function (User $retrieved) use (&$changed): void {
            if ($changed) {
                return;
            }

            $changed = true;
            DB::table('users')->where('id', $retrieved->getKey())->update(['email' => 'victim@example.com']);
        });

        $this->post(route('password.update'), [
            'token' => $token,
            'email' => 'owner@example.com',
            'password' => 'owner-password1',
            'password_confirmation' => 'owner-password1',
        ])->assertSessionHasErrors('email');

        $user->refresh();

        expect($user->email)->toBe('victim@example.com')
            ->and($user->email_verified_at)->toBeNull()
            ->and($user->password)->toBe($password);
    });

    it('トークンを確かめた後に本人がパスワードを変えていたら再設定しない', function () {
        $user = User::factory()->create();
        $token = Password::createToken($user);

        $changed = false;
        DB::listen(function (QueryExecuted $query) use (&$changed, $user): void {
            if ($changed || ! str_contains($query->sql, 'password_reset_tokens')) {
                return;
            }

            $changed = true;
            DB::table('users')->where('id', $user->getKey())->update(['password' => Hash::make('owner-password2')]);
            Password::deleteToken($user);
        });

        $this->post(route('password.update'), [
            'token' => $token,
            'email' => $user->email,
            'password' => 'attacker-password1',
            'password_confirmation' => 'attacker-password1',
        ])->assertSessionHasErrors(['email' => trans('passwords.token')]);

        expect(Hash::check('owner-password2', $user->refresh()->password))->toBeTrue();
    });

    // 使ったトークンが残ると、メールを旧アドレスへ戻したときに再利用できてしまう。
    it('再設定の直後にメールアドレスが変わっても使ったトークンを消す', function () {
        $user = User::factory()->unverified()->create(['email' => 'owner@example.com']);
        $token = Password::createToken($user);

        $changed = false;
        Event::listen(TransactionCommitted::class, function () use (&$changed, $user): void {
            if ($changed) {
                return;
            }

            $changed = true;
            DB::table('users')->where('id', $user->getKey())->update(['email' => 'changed@example.com']);
        });

        $this->post(route('password.update'), [
            'token' => $token,
            'email' => 'owner@example.com',
            'password' => 'owner-password1',
            'password_confirmation' => 'owner-password1',
        ])->assertSessionHasNoErrors();

        expect(DB::table('password_reset_tokens')->where('email', 'owner@example.com')->exists())->toBeFalse();
    });

    it('メール確認済みのアカウントを再設定してもパスキーと Google 連携を残す', function () {
        $user = User::factory()->create(['google_id' => 'owner-google']);
        $user->passkeys()->create([
            'name' => '本人のパスキー',
            'credential_id' => 'owner-credential',
            'credential' => [],
        ]);

        $this->post(route('password.update'), [
            'token' => Password::createToken($user),
            'email' => $user->email,
            'password' => 'owner-password1',
            'password_confirmation' => 'owner-password1',
        ])->assertSessionHasNoErrors()->assertRedirect(route('login'));

        $user->refresh();

        expect($user->google_id)->toBe('owner-google')
            ->and($user->passkeys()->count())->toBe(1);
    });

    it('長いメールアドレスでも DB キャッシュへ書き込んで再設定できる', function () {
        config(['cache.default' => 'database']);
        // 形式チェックは通り、キャッシュキーの列長 255 を超えうる長さ。
        $email = str_repeat('a', 64).'@'.str_repeat('b', 63).'.'.str_repeat('c', 62).'.'.str_repeat('d', 40).'.com';
        $user = User::factory()->create(['email' => $email]);

        $this->post(route('password.update'), [
            'token' => Password::createToken($user),
            'email' => $email,
            'password' => 'new-password1',
            'password_confirmation' => 'new-password1',
        ])->assertSessionHasNoErrors()->assertRedirect();
    });
});
