"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { WalletProvider } from "@/components/wallet-provider";
import { HandoffProvider } from "@/design/state/HandoffStore";
import { TopBar } from "@/design/components/TopBar";
import { Footer } from "@/design/components/Footer";

export function DesignShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();

  return (
    <WalletProvider>
      <HandoffProvider>
        <div className="min-h-screen flex flex-col bg-[#D4D4D4] text-[#181818]">
          <TopBar currentPath={pathname} onNavigate={(path) => router.push(path)} />
          <main className="flex-1">{children}</main>
          <Footer onNavigate={(path) => router.push(path)} />
        </div>
      </HandoffProvider>
    </WalletProvider>
  );
}
