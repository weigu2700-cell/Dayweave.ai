import { Popover } from "@base-ui/react/popover";
import { useText } from "@/lib/i18n";
import type { Item } from "../types";
import { bands, pointConflicts } from "@dayweave/core/overlap";
import { arrange, clock } from "./layout";
import styles from "./index.module.css";

type Owner = { id: string; name: string; color: string };
type Props = {
  items: Item[];
  first: number;
  owners: Owner[];
  inspect: (item: Item) => void;
};

export function ownerId(item: Item) {
  return item.person?.id ?? item.assigneeId ?? "";
}

const span = (start: number, end: number) =>
  clock(start) + (end > start ? "–" + clock(end) : "");

export function CalendarBlocks({ items, first, owners, inspect }: Props) {
  const { t } = useText();

  return arrange(items).map(({ slots }) => {
    const start = slots[0].start;
    const height =
      Math.max(...slots.map((slot) => Math.max(slot.end, slot.start + 24))) -
      start;

    const rows = slots.map((slot) => {
      const owner = ownerId(slot.item);
      const person = owners.find((p) => p.id === owner);
      return { ...slot, owner, person, time: span(slot.start, slot.end) };
    });

    const marks = bands(rows);
    const points = new Map(
      rows.map((row) => [row.item.taskId, pointConflicts(row, rows)]),
    );

    function block(entries: typeof rows) {
      const lead = entries[0];
      const single = entries.length === 1;
      const top = lead.start;
      const size = height;
      const label = single
        ? lead.item.title
        : t("calendarCount", { count: entries.length });
      const colors = [...new Set(entries.map((entry) => entry.person?.color))];
      const warnings = marks.filter(
        (m) => m.conflicts.length && m.start < top + size && m.end > top,
      );
      const warning =
        warnings.length > 0 ||
        entries.some(({ item }) => points.get(item.taskId)?.length);
      return (
        <Popover.Root
          key={lead.item.taskId}
          onOpenChange={(open, details) => {
            if (single && open && details.reason === "trigger-press") {
              details.cancel();
            }
          }}
        >
          <Popover.Trigger
            openOnHover
            delay={200}
            closeDelay={250}
            aria-label={
              single ? [lead.person?.name, lead.time, label].join(" · ") : label
            }
            onClick={single ? () => inspect(lead.item) : undefined}
            className={styles.block}
            style={{ top: top - start, height: size }}
          >
            {entries.map(({ item, start, end, person }) => (
              <span
                key={item.taskId}
                className={styles.tint}
                style={{
                  background: person?.color,
                  top: start - top,
                  height: end === start ? 24 : end - start,
                }}
              />
            ))}
            {marks.map((mark) => {
              const y = Math.max(top, mark.start);
              const length = Math.min(top + size, mark.end) - y;

              if (length <= 0) {
                return null;
              }

              const conflict = mark.conflicts.length > 0;
              return (
                <span
                  key={y}
                  className={styles.stripe}
                  data-conflict={conflict}
                  style={{ top: y - top, height: length }}
                >
                  {conflict && length >= 18 && (
                    <b>{span(mark.start, mark.end)}</b>
                  )}
                </span>
              );
            })}
            <span className={styles.caption}>
              {colors.map((color) => (
                <i
                  key={color}
                  className="mr-1 inline-block size-2 rounded-full"
                  style={{ background: color }}
                />
              ))}
              {warning && <b className="text-rose-700">⚠ </b>}
              {single ? lead.time : label}
              {size < 43 && " " + lead.item.title}
              {size >= 43 && (
                <span className="block truncate">{lead.item.title}</span>
              )}
            </span>
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Positioner side="right" sideOffset={7} className="z-40">
              <Popover.Popup
                aria-label={label}
                className="grid max-h-(--available-height) w-80 gap-1.5 overflow-auto rounded-xl border border-slate-200 bg-white p-3 shadow-xl"
              >
                {entries.map(({ item, owner, person, time, start, end }) => (
                  <Popover.Close
                    key={item.taskId}
                    onClick={() => inspect(item)}
                    className="block w-full rounded-lg px-3 py-2 text-left hover:brightness-95"
                    style={{
                      background: `color-mix(in srgb, ${person?.color} 9%, var(--surface))`,
                    }}
                  >
                    <span
                      className="block text-xs"
                      style={{ color: person?.color }}
                    >
                      {person?.name}　{time}
                    </span>
                    {points.get(item.taskId)?.map((point) => (
                      <span key={point} className="block text-xs text-rose-700">
                        {t("calendarConflict")} {clock(point)}
                      </span>
                    ))}
                    {warnings
                      .filter(
                        (m) =>
                          start < end &&
                          m.conflicts.includes(owner) &&
                          m.start < end &&
                          m.end > start,
                      )
                      .map((m) => (
                        <span
                          key={m.start}
                          className="block text-xs text-rose-700"
                        >
                          {t("calendarConflict")}{" "}
                          {span(Math.max(start, m.start), Math.min(end, m.end))}
                        </span>
                      ))}
                    <span className="block text-sm wrap-anywhere text-slate-800">
                      {item.title}
                    </span>
                  </Popover.Close>
                ))}
              </Popover.Popup>
            </Popover.Positioner>
          </Popover.Portal>
        </Popover.Root>
      );
    }

    return (
      <div
        className="absolute inset-x-0.5"
        key={slots[0].item.taskId}
        style={{ top: start - first * 60, height }}
      >
        {block(rows)}
      </div>
    );
  });
}
