"use client";

import { useRouter } from "next/navigation";
import { LandingPage } from "@/design/pages/LandingPage";

export default function HomePage() {
  const router = useRouter();
  return <LandingPage onNavigate={(path) => router.push(path)} />;
}
