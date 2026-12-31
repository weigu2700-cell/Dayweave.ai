import type { Message } from "@/lib/i18n/messages";
import { useText } from "@/lib/i18n/language";
import { ApiError } from "@/lib/http/client";
import { Dialog } from "@base-ui/react/dialog";
import type { TrashedTask } from "@dayweave/contracts";
import { ConfirmAction } from "@dayweave/ui/web/confirm-action";
import { CalendarDays, Clock3, Trash2, UserRound, X } from "lucide-react";
import { useEffect, useEffectEvent, useReducer, useState } from "react";
import type { Person, TaskTrash } from "../types";
import motion from "../shared/motion.module.css";

type Props = { trash: TaskTrash; busy: boolean; people: Person[] };

export function TrashPopup({ trash, busy, people }: Props) {
  const { t, locale } = useText();
  const [rows, setRows] = useState<TrashedTask[] | "failed">();
  const [revision, refresh] = useReducer((value: number) => value + 1, 0);
  const [warning, setWarning] = useState<Message | "">("");

  const read = useEffectEvent(trash.list);
  const deny = useEffectEvent(trash.deny);

  // 仅在打开期间读取，跟随桌面的成员核验重新检查资格。
  useEffect(() => {
    let active = true;

    read().then((result) => {
      if (active) {
        setRows(result);
      }
    }, (error: unknown) => {
      if (active && error instanceof ApiError && [401, 403, 404].includes(error.status)) {
        void deny(error);
      } else if (active) {
        setRows("failed");
      }
    });

    return () => {
      active = false;
    };
  }, [revision, trash.members]);

  async function restore(task: TrashedTask) {
    setWarning(await trash.move(task, false));
    refresh();
  }

  return (
    <Dialog.Popup className={`${motion.popup} fixed top-1/2 left-1/2 z-30 flex max-h-[80dvh] w-[min(92vw,536px)] -translate-1/2 flex-col
      overflow-hidden rounded-[18px] bg-white text-slate-900 shadow-2xl`}>
      <header className="flex items-center justify-between border-b border-slate-100 py-3.5 pr-4 pl-6">
        <Dialog.Title className="flex items-center gap-2.5 text-[17px]"><Trash2 size={19} className="text-[#3970f5]" />{t("trash")}</Dialog.Title>
        <Dialog.Close aria-label={t("close")} className="grid size-9 min-h-9 place-items-center rounded-lg bg-transparent p-0 text-slate-500 outline-blue-500 enabled:hover:bg-slate-100"><X size={18} /></Dialog.Close>
      </header>
      {warning && <p role="alert" className="bg-rose-50 px-6 py-3">{t(warning)}</p>}
      {rows === "failed" ? (
        <p role="alert" className="m-6 flex items-center justify-between">
          {t("trashFailed")} <button className="bg-blue-50 text-blue-700 enabled:hover:bg-blue-100" onClick={refresh}>{t("refresh")}</button>
        </p>
      ) : !rows?.length ? (
        <p role="status" className="py-14 text-center text-slate-500">{t(rows ? "emptyTrash" : "loading")}</p>
      ) : (
        <fieldset disabled={busy} className="min-h-0 min-w-0 divide-y divide-slate-100 overflow-y-auto overscroll-contain">
          {rows.map((task) => {
            const name = task.assigneeId
              ? people.find((person) => person.id === task.assigneeId)?.name ?? t("staleMember")
              : t("unassigned");
            const date = new Date(task.expiresAt).toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
            const occurrence = task.weekly && t("occurrence", task.weekly);

            return (
              <div key={task.taskId + task.version} className="flex items-center justify-between gap-4 px-6 py-4 motion-safe:transition-colors hover:bg-slate-50 focus-within:bg-slate-50">
                <div className="grid min-w-0 gap-1 text-[13px] text-slate-600 tabular-nums wrap-anywhere">
                  <strong className="text-[15px] font-semibold text-slate-900">{task.title}</strong>
                  <p className="flex items-center gap-1.5">
                    <CalendarDays size={14} className="shrink-0" />{task.date ?? t("later")} {task.time}
                    {occurrence && <span className="text-blue-700">{occurrence}</span>}
                    <UserRound size={14} className="ml-2 shrink-0" />{name}
                  </p>
                  <time className="flex items-center gap-1.5 text-xs text-slate-500" dateTime={task.expiresAt}><Clock3 size={14} />{t("expires", { date })}</time>
                </div>
                <ConfirmAction destructive={false} label={t("restoreTask")} title={t("restoreTaskTitle", { title: task.title })}
                  description={occurrence
                    ? [occurrence, task.date ?? t("later"), t("restoreImpact", { name })].join(" · ")
                    : t("restoreImpact", { name })}
                  cancelLabel={t("cancel")} confirmLabel={t("confirmRestore")}
                  onConfirm={() => restore(task)} />
              </div>
            );
          })}
        </fieldset>
      )}
    </Dialog.Popup>
  );
}
