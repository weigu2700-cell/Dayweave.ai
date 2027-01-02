export function preference(value: unknown) {
  return value === "en" || value === "zh" ? value : "auto";
}

// 显式选择优先，其次取宿主语言。其他语言沿用中文回退。
export function resolveLanguage(choice: unknown, deviceLanguage?: string) {
  const selected = preference(choice);
  return selected === "auto" ? (/^en(?:-|$)/i.test(deviceLanguage ?? "") ? "en" : "zh") : selected;
}
