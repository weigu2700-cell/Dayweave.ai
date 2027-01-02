import type { CreateTask, FamilyMemberSummary, TaskAdjustment, TaskEdit } from "@dayweave/contracts";
import { matchTransfer, prepareDraftInput } from "@dayweave/contracts/draft-assignee";
import { localDay } from "@dayweave/contracts/days";
import type { taskApi } from "../api/tasks";
import type { useWorkspace } from "../hooks/useWorkspace";

export type TaskSuggestion = TaskAdjustment & { assigneeId: TaskEdit["assigneeId"] | undefined };

export function taskSuggestions(
  api: ReturnType<typeof taskApi>,
  members: readonly FamilyMemberSummary[],
  run: ReturnType<typeof useWorkspace>["run"],
) {
  async function generate(text: string) {
    let draft: CreateTask | undefined;

    await run(async () => {
      const input = prepareDraftInput(text, members);
      const suggestion = await api.generate(input.text, localDay(new Date()));

      if (suggestion) {
        draft = { ...suggestion, assigneeId: input.assigneeId };
      }
    });

    return draft;
  }

  async function suggest(text: string) {
    let result: TaskSuggestion | undefined;

    await run(async () => {
      const schedule = await api.adjust(text, localDay(new Date()));
      result = { ...schedule, assigneeId: matchTransfer(text, members) };
    });

    return result;
  }

  return { generate, suggest };
}
