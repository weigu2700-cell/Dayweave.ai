import type { TaskSchedule } from "@dayweave/contracts";
import { TaskField, TaskInput } from "./task-field";

export { TaskInput } from "./task-field";

type FieldsProps = {
  labels: { date: string; time: string; scheduleDate: string; scheduleTime: string };
  value: { date: string | null; time?: string | null };
  onChange: (schedule: TaskSchedule) => void;
};

export function ScheduleFields({ labels, value, onChange }: FieldsProps) {
  function setDate(date: string) {
    onChange({ date: date || null, time: date ? value.time ?? null : null });
  }

  return (
    <>
      <TaskField label={labels.date}>
        <TaskInput type="date" aria-label={labels.scheduleDate} min="0001-01-01" max="9999-12-31"
          value={value.date ?? ""} onChange={(event) => setDate(event.target.value)} />
      </TaskField>
      <TaskField label={labels.time}>
        <TaskInput type="time" aria-label={labels.scheduleTime} disabled={!value.date} value={value.time ?? ""}
          onChange={(event) => onChange({ date: value.date, time: event.target.value || null })} />
      </TaskField>
    </>
  );
}
