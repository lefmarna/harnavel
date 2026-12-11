<?php

declare(strict_types=1);

use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Sequence;

it('ログインしている人だけに、新しい20人の名前を新しい順に見せる', function () {
    $viewer = User::factory()->create(['name' => 'viewer', 'created_at' => now()->subDays(2)]);
    User::factory()->count(21)->sequence(fn (Sequence $sequence): array => [
        'name' => sprintf('member-%02d', $sequence->index),
        'created_at' => now()->subDay()->addMinutes($sequence->index),
    ])->create();

    $this->get('/members')->assertRedirect(route('login'));

    $this->actingAs($viewer)
        ->get('/members')
        ->assertOk()
        ->assertSeeInOrder(array_map(fn (int $number): string => sprintf('member-%02d', $number), range(20, 1)))
        ->assertDontSee('member-00');
});
