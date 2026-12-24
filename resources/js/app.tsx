import { createInertiaApp } from "@inertiajs/react";

import SeoWrapper from "@/components/seo-wrapper";
import { initializeTheme } from "@/hooks/use-appearance";

import "../css/app.css";

void createInertiaApp({
  layout: () => SeoWrapper,
  strictMode: true,
  progress: {
    color: "#4B5563",
  },
});

initializeTheme();
