import { Hourglass } from "lucide-react";

import ErrorPage from "@/components/error-page";
import type { StaticPageProps } from "@/types";

export default function TooManyRequests(props: StaticPageProps) {
  return <ErrorPage icon={Hourglass} {...props} />;
}
