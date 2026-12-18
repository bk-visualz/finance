"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Overview } from "@/components/dashboard/overview";
import { Breakdown } from "@/components/dashboard/breakdown";

function Dashboard() {
  const view = useSearchParams().get("view");
  return view === "breakdown" ? <Breakdown /> : <Overview />;
}

export default function Page() {
  return (
    <Suspense>
      <Dashboard />
    </Suspense>
  );
}
