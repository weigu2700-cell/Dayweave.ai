import type { TaskSchedule } from "@dayweave/contracts";
import { ScheduleFields } from "@dayweave/ui/web/schedule-fields";
import { useRef, useState } from "react";
import type { Item } from "./types";
import styles from "./composer.module.css";

export type ScheduleTask = (item: Item, schedule: TaskSchedule) => Promise<boolean>;

export function ScheduleEditor({ item, save, busy, close }: {
  item: Item;
  save: ScheduleTask;
  busy: boolean;
  close: () => void;
}) {
  const [value, setValue] = useState({ date: item.date, time: item.time ?? null });
  const form = useRef<HTMLFieldSetElement>(null);
  const [failed, setFailed] = useState(false);

  async function submit() {
    const saved = await save(item, value);

    // 等待时用户可能已关掉此详情并打开另一个面板。
    if (!form.current) {
      return;
    }

    if (saved) {
      close();
    } else {
      setFailed(true);
    }
  }

  return (
    <fieldset ref={form} disabled={busy} className={styles.options}>
      <ScheduleFields value={value} onChange={setValue} />
      <button className="px-2" onClick={submit}>保存安排</button>
      {failed && <p role="alert">未能确认，请刷新后核对。</p>}
    </fieldset>
  );
}
