// PHP の @return から作る。手で直さず、`mise run page-props` で作り直す。

export type SharedProps = {
  name: string;
  url: string;
  currentUrl: string;
  appDisplayName: string;
  appDescription: string;
  defaultRobots: string;
  passkeyAllowedOrigins: Array<string>;
  auth: {
    user: {
      id: number;
      name: string;
      email: string;
      avatar: string | null;
      email_verified_at: string | null;
      created_at: string | null;
      updated_at: string | null;
    } | null;
    hasPassword: boolean;
  };
  tracking: {
    trackingEnabled: boolean;
    adsEnabled: boolean;
    adsensePublisherId: string | null;
    adsTestMode: boolean;
  };
  sidebarOpen: boolean;
  flash: {
    status: string | null;
    error: string | null;
  };
};

export type ConfirmPasswordPageProps = {
  hasPasskeys: boolean;
  canConfirmWithGoogle: boolean;
  error: string | null;
  seo: {
    title: string;
    description: string;
    robots: string;
  };
};

export type EmailLinkPageProps = {
  status: "confirm";
  actionUrl: string;
  email: string;
  seo: {
    title: string;
    description: string;
    robots: string;
  };
} | {
  status: "success" | "error";
  seo: {
    title: string;
    description: string;
    robots: string;
  };
};

export type LoginPageProps = {
  canResetPassword: boolean;
  canRegister: boolean;
  canGoogleLogin: boolean;
  error: string | null;
  status: string | null;
  seo: {
    title: string;
    description: string;
    robots: string;
  };
};

export type ResetPasswordPageProps = {
  email: string;
  token: string;
  seo: {
    title: string;
    description: string;
    robots: string;
  };
};

export type StatusPageProps = {
  status: string | null;
  seo: {
    title: string;
    description: string;
    robots: string;
  };
};

export type ServerErrorPageProps = {
  requestId: string | null;
  seo: {
    title: string;
    description: string;
    robots: string;
  };
};

export type ProfilePageProps = {
  mustVerifyEmail: boolean;
  status: string | null;
  seo: {
    title: string;
    description: string;
    robots: string;
  };
};

export type SecurityPageProps = {
  canManagePasskeys: boolean;
  canRegisterPasskey: boolean;
  passkeys: Array<{
    id: number;
    name: string;
    authenticator: string | null;
    created_at_diff: string;
    last_used_at_diff: string | null;
  }>;
  googleLinked: boolean;
  canUnlinkGoogle: boolean;
  seo: {
    title: string;
    description: string;
    robots: string;
  };
};

export type StaticPageProps = {
  seo: {
    title: string;
    description: string;
    robots?: string;
  };
};

export type WelcomePageProps = {
  canRegister: boolean;
  seo: {
    title: string;
    description: string;
  };
};
