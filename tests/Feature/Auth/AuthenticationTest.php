<?php

declare(strict_types=1);

use App\Actions\Fortify\ResetUserPassword;
use App\Models\User;
use App\Repositories\User\UserRepositoryContract;
use App\Support\AccountLoginThrottle;
use Database\Factories\UserFactory;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Password;
use Tests\Support\FakeUserRepository;

mutates(AccountLoginThrottle::class, ResetUserPassword::class);

describe('ログイン', function () {
    it('ログイン画面から認証できる', function () {
        $user = User::factory()->create();

        $response = $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => UserFactory::DEFAULT_PASSWORD,
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(config('fortify.home'));
    });

    it('無効なパスワードでは認証できない', function () {
        $user = User::factory()->create();

        $this->post(route('login.store'), [
            'email' => $user->email,
            'password' => 'wrong-password',
        ])->assertSessionHasErrors(['email' => 'ログイン用の認証情報が正しくありません。再度お試しください。']);

        $this->assertGuest();
    });

    it('ログアウトできる', function () {
        $user = User::factory()->create();

        $response = $this->actingAs($user)->post(route('logout'));

        $this->assertGuest();
        $response->assertRedirect(route('home'));
    });

    it('同じアカウントと接続元からのログインは1分に5回までに制限される', function () {
        $user = User::factory()->create();

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->post(route('login.store'), ['email' => $user->email, 'password' => 'wrong-password']);
        }

        $this->post(route('login.store'), ['email' => $user->email, 'password' => UserFactory::DEFAULT_PASSWORD])
            ->assertTooManyRequests();
        $this->withServerVariables(['REMOTE_ADDR' => '192.0.2.1'])
            ->post(route('login.store'), ['email' => $user->email, 'password' => UserFactory::DEFAULT_PASSWORD])
            ->assertRedirect(config('fortify.home'));
    });

    it('同じアカウントへのログイン失敗は IP が違っても1時間に20回までに制限される', function () {
        $user = User::factory()->create();

        for ($attempt = 1; $attempt <= 20; $attempt++) {
            $this->withServerVariables(['REMOTE_ADDR' => "192.0.2.{$attempt}"])
                ->post(route('login.store'), ['email' => $user->email, 'password' => 'wrong-password']);
        }

        $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.1'])
            ->post(route('login.store'), ['email' => $user->email, 'password' => UserFactory::DEFAULT_PASSWORD])
            ->assertTooManyRequests();
    });

    it('あるアカウントへのログイン失敗は、ほかのアカウントの上限に数えない', function () {
        $target = User::factory()->create();
        $other = User::factory()->create();

        for ($attempt = 1; $attempt <= 20; $attempt++) {
            $this->withServerVariables(['REMOTE_ADDR' => "192.0.2.{$attempt}"])
                ->post(route('login.store'), ['email' => $target->email, 'password' => 'wrong-password']);
        }

        $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.1'])
            ->post(route('login.store'), ['email' => $other->email, 'password' => UserFactory::DEFAULT_PASSWORD]);
        $this->assertAuthenticatedAs($other);
    });

    it('ログイン失敗は、入力した文字列ではなく該当するアカウントで数える', function () {
        $user = User::factory()->create(['email' => 'user@example.com']);
        app()->instance(UserRepositoryContract::class, new FakeUserRepository(findByEmail: fn (): User => $user));

        for ($attempt = 0; $attempt < 5; $attempt++) {
            $this->post(route('login.store'), ['email' => $user->email, 'password' => 'wrong-password']);
        }

        $this->post(route('login.store'), ['email' => 'alias@example.com', 'password' => 'wrong-password'])
            ->assertTooManyRequests();
        expect(AccountLoginThrottle::key('alias@example.com'))->toBe('account|user@example.com|');
    });

    // 形式を変えると、配備した時点で数えていた失敗を忘れ、制限中のアカウントを試し直せてしまう。
    it('アカウント単位の上限は、配備をまたいで同じキーで数える', function () {
        Cache::forever('login-throttle-generation|'.hash('sha256', 'user@example.com'), 'generation');

        expect(AccountLoginThrottle::key('User@Example.com'))->toBe('account|user@example.com|generation')
            ->and(AccountLoginThrottle::key('other@example.com'))->toBe('account|other@example.com|');
    });

    it('ログインに成功した試行はアカウント単位の上限に数えない', function () {
        $user = User::factory()->create();

        for ($attempt = 1; $attempt <= 19; $attempt++) {
            $this->withServerVariables(['REMOTE_ADDR' => "192.0.2.{$attempt}"])
                ->post(route('login.store'), ['email' => $user->email, 'password' => 'wrong-password']);
        }

        $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.1'])
            ->post(route('login.store'), ['email' => $user->email, 'password' => UserFactory::DEFAULT_PASSWORD]);
        $this->assertAuthenticatedAs($user);
        $this->post(route('logout'));

        expect($this->withServerVariables(['REMOTE_ADDR' => '198.51.100.2'])
            ->post(route('login.store'), ['email' => $user->email, 'password' => 'wrong-password'])
            ->getStatusCode())->not->toBe(429);

        expect($this->withServerVariables(['REMOTE_ADDR' => '198.51.100.3'])
            ->post(route('login.store'), ['email' => $user->email, 'password' => 'wrong-password'])
            ->getStatusCode())->toBe(429);
    });

    it('パスワードを再設定するとアカウント単位のログイン制限を解除する', function () {
        $user = User::factory()->create();

        for ($attempt = 1; $attempt <= 20; $attempt++) {
            $this->withServerVariables(['REMOTE_ADDR' => "192.0.2.{$attempt}"])
                ->post(route('login.store'), ['email' => $user->email, 'password' => 'wrong-password']);
        }

        $this->post(route('password.update'), [
            'token' => Password::createToken($user),
            'email' => $user->email,
            'password' => 'new-password1',
            'password_confirmation' => 'new-password1',
        ])->assertSessionHasNoErrors();

        $this->withServerVariables(['REMOTE_ADDR' => '198.51.100.1'])
            ->post(route('login.store'), ['email' => $user->email, 'password' => 'new-password1'])
            ->assertRedirect();
        $this->assertAuthenticatedAs($user);
    });
});
