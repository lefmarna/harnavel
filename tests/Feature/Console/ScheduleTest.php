<?php

declare(strict_types=1);

use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;

describe('定期実行', function () {
    // XServer の cron は schedule:run を毎時0分にしか呼ばない（TADR-0017）。
    it('すべての処理を毎時0分に始める', function () {
        $events = collect(app(Schedule::class)->events());

        $missed = $events->reject(fn (Event $event): bool => str_starts_with($event->expression, '0 ') && ! $event->isRepeatable());

        expect($events)->not->toBeEmpty()
            ->and($missed->pluck('expression', 'command')->all())->toBe([]);
    });
});
