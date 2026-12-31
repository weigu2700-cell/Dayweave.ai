import type { KeyboardEvent } from "react";

export function isGenerateKey(event: KeyboardEvent) {
  // 部分输入法在确认候选字时已结束组合，但仍会发出 229。
  return event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing && event.keyCode !== 229;
}
