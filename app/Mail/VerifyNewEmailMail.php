<?php

declare(strict_types=1);

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Support\Facades\Config;

class VerifyNewEmailMail extends Mailable
{
    public function __construct(public readonly string $url) {}

    public function build(): self
    {
        $appName = Config::string('app.display_name');

        return $this
            ->subject(__('mail.verify_new_email.subject', ['app' => $appName]))
            ->view('emails.verify_new_email')
            ->with([
                'appName' => $appName,
                'url' => $this->url,
            ]);
    }
}
