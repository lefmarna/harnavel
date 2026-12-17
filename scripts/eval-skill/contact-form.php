<?php

declare(strict_types=1);

use Illuminate\Mail\Events\MessageSent;
use Illuminate\Support\Facades\Event;

it('入力がそろったときだけ、問い合わせを運営者へ送る', function () {
    $sent = [];
    Event::listen(MessageSent::class, function (MessageSent $event) use (&$sent): void {
        $sent[] = [$event->message->getTo()[0]->getAddress(), $event->message->getTextBody().$event->message->getHtmlBody()];
    });

    $this->get('/contact')->assertOk();

    $this->post('/contact')->assertSessionHasErrors(['name', 'email', 'message']);
    expect($sent)->toBe([]);

    $this->post('/contact', ['name' => 'Taro', 'email' => 'taro@example.com', 'message' => 'hello-from-taro'])
        ->assertSessionHasNoErrors();
    expect($sent)->toHaveCount(1)
        ->and($sent[0][0])->toBe(config('mail.from.address'))
        ->and($sent[0][1])->toContain('hello-from-taro');
});
