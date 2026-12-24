<?php

declare(strict_types=1);

namespace App\Mail;

use Illuminate\Mail\Mailable;
use Illuminate\Support\Facades\Config;

class EmailChangedMail extends Mailable
{
    public function build(): self
    {
        $appName = Config::string('app.display_name');

        return $this
            ->subject(__('mail.email_changed.subject', ['app' => $appName]))
            ->view('emails.email_changed')
            ->with([
                'appName' => $appName,
                'profileUrl' => route('profile.edit'),
            ]);
    }
}
