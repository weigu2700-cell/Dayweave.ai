"use client";

import { usePathname } from "@platform/navigation";
import { useRef } from "react";
import { CompletionContext, type Completion } from "../../hooks/usePendingCompletion";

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
