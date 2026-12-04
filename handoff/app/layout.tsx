import type { Metadata } from "next";
import type { ReactNode } from "react";
import { DesignMount } from "./design-mount";
import "./globals.css";

export const metadata: Metadata = {
  title: "Handoff — Inspect first. Pay safe.",
  description:
    "Peer-to-peer escrow for physical meetups. Lock RUSD in a Fiber hold invoice, inspect in person, then release or cancel.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <meta name="theme-color" content="#D4D4D4" />
        <link
          href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-[#D4D4D4] text-[#181818] antialiased selection:bg-[#B23C00]/20 selection:text-[#181818]">
        <DesignMount>{children}</DesignMount>
      </body>
    </html>
  );
}
