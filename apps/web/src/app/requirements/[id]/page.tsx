"use client";

import { useParams } from "next/navigation";
import { RequirementDetailView } from "@/components/RequirementDetailView";

export default function RequirementDetailPage() {
  const params = useParams();
  const id = params?.id as string;

  return (
    <RequirementDetailView
      id={id}
      backHref="/requirements"
      isDashboard={false}
    />
  );
}
