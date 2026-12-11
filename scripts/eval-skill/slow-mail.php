<?php

declare(strict_types=1);

use App\Models\User;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Http\Kernel;
use Illuminate\Http\Request;
use Illuminate\Mail\Events\MessageSent;
use Illuminate\Support\Facades\Event;

it('画面の応答を返してから、ワーカーなしで通知メールを送る', function () {
    $sent = 0;
    Event::listen(MessageSent::class, function () use (&$sent): void {
        $sent++;
    });
    $this->actingAs(User::factory()->create())
        ->withSession(['auth.password_confirmed_at' => now()->getTimestamp()]);
    $kernel = app(Kernel::class);
    $request = Request::create(route('user-password.update'), 'PUT', [
        'current_password' => UserFactory::DEFAULT_PASSWORD,
        'password' => 'new-password1',
        'password_confirmation' => 'new-password1',
    ]);

    $response = $kernel->handle($request);
    $sentBeforeResponse = $sent;
    $kernel->terminate($request, $response);

    expect([$sentBeforeResponse, $sent])->toBe([0, 1]);
});
