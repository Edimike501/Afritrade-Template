"use client";

import React from "react";
import { useParams } from "next/navigation";
import { Role } from "@afritrade/shared";
import { RequireRole } from "@afritrade/ui";
import { RequirementDetailView } from "@/components/RequirementDetailView";

export default function SupplierRequirementDetailPage() {
  const params = useParams();
  const id = (params?.id as string) ?? "";

  return (
    <RequireRole roles={[Role.SUPPLIER]}>
      <RequirementDetailView
        id={id}
        backHref="/dashboard/requirements"
        isDashboard={true}
      />
    </RequireRole>
  );
}
