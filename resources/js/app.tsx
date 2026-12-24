import { createInertiaApp } from "@inertiajs/react";
import type { ReactNode } from "react";

import { GoogleAnalyticsTracker } from "@/components/functional";
import SeoHead from "@/components/seo-head";
import { initializeTheme } from "@/hooks/use-appearance";

import "../css/app.css";

function SeoWrapper({ children }: { children: ReactNode }) {
  return (
    <>
      <SeoHead />
      <GoogleAnalyticsTracker />
      {children}
    </>
  );
}

void createInertiaApp({
  layout: () => SeoWrapper,
  strictMode: true,
  progress: {
    color: "#4B5563",
  },
});

initializeTheme();
