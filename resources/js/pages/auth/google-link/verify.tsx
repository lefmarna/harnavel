import { Link } from "@inertiajs/react";
import { Check, Link as LinkIcon, XCircle } from "lucide-react";

import EmailLinkStatus, { EmailLinkConfirmButton } from "@/components/email-link-status";
import { Button } from "@/components/ui/button";
import { login } from "@/routes";
import { google } from "@/routes/auth";
import type { EmailLinkPageProps } from "@/types";

export default function GoogleLinkVerify(props: EmailLinkPageProps) {
  if (props.status === "confirm") {
    return (
      <EmailLinkStatus
        status={props.status}
        icon={LinkIcon}
        message={`${props.email} にGoogleログインを連携します。問題なければ、下のボタンを押して完了してください。`}
      >
        <EmailLinkConfirmButton actionUrl={props.actionUrl}>
          Googleログインを連携する
        </EmailLinkConfirmButton>
      </EmailLinkStatus>
    );
  }

  if (props.status === "success") {
    return (
      <EmailLinkStatus
        status={props.status}
        icon={Check}
        message="Googleログインの連携手続きが完了しました。次回からはGoogleでログインできます。"
      >
        <Button
          type="button"
          className="w-full"
          onClick={() => {
            window.location.href = google.url();
          }}
        >
          Googleでログインする
        </Button>
      </EmailLinkStatus>
    );
  }

  return (
    <EmailLinkStatus
      status={props.status}
      icon={XCircle}
      message="Googleログインの連携に失敗しました。リンクが無効か、期限切れ、または現在のアカウント状態では連携できない可能性があります。"
    >
      <Button asChild className="w-full">
        <Link href={login().url}>ログイン画面へ戻る</Link>
      </Button>

      <a href={google.url()} className="text-sm underline underline-offset-4">
        Googleログインをやり直す
      </a>
    </EmailLinkStatus>
  );
}
