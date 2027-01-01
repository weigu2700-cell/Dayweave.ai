import { taskDraftSchema, type CreateTask } from "@dayweave/contracts";
import { memberIdSchema } from "@dayweave/contracts/identifiers";
import { ChevronDown, UsersRound, UserRound } from "lucide-react";
import { categoryColors } from "../../index";
import { Avatar } from "../avatar";
import { ScheduleFields } from "./schedule-fields";
import { control, TaskField, TaskInput } from "./task-field";

export { control, TaskField, TaskInput } from "./task-field";

const select = `${control} cursor-pointer appearance-none truncate pr-6 pl-8`;
const icon =
  "pointer-events-none absolute bottom-0 grid h-9 place-items-center text-slate-500";

type TaskFieldsProps = {
  labels: React.ComponentProps<typeof ScheduleFields>["labels"] & {
    endTime: string;
    category: string;
    categories: Record<CreateTask["category"], string>;
    assignee: string;
    unassigned: string;
    stale: string;
    self: string;
    memberName: (name: string) => string;
  };
  value: Omit<CreateTask, "steps">;
  rotationLabel?: string;
  assignees?: { id: string; name: string }[];
  onChange: (fields: Partial<Omit<CreateTask, "title" | "steps">>) => void;
};

const categories = taskDraftSchema.shape.category;

export function TaskFields({
  labels,
  value,
  assignees,
  rotationLabel,
  onChange,
}: TaskFieldsProps) {
  const person = assignees?.find(({ id }) => id === value.assigneeId);
  const selected = value.rotation ? "rotation" : (value.assigneeId ?? "");

  function chooseAssignee(id: string) {
    if (rotationLabel && id === "rotation") {
      onChange({
        assigneeId: undefined,
        rotation: value.assigneeId ? [value.assigneeId] : [],
      });
      return;
    }

    const assigneeId = memberIdSchema.safeParse(id).data;
    onChange(
      value.rotation ? { assigneeId, rotation: undefined } : { assigneeId },
    );
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(118px,1fr))] gap-2.5 max-[620px]:grid-cols-2 @max-[580px]/center:grid-cols-2">
      <ScheduleFields
        labels={labels}
        value={value}
        onChange={({ date, time }) =>
          onChange({
            date,
            time: time ?? undefined,
            ...(!time && value.endTime && { endTime: null }),
          })
        }
      />
      {value.time && (
        <TaskField label={labels.endTime}>
          <TaskInput
            type="time"
            aria-label={labels.endTime}
            value={value.endTime ?? ""}
            onChange={(event) =>
              onChange({ endTime: event.target.value || null })
            }
          />
        </TaskField>
      )}
      <TaskField label={labels.category}>
        <span className={`${icon} left-2 w-5`}>
          <i
            className="size-2 rounded-full"
            style={{ background: categoryColors[value.category] }}
          />
        </span>
        <select
          className={select}
          aria-label={labels.category}
          value={value.category}
          onChange={(event) =>
            onChange({ category: categories.parse(event.target.value) })
          }
        >
          {categories.options.map((name) => (
            <option key={name} value={name}>
              {labels.categories[name]}
            </option>
          ))}
        </select>
        <ChevronDown className={`${icon} right-2`} size={13} aria-hidden />
      </TaskField>
      {assignees && (
        <TaskField label={labels.assignee}>
          <span className={`${icon} left-2 w-5`} aria-hidden>
            {value.rotation ? (
              <UsersRound size={15} className="text-blue-600" />
            ) : person ? (
              <Avatar name={person.name} size={20} />
            ) : (
              <UserRound size={14} />
            )}
          </span>
          <select
            aria-label={labels.assignee}
            className={select}
            value={selected}
            onChange={(event) => chooseAssignee(event.target.value)}
          >
            <option value="">{labels.unassigned}</option>
            {rotationLabel && <option value="rotation">{rotationLabel}</option>}
            {value.assigneeId && !person && (
              <option value={value.assigneeId} disabled>
                {labels.stale}
              </option>
            )}
            {assignees.map((member, index) => (
              <option key={member.id} value={member.id}>
                {[labels.unassigned, labels.stale, rotationLabel].includes(
                  member.name,
                )
                  ? labels.memberName(member.name)
                  : member.name}
                {index === 0 && labels.self}
              </option>
            ))}
          </select>
          <ChevronDown className={`${icon} right-2`} size={13} aria-hidden />
        </TaskField>
      )}
    </div>
  );
}
