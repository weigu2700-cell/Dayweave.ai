import type { PlanSharing } from "@dayweave/contracts/personal-plans";

type Person = PlanSharing["people"][number];

export const fields = ["title", "schedule", "completed"] as const;
export const labels = { title: "title", schedule: "shareSchedule", completed: "shareCompletion" } as const;

export function audienceKey(person: Person) {
  return person.senderId + ":" + person.recipientId;
}

function displayName(person: Person) {
  return (person.familyName + " · " + person.recipientName).normalize("NFKC").replace(/\s+/gu, " ");
}

export function recipientLabel(person: Person, people: Person[]) {
  const name = displayName(person);
  const others = people.filter((p) => p.recipientId !== person.recipientId);

  if (!name.includes("#") && !others.some((p) => displayName(p) === name)) {
    return name;
  }

  // 同名或名称含分隔符时用足以区分本次名单的编号。
  let length = 8;

  while (length < person.recipientId.length && others.some((p) => p.recipientId.startsWith(person.recipientId.slice(0, length)))) {
    length++;
  }

  return name + " #" + person.recipientId.slice(0, length);
}
