import { localDay } from "@dayweave/contracts/days";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePageActivity } from "@/lib/hooks/use-page-activity";

export function useLocalDay() {
  const [today, setToday] = useState(() => localDay(new Date()));
  const timer = useRef<number | undefined>(undefined);

  const sync = useCallback(function schedule() {
    const now = new Date();
    setToday(localDay(now));
    const midnight = new Date(now);
    midnight.setHours(24, 0, 0, 0);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(schedule, midnight.getTime() - now.getTime());
  }, []);

  usePageActivity(sync);

  useEffect(() => {
    sync();
    return () => clearTimeout(timer.current);
  }, [sync]);

  return today;
}
