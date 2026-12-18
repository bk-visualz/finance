"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { TxnGrid } from "@/components/transactions/grid";
import { RulesView } from "@/components/transactions/rules";

function Inner() {
  const view = useSearchParams().get("view");
  if (view === "rules") return <RulesView />;
  return <TxnGrid status={view === "pending" ? "pending" : view === "excluded" ? "excluded" : "posted"} />;
}

export default function TransactionsPage() {
  return (
    <Suspense>
      <Inner />
    </Suspense>
  );
}
