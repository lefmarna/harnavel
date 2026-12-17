import { ShieldX } from "lucide-react";

import ErrorPage from "@/components/error-page";
import type { StaticPageProps } from "@/types";

export default function Forbidden(props: StaticPageProps) {
  return <ErrorPage icon={ShieldX} {...props} />;
}
