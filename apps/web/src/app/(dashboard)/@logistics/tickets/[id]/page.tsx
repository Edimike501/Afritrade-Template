"use client";

import React from "react";
import { useParams } from "next/navigation";
import { TicketThreadView } from "@/components/TicketThreadView";

export default function LogisticsTicketDetailPage() {
  const params = useParams();
  const id = (params?.id as string) ?? "";
  return <TicketThreadView id={id} />;
}
