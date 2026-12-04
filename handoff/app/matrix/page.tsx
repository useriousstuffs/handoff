"use client";

import { useRouter } from "next/navigation";
import { StateMatrixPage } from "@/design/pages/StateMatrixPage";

export default function MatrixPage() {
  const router = useRouter();
  return <StateMatrixPage onNavigate={(path) => router.push(path)} />;
}
