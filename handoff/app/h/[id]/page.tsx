"use client";

import { Suspense } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { BuyerHandoffPage } from "@/design/pages/BuyerHandoffPage";

function HandoffRoute() {
  const params = useParams();
  const search = useSearchParams();
  const router = useRouter();

  const rawId = params?.id;
  const id = Array.isArray(rawId) ? (rawId[0] ?? "") : (rawId ?? "");
  const role: "buyer" | "seller" = search.get("view") === "seller" ? "seller" : "buyer";

  return (
    <BuyerHandoffPage
      handoffId={id}
      initialViewRole={role}
      onNavigate={(path) => router.push(path)}
    />
  );
}

export default function HandoffPage() {
  return (
    <Suspense fallback={<div className="min-h-[40vh]" />}>
      <HandoffRoute />
    </Suspense>
  );
}
