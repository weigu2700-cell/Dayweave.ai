"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { AccountProvider } from "@/components/AccountPanel";
import { SessionProvider } from "@dayweave/workspace";

const Preview = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_DESK_PREVIEW === "1"
  ? dynamic(() => import("../test/fixtures/desk-preview").then((module) => module.Preview))
  : null;

export function SessionRoot({ children }: { children: ReactNode }) {
  return Preview ? <AccountProvider expire={() => {}}><Preview /></AccountProvider> : <SessionProvider>{children}</SessionProvider>;
}
