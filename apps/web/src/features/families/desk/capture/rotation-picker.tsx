import { useText } from "@/lib/i18n/language";
import { memberIdSchema, type MemberId } from "@dayweave/contracts/identifiers";
import type { CreateTask } from "@dayweave/contracts";
import { Avatar } from "@dayweave/ui/web/avatar";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useId, useLayoutEffect, useRef } from "react";
import type { Person } from "../types";

type Props = {
  people: Person[];
  order: MemberId[];
  limit: number;
  issue?: ReturnType<typeof rotationIssue>;
  change: (order: MemberId[]) => void;
};

const arrow = "size-8 shrink-0 enabled:hover:bg-blue-100 disabled:opacity-30";

export function rotationIssue({ rotation, weeklyCount }: CreateTask, people?: Person[], unconfirmed = false) {
  if (!rotation || !weeklyCount) {
    return;
  }

  if (rotation.some((id) => !people?.some((person) => person.id === id))) {
    return unconfirmed ? "rotationRetry" : "rotationStale";
  }

  if (rotation.length < 2 || rotation.length > weeklyCount) {
    return "rotationSize";
  }
}

export function RotationPicker({ people, order, limit, issue, change }: Props) {
  const { t } = useText();
  const description = useId();
  const group = useRef<HTMLDivElement>(null);
  const focus = useRef<MemberId | null>(null);
  const names = new Map(people.map(({ id, name }) => [memberIdSchema.parse(id), name]));
  const ids = [...new Set([...order, ...names.keys()])];

  useLayoutEffect(() => {
    if (focus.current) {
      const moved = group.current?.querySelector<HTMLButtonElement>(`[data-member="${focus.current}"]`);
      (moved ?? group.current?.querySelector("button:enabled"))?.focus();
      focus.current = null;
    }
  }, [order]);

  function move(index: number, to: number) {
    if (to < 0 || to >= order.length) {
      return;
    }

    focus.current = order[index];
    const next = [...order];
    [next[index], next[to]] = [next[to], next[index]];
    change(next);
  }

  return (
    <div ref={group} role="group" aria-label={t("rotationOrder")} className="order-1 flex w-full flex-wrap items-center gap-1.5">
      {ids.map((id, i) => {
        const selected = i < order.length;
        const name = names.get(id) ?? t("formerMember", { index: i + 1 });
        const earlier = t("rotateEarlier", { name });
        const later = t("rotateLater", { name });

        return (
          <div key={id} className={`flex max-w-full items-center rounded-lg border ${selected ? "border-blue-200 bg-blue-50" : "border-slate-200"}`}>
            <button type="button" data-member={id} aria-pressed={selected} aria-label={name}
              aria-describedby={selected ? `${description}-${i}` : undefined}
              disabled={!selected && order.length >= limit} aria-keyshortcuts={selected ? "Alt+ArrowLeft Alt+ArrowRight" : undefined}
              className="min-w-0 aria-pressed:text-blue-800" title={name}
              onClick={() => {
                focus.current = id;
                change(selected ? order.filter((value) => value !== id) : [...order, id]);
              }}
              onKeyDown={(event) => {
                if (selected && event.altKey && ["ArrowLeft", "ArrowRight"].includes(event.key)) {
                  event.preventDefault();
                  move(i, i + (event.key === "ArrowLeft" ? -1 : 1));
                }
              }}>
              {selected
                ? <span className="grid size-5 shrink-0 place-items-center rounded-full bg-blue-600 text-xs text-white">{i + 1}</span>
                : <Avatar name={name} size={20} decorative />}
              <span className="truncate">{name}{id === people[0]?.id && t("self")}</span>
              {selected && <X size={13} aria-hidden className="shrink-0" />}
            </button>
            {selected && <>
              <span hidden id={`${description}-${i}`}>{t("rotationPosition", { index: i + 1 })}</span>
              <button type="button" className={arrow} aria-label={earlier} title={`${earlier} (Alt + ←)`} disabled={!i}
                onClick={() => move(i, i - 1)}><ChevronLeft size={15} /></button>
              <button type="button" className={arrow} aria-label={later} title={`${later} (Alt + →)`} disabled={i === order.length - 1}
                onClick={() => move(i, i + 1)}><ChevronRight size={15} /></button>
            </>}
          </div>
        );
      })}
      {issue && <span role="alert" className="text-xs">{t(issue, { limit })}</span>}
    </div>
  );
}
