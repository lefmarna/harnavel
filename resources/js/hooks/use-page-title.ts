import { usePage } from "@inertiajs/react";

import type { SharedData } from "@/types";

export function usePageTitle(): string {
  const { seo, appDisplayName } = usePage<SharedData>().props;

  return seo.title ? `${seo.title} - ${appDisplayName}` : appDisplayName;
}
