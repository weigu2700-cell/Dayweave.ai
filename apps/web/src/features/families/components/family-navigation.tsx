"use client";

import { usePathname } from "next/navigation";
import { createContext, use, useRef, type RefObject } from "react";

type Completion = { destination: string; message: string };
const CompletionContext = createContext<RefObject<Completion | null> | null>(null);

export function FamilyNavigation({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const pending = useRef<Completion | null>(null);
  // 切换路径时销毁旧表单和邀请码，仅保留本次写入的结果。
  return (
    <CompletionContext key={pathname} value={pending}>
      {children}
    </CompletionContext>
  );
}

export function usePendingCompletion() {
  const pending = use(CompletionContext);

  if (!pending) {
    throw new Error("缺少 FamilyNavigation");
  }

  return pending;
}
