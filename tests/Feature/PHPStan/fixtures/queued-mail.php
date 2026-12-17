<?php

declare(strict_types=1);

namespace App\Services;

use App\Mail\AccountSecurityMail;
use Illuminate\Contracts\Cookie\QueueingFactory;
use Illuminate\Contracts\Mail\Mailer;
use Illuminate\Mail\MailManager;
use Illuminate\Support\Facades\Mail;

function mailing(Mailer $mailer, MailManager $manager, AccountSecurityMail $mail, QueueingFactory $cookies): void
{
    Mail::to('user@example.com')->send($mail);
    defer(fn () => Mail::to('user@example.com')->send($mail));
    $cookies->queue('name', 'value');

    Mail::to('user@example.com')->queue($mail);
    Mail::to('user@example.com')->later(60, $mail);
    Mail::queue($mail);
    Mail::later(60, $mail);
    $mailer->to('user@example.com')->queue($mail);
    $manager->later(60, $mail);
}
