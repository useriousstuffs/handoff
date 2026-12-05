"use client";

import { useRouter } from "next/navigation";
import { RentPage } from "@/design/pages/RentPage";

export default function RentRoutePage() {
  const router = useRouter();
  return <RentPage onNavigate={(path) => router.push(path)} />;
}
