import { taskDraftSchema, type CreateTask } from "@dayweave/contracts";
import { memberIdSchema } from "@dayweave/contracts/identifiers";
import { ChevronDown, UserRound } from "lucide-react";
import { categoryColors } from "../../index";
import { Avatar } from "../avatar";
import { ScheduleFields } from "./schedule-fields";
import { control, TaskField } from "./task-field";

export { TaskInput } from "./task-field";

const select = `${control} cursor-pointer appearance-none truncate pr-6 pl-8`;
const icon = "pointer-events-none absolute bottom-0 grid h-9 place-items-center text-slate-500";

type TaskFieldsProps = {
  value: CreateTask;
  assignees?: { id: string; name: string }[];
  onChange: (fields: Partial<Omit<CreateTask, "title">>) => void;
};

const categories = taskDraftSchema.shape.category;

export function TaskFields({ value, assignees, onChange }: TaskFieldsProps) {
  const person = assignees?.find(({ id }) => id === value.assigneeId);
  return (
    <div className="grid grid-cols-[1.28fr_1fr_0.9fr_1.35fr] gap-2.5 max-[560px]:grid-cols-2 @max-[521px]/center:grid-cols-2">
      <ScheduleFields value={value} onChange={({ date, time }) => onChange({ date, time: time ?? undefined })} />
      <TaskField label="分类">
        <span className={`${icon} left-2 w-5`}><i className="size-2 rounded-full" style={{ background: categoryColors[value.category] }} /></span>
        <select className={select} aria-label="分类" value={value.category}
          onChange={(event) => onChange({ category: categories.parse(event.target.value) })}>
          {categories.options.map((name) => <option key={name}>{name}</option>)}
        </select>
        <ChevronDown className={`${icon} right-2`} size={13} aria-hidden />
      </TaskField>
      {assignees && (
        <TaskField label="负责人">
          <span className={`${icon} left-2 w-5`} aria-hidden>{person ? <Avatar name={person.name} size={20} /> : <UserRound size={14} />}</span>
          <select aria-label="负责人" className={select} value={value.assigneeId ?? ""}
            onChange={(event) => onChange({ assigneeId: memberIdSchema.safeParse(event.target.value).data })}>
            <option value="">待认领</option>
            {value.assigneeId && !person && (
              <option value={value.assigneeId} disabled>成员待刷新</option>
            )}
            {assignees.map((member, index) => (
              <option key={member.id} value={member.id}>{member.name === "待认领" ? "家人「待认领」" : member.name}{index === 0 && "（我）"}</option>
            ))}
          </select>
          <ChevronDown className={`${icon} right-2`} size={13} aria-hidden />
        </TaskField>
      )}
    </div>
  );
}
