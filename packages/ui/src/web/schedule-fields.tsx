import type { TaskSchedule } from "@dayweave/contracts";
import { TaskField, TaskInput } from "./task-field";

type FieldsProps = {
  value: { date: string | null; time?: string | null };
  onChange: (schedule: TaskSchedule) => void;
};

export function ScheduleFields({ value, onChange }: FieldsProps) {
  function setDate(date: string) {
    onChange({ date: date || null, time: date ? value.time ?? null : null });
  }

  return (
    <>
      <TaskField label="日期">
        <TaskInput type="date" aria-label="安排日期" min="0001-01-01" max="9999-12-31"
          value={value.date ?? ""} onChange={(event) => setDate(event.target.value)} />
      </TaskField>
      <TaskField label="时间">
        <TaskInput type="time" aria-label="安排时间" disabled={!value.date} value={value.time ?? ""}
          onChange={(event) => onChange({ date: value.date, time: event.target.value || null })} />
      </TaskField>
    </>
  );
}
