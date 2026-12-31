import type { Message } from "@/lib/i18n/messages";
import { createContext, use, type RefObject } from "react";

export type Completion = { destination: string; message: Message };
export const CompletionContext = createContext<RefObject<Completion | null> | null>(null);

export function usePendingCompletion() {
  const pending = use(CompletionContext);

  if (!pending) {
    throw new Error("缺少 FamilyNavigation");
  }

  return pending;
}
