import type { TaskAdjustment, TaskEdit } from "@dayweave/contracts";
import { Sparkles, Undo2 } from "lucide-react";
import { useState } from "react";
import styles from "./composer.module.css";

type Adjustment = { before: TaskEdit; after: TaskEdit };
type Suggestion = TaskAdjustment & { assigneeId: TaskEdit["assigneeId"] | undefined };
export type SuggestEdit = (text: string) => Promise<Suggestion | undefined>;

export function AdjustmentBar({ draft, change, suggest }: {
  draft: TaskEdit;
  change: (value: TaskEdit) => void;
  suggest: SuggestEdit;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [undo, setUndo] = useState<Adjustment>();

  async function generate() {
    const result = await suggest(text.trim());

    if (!result) {
      setError("未能生成建议，请重试或手动修改。");
      return;
    }

    const date = result.date ?? draft.date;
    const time = date ? result.time ?? draft.time : null;
    const assigneeId = result.assigneeId ?? draft.assigneeId;

    if (date === draft.date && time === draft.time && assigneeId === draft.assigneeId) {
      setError("没有可应用的变更，请明确日期、钟点或接手人。");
      return;
    }

    const after = { ...draft, date, time, assigneeId };
    setError("");
    setUndo({ before: draft, after });
    change(after);
  }

  function revert({ before, after }: Adjustment) {
    // 保留生成建议后手动调过的字段。
    const time = draft.time === after.time ? before.time : draft.time;
    const canRestoreDate = draft.date === after.date && (!time || before.date);
    const date = canRestoreDate ? before.date : draft.date;
    const assigneeId = draft.assigneeId === after.assigneeId ? before.assigneeId : draft.assigneeId;
    change({ ...draft, date, time: date ? time : null, assigneeId });
    setError("");
    setUndo(undefined);
  }

  return (
    <>
      <div className={styles.bar}>
        <input aria-label="调整指令" placeholder="改到明天下午四点，交给小林" value={text}
          onChange={(event) => setText(event.target.value)} />
        {undo && <button aria-label="撤销建议" title="撤销建议" onClick={() => revert(undo)}><Undo2 size={16} /></button>}
        <button aria-label="生成调整建议" title="生成调整建议" disabled={!text.trim()} onClick={generate}>
          <Sparkles size={16} />
        </button>
      </div>
      {error && <span role="alert" className="text-sm text-slate-600">{error}</span>}
    </>
  );
}
