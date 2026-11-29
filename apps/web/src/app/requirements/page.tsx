"use client";

import { RequirementsFeed } from "@/components/RequirementsFeed";

export default function RequirementsPage() {
  return <RequirementsFeed baseHref="/requirements" isDashboard={false} />;
}
