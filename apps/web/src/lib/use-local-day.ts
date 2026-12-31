import { localDay } from "@dayweave/contracts/days";
import { useEffect, useState } from "react";

export function useLocalDay() {
  const [today, setToday] = useState(() => localDay(new Date()));

  useEffect(() => {
    let timer: number;

    function sync() {
      const now = new Date();
      setToday(localDay(now));
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      clearTimeout(timer);
      timer = window.setTimeout(sync, midnight.getTime() - now.getTime());
    }

    sync();
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  return today;
}
