import type { CreateTask } from "@dayweave/contracts";
import type { Message } from "@/lib/i18n/messages";
import { type SetStateAction, useEffect, useEffectEvent, useRef, useState } from "react";
import type { Category } from "../types";

export type Seed = { text: string; category: Category; date: string | null; calendar?: { time?: string; endTime?: string } };
type ManualFields = Partial<Omit<CreateTask, "title">>;

const empty: CreateTask = { title: "", category: "其他", date: null };

export function useComposerDraft(
  seed: Seed | undefined,
  busy: boolean,
  generate: (text: string) => Promise<CreateTask | undefined>,
) {
  const input = useRef<HTMLTextAreaElement>(null);
  const revision = useRef(0);
  const [draft, setDraft] = useState<CreateTask>(empty);
  const calendarFields = useRef<ManualFields>({});
  const manual = useRef<ManualFields>({});
  const [undo, setUndo] = useState<CreateTask>();
  const [expanded, setExpanded] = useState(false);
  const [attempt, setAttempt] = useState<{ key: string; id: string; message: Message }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Message | "" | number>("");

  function edit(next: SetStateAction<CreateTask>) {
    revision.current++;
    setDraft(next);
    setExpanded(next !== empty);
    setPending(false);
    setError("");
  }

  function changeFields(fields: ManualFields) {
    // 手动清空的字段也要保留，不能被建议或入口默认值填回。
    if (fields.endTime) {
      // 手动选择的区间在撤销生成时也要成对保留。
      fields = { date: draft.date, time: draft.time, ...fields };
    }

    manual.current = { ...manual.current, ...fields };
    edit((current) => ({ ...current, ...fields }));
  }

  async function suggest(source: CreateTask) {
    if (!source.title.trim()) {
      input.current?.focus();
      return;
    }

    const request = ++revision.current;
    setError("");
    setPending(true);
    const result = await generate(source.title).catch(() => undefined);

    if (request !== revision.current) {
      return;
    }

    setPending(false);

    if (!result) {
      setError("generateFailed");
      return;
    }

    setUndo(source);
    edit({ ...result, ...calendarFields.current, ...manual.current });
  }

  const applySeed = useEffectEvent((value: Seed) => {
    if (busy) {
      return;
    }

    if (value.calendar) {
      const editedCategory = manual.current.category && draft.category !== empty.category;

      if (draft.title.trim() || draft.steps?.length || draft.assigneeId || draft.weeklyCount || attempt || undo ||
          (manual.current.date && draft.date) || (manual.current.time && draft.time) || editedCategory) {
        setError("finishDraft");
      } else {
        manual.current = {};
        calendarFields.current = { date: value.date, ...(value.calendar.time && value.calendar) };
        edit({ ...empty, ...calendarFields.current });
      }

      input.current?.focus();
      return;
    }

    if (value.text && draft.title.trim() && value.text !== draft.title) {
      setError("finishDraft");
      input.current?.focus();
      return;
    }

    if (value.text && draft.title.trim()) {
      void suggest(draft);
      return;
    }

    const next = value.text
      ? { ...draft, title: value.text }
      : { ...draft, category: value.category, date: value.date, time: undefined, endTime: undefined, ...calendarFields.current, ...manual.current };
    setUndo(undefined);
    edit(next);
    input.current?.focus();

    if (value.text) {
      void suggest(next);
    }
  });

  useEffect(() => {
    if (seed) {
      const frame = requestAnimationFrame(() => applySeed(seed));
      return () => cancelAnimationFrame(frame);
    }
  }, [seed]);

  // 保存期间如果用户继续输入，旧请求完成时不能清空新稿。
  function beginSubmission() {
    const submitted = ++revision.current;

    return () => {
      if (submitted !== revision.current) {
        return;
      }

      setUndo(undefined);
      manual.current = {};
      calendarFields.current = {};
      edit(empty);
    };
  }

  function undoSuggestion() {
    if (!undo) {
      return;
    }

    edit({ ...undo, ...manual.current });
    setUndo(undefined);
  }

  return {
    input, draft, edit, changeFields, suggest, expanded, setExpanded,
    attempt, setAttempt, pending, error, setError, beginSubmission,
    undo: undo ? undoSuggestion : undefined,
  };
}
