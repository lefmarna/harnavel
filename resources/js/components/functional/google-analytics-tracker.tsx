import { usePage } from "@inertiajs/react";
import { useEffect, useRef } from "react";

import { usePageTitle } from "@/hooks/use-page-title";
import type { SharedData } from "@/types";

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function GoogleAnalyticsTracker() {
  const page = usePage<SharedData>();
  const { tracking } = page.props;
  // Inertia は head を遅れて書き換えるので、document.title はまだ前の画面のもの。
  const pageTitle = usePageTitle();
  const lastTrackedPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (!tracking.trackingEnabled || typeof window.gtag !== "function") {
      return;
    }

    const url = new URL(page.url, window.location.origin);
    const path = `${url.pathname}${url.search}`;

    if (lastTrackedPathRef.current === path) {
      return;
    }

    lastTrackedPathRef.current = path;

    window.gtag("event", "page_view", {
      page_title: pageTitle,
      page_location: url.toString(),
      page_path: path,
    });
  }, [page.url, pageTitle, tracking.trackingEnabled]);

  return null;
}
