import type { ComponentProps } from "react";
import { useRef, useState } from "react";
import type { Message } from "@/lib/i18n/messages";
import { useText } from "@/lib/i18n";
import { editableTask, taskEditSchema, type TaskEdit } from "@dayweave/contracts";
import type { TaskFields } from "@dayweave/ui/web/task-fields";
import type { Item, Person } from "../types";
import { changes } from "./changes";

export type EditTask = (item: Item, draft: TaskEdit) => Promise<Message | "">;

type FieldChange = Parameters<ComponentProps<typeof TaskFields>["onChange"]>[0];

type Options = {
  item: Item;
  items: Item[];
  people: Person[];
  changed: boolean;
  save: EditTask;
  close: () => void;
};

// 表单状态、校验和提交集中在这里，弹窗只负责布局。
export function useTaskEditorForm({ item, items, people, changed, save, close }: Options) {
  const { t } = useText();
  const form = useRef<HTMLFieldSetElement>(null);
  const [draft, setDraft] = useState(() => editableTask(item));
  const [error, setError] = useState<Message | "" | number>("");
  const parsed = taskEditSchema.safeParse(draft);
  const preview = changes(item, parsed.data ?? draft, people, t);

  const current = !changed && items.find((task) => task.taskId === item.taskId && !task.completed);
  const timeChanged = draft.time !== (item.time ?? null);
  const timeOnly = parsed.success && preview.length === (timeChanged ? 1 : 0);

  function updateFields(fields: FieldChange) {
    const next = { ...draft, ...fields };

    if (error === "invalidEnd" && (!next.endTime || (next.time && next.endTime > next.time))) {
      setError("");
    }

    setDraft({
      ...next,
      time: next.time ?? null,
      assigneeId: next.assigneeId ?? null,
    });
  }

  function updateSteps(steps: TaskEdit["steps"]) {
    setError("");
    setDraft({ ...draft, steps });
  }

  function chooseDate(date: string) {
    setDraft((current) => ({ ...current, date }));
  }

  async function submit() {
    if (!parsed.success) {
      const [field, index] = parsed.error.issues[0].path;

      if (field === "steps" && typeof index === "number") {
        form.current?.querySelector<HTMLInputElement>(`[data-step="${index}"]`)?.focus();
        setError(index + 1);
      } else {
        setError(draft.endTime && (!draft.time || draft.endTime <= draft.time) ? "invalidEnd" : "invalidEdit");
      }

      return;
    }

    const failure = await save(item, parsed.data);

    // 保存期间弹窗可能已关闭，旧响应只能操作原来的表单。
    if (!form.current) {
      return;
    }

    if (failure) {
      setError(failure);
    } else {
      close();
    }
  }

  return {
    form, draft, setDraft, error, setError, parsed, preview, current, timeOnly,
    submit, updateFields, updateSteps, chooseDate,
  };
}
