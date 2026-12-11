<?php

declare(strict_types=1);

namespace App\Models {
    function outsideTheRule(User $user): void
    {
        $user->save();
    }
}

namespace App\Repositories\User {
    use App\Models\User;

    function outsideTheRule(User $user): void
    {
        $user->save();
        User::query();
    }
}

namespace Database\Seeders {
    use App\Models\User;

    function outsideTheRule(User $user): void
    {
        $user->save();
        User::query();
    }
}

namespace App\Services {
    use App\Models\FixtureModelWithoutRepository;
    use App\Models\User;

    function insideTheRule(User $user, ?User $nullable, FixtureModelWithoutRepository $other): void
    {
        $user->save();
        $nullable?->delete();
        User::query();
        $user->getKey();
        $user->passkeys()->count();
        $user->revokeSessions();
        $other->save();
        FixtureModelWithoutRepository::query();
    }
}

namespace {
    use App\Models\User;
    use Illuminate\Database\Migrations\Migration;

    User::query();

    new class extends Migration
    {
        public function up(): void
        {
            User::query();
        }
    };
}
