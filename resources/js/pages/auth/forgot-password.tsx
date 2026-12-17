import { Form } from "@inertiajs/react";

import InputError from "@/components/input-error";
import TextLink from "@/components/text-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import AuthLayout from "@/layouts/auth-layout";
import { login } from "@/routes";
import { email } from "@/routes/password";
import type { StatusPageProps } from "@/types";

export default function ForgotPassword({ status }: StatusPageProps) {
  return (
    <AuthLayout>
      {status && (
        <div className="mb-4 text-center text-sm font-medium text-green-600 dark:text-green-400">
          {status}
        </div>
      )}

      <div className="space-y-6">
        <Form {...email.form()}>
          {({ processing, errors }) => (
            <>
              <div className="grid gap-2">
                <Label htmlFor="email">メールアドレス</Label>
                <Input
                  id="email"
                  type="email"
                  name="email"
                  autoComplete="off"
                  autoFocus
                  placeholder="you@example.com"
                />

                <InputError message={errors.email} />
              </div>

              <div className="my-6 flex items-center justify-start">
                <Button
                  className="w-full"
                  disabled={processing}
                  data-test="email-password-reset-link-button"
                >
                  {processing && <Spinner />}
                  パスワード再設定リンクを送信
                </Button>
              </div>
            </>
          )}
        </Form>

        <div className="space-x-1 text-center text-sm text-muted-foreground">
          <span>ログイン画面に戻る</span>
          <TextLink href={login()}>ログイン</TextLink>
        </div>
      </div>
    </AuthLayout>
  );
}
