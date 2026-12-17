import type { SecurityPageProps, SharedProps } from "./page-props";

export type Auth = SharedProps["auth"];

export type User = NonNullable<Auth["user"]>;

export type Passkey = SecurityPageProps["passkeys"][number];

export type SeoData = {
  title?: string | null;
  description?: string | null;
  robots?: string;
  googlebot?: string;
  image?: string;
  imageAlt?: string;
  url?: string;
  type?: "website" | "article";
};

export type SharedData = SharedProps & {
  seo: SeoData;
};
