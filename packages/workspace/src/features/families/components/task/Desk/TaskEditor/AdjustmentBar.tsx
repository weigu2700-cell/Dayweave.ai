import type { Message } from "@/lib/i18n/messages";
import { useText } from "@/lib/i18n";
import type { TaskEdit } from "@dayweave/contracts";
import { AgentIcon } from "@dayweave/ui/web/agent-icon";
import { LoaderCircle, Undo2 } from "lucide-react";
import { useState } from "react";
import { isGenerateKey } from "../shared/generateKey";
import type { SuggestEdit } from "../types";

const action = "flex min-h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium";

type Adjustment = { before: TaskEdit; after: TaskEdit };

export function AdjustmentBar({ draft, change, suggest }: {
  draft: TaskEdit;
  change: (value: TaskEdit) => void;
  suggest: SuggestEdit;
}) {
  const { t } = useText();
  const [pending, setPending] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<Message | "">("");
  const [undo, setUndo] = useState<Adjustment>();

  async function generate() {
    setPending(true);
    const result = await suggest(text.trim());
    setPending(false);

    if (!result) {
      setError("suggestFailed");
      return;
    }

    const date = result.date ?? draft.date;
    const time = date ? result.time ?? draft.time : null;
    const assigneeId = result.assigneeId ?? draft.assigneeId;

    if (date === draft.date && time === draft.time && assigneeId === draft.assigneeId) {
      setError("noChanges");
      return;
    }

    const after = { ...draft, date, time, assigneeId };
    setError("");
    setUndo({ before: draft, after });
    change(after);
  }

  function revert({ before, after }: Adjustment) {
    // 保留生成建议后手动调过的字段。
    const restoreTime = draft.time === after.time && draft.endTime === after.endTime;
    const time = restoreTime ? before.time : draft.time;
    const canRestoreDate = draft.date === after.date && (!time || before.date);
    const date = canRestoreDate ? before.date : draft.date;
    const assigneeId = draft.assigneeId === after.assigneeId ? before.assigneeId : draft.assigneeId;
    change({ ...draft, date, time: date ? time : null, assigneeId });
    setError("");
    setUndo(undefined);
  }

  return (
    <>
      <div className="flex items-center gap-1.5 rounded-xl border border-[#dce2ee] bg-white p-1.5 pl-3 focus-within:border-blue-400" aria-busy={pending}>
        <AgentIcon className="shrink-0 text-[#4779ee]" />
        <input className="m-0 h-8 min-w-0 flex-1 border-0 bg-transparent p-0 text-sm outline-none placeholder:text-slate-500"
          aria-label={t("instruction")} placeholder={t("instructionHint")} value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (isGenerateKey(event) && text.trim() && !pending && !event.repeat) {
              void generate();
            }
          }} />
        {undo && (
          <button className={`${action} bg-transparent text-slate-600`}
            aria-label={t("undoSuggestion")} title={t("undoSuggestion")} onClick={() => revert(undo)}>
            <Undo2 size={16} />
          </button>
        )}
        <button className={`${action} min-w-20 bg-blue-50 text-blue-700 enabled:hover:bg-blue-100`}
          aria-label={t("suggest")} title={t("suggest")} disabled={pending || !text.trim()} onClick={generate}>
          {pending ? <LoaderCircle className="motion-safe:animate-spin" size={16} /> : t("suggest")}
        </button>
      </div>
      {error && <span role="alert" className="text-sm text-slate-600">{t(error)}</span>}
    </>
  );
}
