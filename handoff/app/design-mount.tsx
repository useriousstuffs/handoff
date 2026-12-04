"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";

const DesignShell = dynamic(
  () => import("@/components/design-shell").then((module) => module.DesignShell),
  {
    ssr: false,
    loading: () => <div className="min-h-screen bg-[#D4D4D4]" />,
  },
);

export function DesignMount({ children }: { children: ReactNode }) {
  return <DesignShell>{children}</DesignShell>;
}
