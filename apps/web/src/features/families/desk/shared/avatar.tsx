import { Avatar as MemberAvatar } from "@dayweave/ui/web/avatar";
import type { Person } from "../types";

const positions = ["0.3%", "33.42%", "66.56%", "99.67%"];

export function Avatar({ person, size }: { person: Person; size?: number }) {
  const x =
    person.portrait === undefined ? undefined : positions[person.portrait];
  const background = x ? `var(--portraits) ${x} 81.5% / 407% auto` : undefined;
  return (
    <MemberAvatar name={person.name} size={size} background={background} />
  );
}

export function TaskOwner({ person, weekly }: { person: Person; weekly: boolean }) {
  return weekly ? (
    <span title={person.name} className="block max-w-16 truncate rounded-md bg-white/75 px-1.5 py-1 text-xs font-medium text-slate-700">
      {person.name}
    </span>
  ) : <Avatar person={person} size={24} />;
}
