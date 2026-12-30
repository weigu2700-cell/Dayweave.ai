import { taskDraftSchema, type CreateTask } from "@dayweave/contracts";
import { memberIdSchema } from "@dayweave/contracts/identifiers";
import { ScheduleFields } from "./schedule-fields";

type TaskFieldsProps = {
  value: CreateTask;
  assignees?: { id: string; name: string }[];
  onChange: (fields: Partial<Omit<CreateTask, "title">>) => void;
};

const categories = taskDraftSchema.shape.category;

export function TaskFields({ value, assignees, onChange }: TaskFieldsProps) {
  return (
    <>
      <ScheduleFields value={value} onChange={({ date, time }) => onChange({ date, time: time ?? undefined })} />
      <select aria-label="分类" value={value.category}
        onChange={(event) => onChange({ category: categories.parse(event.target.value) })}>
        {categories.options.map((name) => <option key={name}>{name}</option>)}
      </select>
      {assignees && (
        <select aria-label="负责人" className="max-w-44" value={value.assigneeId ?? ""}
          onChange={(event) => onChange({ assigneeId: memberIdSchema.safeParse(event.target.value).data })}>
          <option value="">待认领</option>
          {value.assigneeId && !assignees.some(({ id }) => id === value.assigneeId) && (
            <option value={value.assigneeId} disabled>成员待刷新</option>
          )}
          {assignees.map((person, index) => (
            <option key={person.id} value={person.id}>{person.name === "待认领" ? "家人「待认领」" : person.name}{index === 0 && "（我）"}</option>
          ))}
        </select>
      )}
    </>
  );
}
