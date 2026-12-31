import { useLayoutEffect, useRef, useState } from "react";
import { Collapsible } from "@base-ui/react/collapsible";
import type { CreatePoll, FamilyPoll, PollChange } from "@dayweave/contracts/polls";
import { Plus, X } from "lucide-react";
import { useText } from "@/lib/i18n/language";
import motion from "../shared/motion.module.css";
import { PollCard } from "./PollCard";
import { PollForm } from "./PollForm";
import type { Scheduling } from "./PollSchedulePanel";

type Props = Scheduling & {
  polls: FamilyPoll[];
  create: (draft: CreatePoll) => Promise<boolean>;
  change: (id: string, change: PollChange) => Promise<boolean>;
};

export function PollBoard({ polls, busy, create, change, people, schedule }: Props) {
  const { t } = useText();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  const focusAfterPublish = useRef(false);

  function close() {
    focusAfterPublish.current = true;
    setOpen(false);
  }

  // 发布成功时触发按钮可能仍处于禁用状态，等表单关闭且按钮可用后再回焦。
  useLayoutEffect(() => {
    if (focusAfterPublish.current && !open && !busy) {
      focusAfterPublish.current = false;
      trigger.current?.focus();
    }
  }, [open, busy]);

  return (
    <div className="mb-5 grid gap-3">
      <Collapsible.Root open={open} onOpenChange={setOpen}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold">{t("pollGroup")}</h3>
          <Collapsible.Trigger ref={trigger} disabled={busy}
            className="min-h-9 gap-1.5 rounded-lg bg-[#3970f5] px-3 text-sm font-medium text-white enabled:hover:bg-[#2e61df] aria-expanded:bg-slate-100 aria-expanded:text-slate-700 aria-expanded:enabled:hover:bg-slate-200">
            {open ? <X size={15} aria-hidden /> : <Plus size={16} aria-hidden />}
            {t(open ? "cancel" : "startPoll")}
          </Collapsible.Trigger>
        </div>
        <Collapsible.Panel className={motion.reveal}>
          <PollForm create={create} busy={busy} close={close} />
        </Collapsible.Panel>
      </Collapsible.Root>
      {polls.map((poll) => (
        <PollCard key={poll.pollId} poll={poll} busy={busy} change={change} people={people} schedule={schedule} />
      ))}
    </div>
  );
}
