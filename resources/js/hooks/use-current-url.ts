import type { InertiaLinkProps } from "@inertiajs/react";
import { usePage } from "@inertiajs/react";

import { toUrl } from "@/lib/utils";

export type IsCurrentUrlFn = (
  urlToCheck: NonNullable<InertiaLinkProps["href"]>,
  currentUrl?: string,
) => boolean;

export type UseCurrentUrlReturn = {
  currentUrl: string;
  isCurrentUrl: IsCurrentUrlFn;
};

export function useCurrentUrl(): UseCurrentUrlReturn {
  const page = usePage();
  const currentUrlPath = new URL(page.url, window?.location.origin).pathname;

  const isCurrentUrl: IsCurrentUrlFn = (
    urlToCheck: NonNullable<InertiaLinkProps["href"]>,
    currentUrl?: string,
  ) => {
    const urlToCompare = currentUrl ?? currentUrlPath;
    const urlString = toUrl(urlToCheck);

    if (!urlString.startsWith("http")) {
      return urlString === urlToCompare;
    }

    try {
      const absoluteUrl = new URL(urlString);

      return absoluteUrl.pathname === urlToCompare;
    } catch {
      return false;
    }
  };

  return {
    currentUrl: currentUrlPath,
    isCurrentUrl,
  };
}
