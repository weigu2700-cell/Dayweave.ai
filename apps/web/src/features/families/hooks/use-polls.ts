import { useRef, useState } from "react";
import type { FamilyId } from "@dayweave/contracts/identifiers";
import type { CreatePoll, FamilyPoll, PollChange, PollSchedule } from "@dayweave/contracts/polls";
import { ApiError } from "@/lib/http/client";
import type { Message } from "@/lib/i18n/messages";
import { pollApi } from "../api/polls";

export function usePolls(token: string, familyId: FamilyId, deny: (error: ApiError) => Promise<void>) {
  const api = pollApi(token, familyId);
  const [polls, setPolls] = useState<FamilyPoll[]>();
  const [error, setError] = useState<Message>();
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);

  async function refresh(signal?: AbortSignal) {
    const id = ++generation.current;

    try {
      const latest = await api.list();

      if (!signal?.aborted && id === generation.current) {
        // 读取可能早于改投发起、晚于结束投票完成。已应用的新结果也要使在途写响应失效。
        generation.current++;
        setPolls(latest);
        setError(undefined);
        return true;
      }
    } catch (cause) {
      if (signal?.aborted && !(cause instanceof ApiError && cause.status === 401)) {
        return;
      }

      if (cause instanceof ApiError && [401, 403, 404].includes(cause.status)) {
        await deny(cause);
      } else if (id === generation.current) {
        setError("pollStale");
      }
    }
  }

  async function save(send: () => Promise<FamilyPoll>, assigned = false) {
    const started = generation.current;
    setBusy(true);

    try {
      const saved = await send();

      // 保存期间可能已同步到结束结果，迟到的改投响应不能重开投票。
      if (generation.current !== started) {
        await refresh();
        return true;
      }

      generation.current++;
      setPolls((current = []) => current.some((poll) => poll.pollId === saved.pollId)
        ? current.map((poll) => poll.pollId === saved.pollId ? saved : poll)
        : [saved, ...current]);
      setError(undefined);
      return true;
    } catch (cause) {
      if (assigned && cause instanceof ApiError && cause.status === 404) {
        // 负责人可能刚离组。用投票列表复核当前账号的访问权，避免误清空整张桌面。
        if (await refresh()) {
          setError("invalidAssignee");
        }
      } else if (cause instanceof ApiError && [401, 403, 404].includes(cause.status)) {
        await deny(cause);
      } else if (cause instanceof ApiError && cause.status === 409) {
        if (await refresh()) {
          setError("pollChanged");
        }
      } else {
        setError("unconfirmed");
      }

      return false;
    } finally {
      setBusy(false);
    }
  }

  return {
    polls, busy, error, refresh,
    create: (draft: CreatePoll) => save(() => api.create(draft)),
    schedule: (id: string, draft: PollSchedule) => save(() => api.schedule(id, draft), !!draft.assigneeId),
    change: (id: string, change: PollChange) => save(() => api.change(id, change)),
  };
}
