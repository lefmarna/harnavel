import { FileQuestion } from "lucide-react";

import ErrorPage from "@/components/error-page";
import type { StaticPageProps } from "@/types";

export default function NotFound(props: StaticPageProps) {
  return <ErrorPage icon={FileQuestion} {...props} />;
}
