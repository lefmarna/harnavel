<?php

declare(strict_types=1);

namespace App\Http\Middleware;

use App\Models\User;
use Illuminate\Auth\Middleware\RequirePassword;

/**
 * 資格情報を1つも持たないユーザーは、素の RequirePassword では最初の資格情報を登録する画面に
 * 到達できないので確認を省く。Google ログインの設定が欠けていても、Google 連携済みなら省かない（TADR-0013）。
 */
final class RequirePasswordWhenSet extends RequirePassword
{
    /**
     * 親の handle() は数値文字列も受けるが、ここで int にキャストしても比較結果は変わらず、
     * キャストを除いた等価なミュータントが残る。
     */
    protected function shouldConfirmPassword($request, $passwordTimeoutSeconds = null): bool
    {
        $user = $request->user();

        if ($user instanceof User && $user->password === null && $user->google_id === null && $user->passkeys()->doesntExist()) {
            return false;
        }

        return parent::shouldConfirmPassword($request, $passwordTimeoutSeconds);
    }
}
