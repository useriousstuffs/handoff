"use client";

import { useRouter } from "next/navigation";
import { SellerDeskPage } from "@/design/pages/SellerDeskPage";

export default function SellPage() {
  const router = useRouter();
  return <SellerDeskPage onNavigate={(path) => router.push(path)} />;
}
