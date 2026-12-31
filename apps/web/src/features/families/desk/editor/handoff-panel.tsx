import { useId, useState } from "react";
import { Button } from "@base-ui/react/button";
import { Collapsible } from "@base-ui/react/collapsible";
import type { TaskHandoff } from "@dayweave/contracts";
import { memberIdSchema } from "@dayweave/contracts/identifiers";
import { control } from "@dayweave/ui/web/task-fields";
import { ArrowRightLeft, ChevronDown, Clock3 } from "lucide-react";
import type { TaskOverlapIndex } from "@dayweave/contracts/task-overlap";
import { useText } from "@/lib/i18n/language";
import type { Item, Person } from "../types";
import { OverlapNotice } from "../shared/overlap-notice";
import motion from "../shared/motion.module.css";

type Props = {
  overlaps: TaskOverlapIndex;
  item: Item;
  people: Person[];
  dirty: boolean;
  send: (change: TaskHandoff) => void;
};

const action = "min-h-8 shrink-0 rounded-lg px-3 text-[13px] font-medium";
const primary = `${action} bg-[#3970f5] text-white enabled:hover:bg-[#2e61df]`;
const secondary = `${action} bg-transparent text-slate-600 enabled:hover:bg-white`;

export function HandoffPanel({ item, overlaps, people, dirty, send }: Props) {
  const { t } = useText();
  const noticeId = useId();
  const [target, setTarget] = useState("");
  const { assigneeId, handoffTo, version } = item;
  const me = people[0]?.id;
  const responsible = !!me && assigneeId === me;
  const from = people.find((person) => person.id === assigneeId)?.name ?? t("staleMember");

  if (handoffTo) {
    const otherTasks = me === handoffTo && !dirty ? overlaps.others(item, handoffTo) : [];
    const to = people.find((person) => person.id === handoffTo)?.name ?? t("staleMember");

    return (
      <div className={`${motion.preview} grid gap-2 rounded-xl bg-blue-50 px-3 py-2 text-[13px]`}>
        <div className="flex items-center gap-2">
          <Clock3 size={16} className="shrink-0 text-blue-600" aria-hidden />
          <span className="min-w-0 flex-1 text-slate-700 wrap-anywhere">{t("handoffWaiting", { from, to })}</span>
          {responsible && (
            <Button disabled={dirty} className={secondary} onClick={() => send({ action: "withdraw", version })}>
              {t("handoffWithdraw")}
            </Button>
          )}
          {me === handoffTo && <>
            <Button disabled={dirty} className={secondary} onClick={() => send({ action: "reject", version })}>
              {t("handoffReject")}
            </Button>
            <Button disabled={dirty} className={primary} aria-describedby={otherTasks.length ? noticeId : undefined}
              onClick={() => send({ action: "accept", version })}>
              {t("handoffAccept")}
            </Button>
          </>}
        </div>
        <OverlapNotice id={noticeId} tasks={otherTasks} self />
        {dirty && <span className="text-xs text-amber-800">{t("handoffEnds")}</span>}
      </div>
    );
  }

  const candidates = people.filter((person) => person.hasAccount && person.id !== me);

  if (!responsible || !candidates.length || dirty) {
    return null;
  }

  const candidate = candidates.find((person) => person.id === target);
  const recipientId = memberIdSchema.safeParse(candidate?.id).data;
  const otherTasks = recipientId ? overlaps.others(item, recipientId) : [];

  return (
    <Collapsible.Root className="-my-1">
      <Collapsible.Trigger className="group ml-auto flex min-h-8 items-center gap-1.5 rounded-lg bg-transparent px-2 text-[13px] font-medium text-blue-700 enabled:hover:bg-blue-50">
        <ArrowRightLeft size={14} aria-hidden />{t("handoffRequest")}
        <ChevronDown size={14} aria-hidden className="group-aria-expanded:rotate-180" />
      </Collapsible.Trigger>
      <Collapsible.Panel className={`${motion.reveal} grid gap-2`}>
        <div className="mt-1 flex items-center gap-2 rounded-xl bg-blue-50 p-2">
          <span className="mx-1 flex-1 text-xs text-slate-600">{t("handoffUntil")}</span>
          <select aria-label={t("handoffRecipient")} className={`${control} flex-[0_1_11rem] cursor-pointer truncate`}
            value={recipientId ?? ""} onChange={(event) => setTarget(event.target.value)}>
            <option disabled value="">{t("handoffChoose")}</option>
            {candidates.map(({ id, name }) => (
              <option key={id} value={id}>{name === t("handoffChoose") ? t("memberName", { name }) : name}</option>
            ))}
          </select>
          <Button className={primary} disabled={!recipientId} aria-describedby={otherTasks.length ? noticeId : undefined}
            onClick={() => recipientId && send({ action: "request", version, recipientId })}>
            {t("handoffSend")}
          </Button>
        </div>
        <OverlapNotice id={noticeId} tasks={otherTasks} name={candidate?.name} />
      </Collapsible.Panel>
    </Collapsible.Root>
  );
}
