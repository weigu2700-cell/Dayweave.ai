import type { Person } from "./types";

const positions = ["0.3%", "33.42%", "66.56%", "99.67%"];

export function Avatar({ person, size = 24 }: { person: Person; size?: number }) {
  const x = person.portrait === undefined ? undefined : positions[person.portrait];
  return (
    <span
      title={person.name}
      className="inline-grid shrink-0 place-items-center rounded-full bg-blue-100 text-xs text-blue-800 ring-1 ring-white"
      style={{
        width: size, height: size,
        backgroundImage: x ? "var(--portraits)" : undefined,
        backgroundSize: "407% auto",
        backgroundPosition: x ? `${x} 81.5%` : undefined,
      }}
    >
      {!x && Array.from(person.name)[0]}
    </span>
  );
}
