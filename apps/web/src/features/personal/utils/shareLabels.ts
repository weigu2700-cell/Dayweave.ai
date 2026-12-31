import type { useText } from "@/lib/i18n/language";
import type { PlanScope, PlanSharing } from "@dayweave/contracts/personal-plans";

type Person = PlanSharing["people"][number];

export const fields = ["title", "schedule", "completed"] as const;
export const labels = { title: "title", schedule: "shareSchedule", completed: "shareCompletion" } as const;

export function audienceKey(person: Person) {
  return person.senderId + ":" + person.recipientId;
}

function displayName(person: Person) {
  return (person.familyName + " · " + person.recipientName).normalize("NFKC").replace(/\s+/gu, " ");
}

export function scopeLabel(scope: PlanScope, t: ReturnType<typeof useText>["t"], hasTime = true) {
  return scope.mode === "busy" ? t(hasTime ? "shareBusyOnly" : "busyEnds")
    : fields.filter((field) => scope[field]).map((field) => t(labels[field])).join(" · ");
}

export function recipientLabels(people: Person[]) {
  const names = new Map(people.map((person) => [person.recipientId, displayName(person)]));
  const counts = new Map<string, number>();

  for (const name of names.values()) {
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }

  if (counts.size === names.size && ![...names.values()].some((name) => name.includes("#"))) {
    return names;
  }

  // 排序后，和某个 ID 共享最长前缀的 ID 一定在它相邻的两项中。
  // 只排序 ID 副本，保留界面的家庭和成员顺序。
  const ids = [...names.keys()].sort();

  ids.forEach((id, index) => {
    const name = names.get(id);

    if (!name || (!name.includes("#") && counts.get(name) === 1)) {
      return;
    }

    let length = 8;

    while (ids[index - 1]?.startsWith(id.slice(0, length)) || ids[index + 1]?.startsWith(id.slice(0, length))) {
      length++;
    }

    names.set(id, name + " #" + id.slice(0, length));
  });

  return names;
}
