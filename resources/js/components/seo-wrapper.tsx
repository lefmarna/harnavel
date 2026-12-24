import type { ReactNode } from "react";

import { GoogleAnalyticsTracker } from "@/components/functional";
import SeoHead from "@/components/seo-head";

export default function SeoWrapper({ children }: { children: ReactNode }) {
  return (
    <>
      <SeoHead />
      <GoogleAnalyticsTracker />
      {children}
    </>
  );
}
