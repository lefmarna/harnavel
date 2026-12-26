import { Form } from "@inertiajs/react";

import InputError from "@/components/input-error";
import TextLink from "@/components/text-link";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import AuthLayout from "@/layouts/auth-layout";
import { logout } from "@/routes";
import { send } from "@/routes/verification";
import type { StatusPageProps } from "@/types";

export default function VerifyEmail({ status }: StatusPageProps) {
  return (
    <AuthLayout>
      {status === "verification-link-sent" && (
        <div className="mb-4 text-center text-sm font-medium text-green-600 dark:text-green-400">
          登録時に入力したメールアドレス宛に、新しい認証リンクを送信しました。
        </div>
      )}

      <Form {...send.form()} className="space-y-6 text-center">
        {({ errors, processing }) => (
          <>
            <Button disabled={processing} variant="secondary">
              {processing && <Spinner />}
              認証メールを再送する
            </Button>

            <InputError message={errors.verification} />

            <TextLink href={logout()} className="mx-auto block text-sm">
              ログアウト
            </TextLink>
          </>
        )}
      </Form>
    </AuthLayout>
  );
}
