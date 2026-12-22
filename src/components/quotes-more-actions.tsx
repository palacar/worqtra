"use client";

import { LayoutTemplate } from "lucide-react";
import { MoreMenu } from "@/components/more-menu";

export function QuotesMoreActions() {
  return <MoreMenu items={[{ label: "Templates", icon: LayoutTemplate, href: "/estimates/templates" }]} />;
}
