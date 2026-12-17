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
    use Illuminate\Support\Facades\DB;

    function outsideTheRule(User $user): void
    {
        $user->save();
        User::query();
        DB::table('users');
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
    use Illuminate\Database\ConnectionInterface;
    use Illuminate\Support\Facades\DB;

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

    function queryingTables(ConnectionInterface $connection): void
    {
        DB::table('users');
        DB::table('users as u');
        DB::connection('mariadb')->table('users');
        $connection->table('users');
        DB::update('update `users` set name = null');
        DB::select('select * from passkeys inner join users on users.id = passkeys.user_id');
        DB::table('passkeys')->join('users', 'users.id', '=', 'passkeys.user_id');
        FixtureModelWithoutRepository::query()->leftJoin('users', 'users.id', '=', 'user_id');
        DB::table('fixture_model_without_repositories')->select('user')->where('user', 1);
        DB::select('select * from passkeys');
        DB::connection('user');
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
