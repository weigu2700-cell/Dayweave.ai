import { useState } from "react";
import { useAccount } from "@/components/AccountPanel";

// 与首页共用同一个 Desk，切换视图保留位置，明确跳转到某天时恢复完整周视图。
export function useCalendarView(today: string) {
  const { profile } = useAccount();
  const defaultMode = profile?.calendarView ?? "week";
  const [anchor, setAnchor] = useState(today);
  const [excluded, exclude] = useState<string[]>([]);
  const [mode, setMode] = useState<{ members: boolean; initial: typeof defaultMode }>();
  const members = mode?.initial === defaultMode ? mode.members : defaultMode === "members";

  function setMembers(value: boolean) {
    setMode({ members: value, initial: defaultMode });
  }

  function focusDate(date: string) {
    setAnchor(date);
    setMembers(false);
    exclude([]);
  }

  return { anchor, setAnchor, members, setMembers, excluded, exclude, focusDate };
}
