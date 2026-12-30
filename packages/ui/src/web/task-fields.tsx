import { taskDraftSchema, type CreateTask } from "@dayweave/contracts";
import { memberIdSchema } from "@dayweave/contracts/identifiers";
import { ChevronDown, UserRound } from "lucide-react";
import { categoryColors } from "../index";
import { Avatar } from "./avatar";
import { ScheduleFields } from "./schedule-fields";

type TaskFieldsProps = {
  value: CreateTask;
  assignees?: { id: string; name: string }[];
  onChange: (fields: Partial<Omit<CreateTask, "title">>) => void;
};

const categories = taskDraftSchema.shape.category;

export function TaskFields({ value, assignees, onChange }: TaskFieldsProps) {
  const person = assignees?.find(({ id }) => id === value.assigneeId);
  return (
    <>
      <ScheduleFields value={value} onChange={({ date, time }) => onChange({ date, time: time ?? undefined })} />
      <label>
        <span data-caption>分类</span>
        <span data-prefix><i className="size-2 rounded-full" style={{ background: categoryColors[value.category] }} /></span>
        <select aria-label="分类" value={value.category}
          onChange={(event) => onChange({ category: categories.parse(event.target.value) })}>
          {categories.options.map((name) => <option key={name}>{name}</option>)}
        </select>
        <ChevronDown size={13} aria-hidden />
      </label>
      {assignees && (
        <label>
          <span data-caption>负责人</span>
          <span data-prefix aria-hidden>{person ? <Avatar name={person.name} size={20} /> : <UserRound size={14} />}</span>
          <select aria-label="负责人" className="max-w-44" value={value.assigneeId ?? ""}
            onChange={(event) => onChange({ assigneeId: memberIdSchema.safeParse(event.target.value).data })}>
            <option value="">待认领</option>
            {value.assigneeId && !person && (
              <option value={value.assigneeId} disabled>成员待刷新</option>
            )}
            {assignees.map((member, index) => (
              <option key={member.id} value={member.id}>{member.name === "待认领" ? "家人「待认领」" : member.name}{index === 0 && "（我）"}</option>
            ))}
          </select>
          <ChevronDown size={13} aria-hidden />
        </label>
      )}
    </>
  );
}
