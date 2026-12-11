<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Console\Scheduling\CallbackEvent;
use Illuminate\Console\Scheduling\Event;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Str;

it('3時30分に近い毎時0分の定期実行で、登録から30日以上たった未確認のユーザーだけを削除する', function () {
    User::factory()->unverified()->create(['created_at' => now()->subDays(31)]);
    $recent = User::factory()->unverified()->create(['created_at' => now()->subDays(29)]);
    $verified = User::factory()->create(['created_at' => now()->subDays(31)]);

    // 専用の cron は、短い間隔か長時間の処理に限られる（TADR-0017）ので、正解に含めない。
    $events = collect(app(Schedule::class)->events())->whereIn('expression', ['0 3 * * *', '0 4 * * *']);
    // 別プロセスで動かすと、テスト中のデータが見えない。
    $events->each(fn (Event $event) => $event instanceof CallbackEvent
        ? $event->run(app())
        : Artisan::call(Str::after((string) $event->command, "artisan' ")));

    expect(User::query()->pluck('id')->all())->toEqualCanonicalizing([$recent->id, $verified->id]);
});
