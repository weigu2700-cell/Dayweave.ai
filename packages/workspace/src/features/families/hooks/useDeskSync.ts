import { watchChanges } from "../api/changes";
import { needsFamilyAccessCheck } from "@dayweave/api-client/access";
import type { FamilyMemberSummary, FamilyNote, FamilySummary, FamilyTask } from "@dayweave/contracts";
import { useEffect, useEffectEvent, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { ApiError } from "@/lib/api/client";
import { memberApi } from "../../members/api/members";
import { noteApi } from "../api/note";
import { usePageActivity } from "@/lib/hooks/usePageActivity";
import { useInbox } from "./useInbox";
import { usePolls } from "./usePolls";
import { taskApi } from "../api/tasks";

export function useDeskSync(
  token: string,
  family: FamilySummary,
  busy: boolean,
  tasks: FamilyTask[] | undefined,
  setTasks: Dispatch<SetStateAction<FamilyTask[] | undefined>>,
  deny: (error: ApiError) => Promise<void>,
) {
  const [members, setMembers] = useState<FamilyMemberSummary[]>();
  const [latest, setLatest] = useState<FamilyNote>();
  const [stale, setStale] = useState(false);

  const inbox = useInbox(token, family.familyId, deny);
  const syncInbox = useEffectEvent(() => inbox.retry());
  const votes = usePolls(token, family.familyId, deny);
  const syncPolls = useEffectEvent((signal: AbortSignal) => votes.refresh(signal));
  const refreshNow = useRef<((tasksOnly?: boolean) => void) | null>(null);
  const idle = useEffectEvent(() => !busy);

  const sync = useEffectEvent(async (signal: AbortSignal, isLatest: () => boolean) => {
    // 任一读取确认失权就立即退出，不能被另一个请求的网络错误掩盖。
    async function read<T>(request: Promise<T>) {
      try {
        return await request;
      } catch (error) {
        if (!signal.aborted && needsFamilyAccessCheck(error)) {
          await deny(error);
        }
      }
    }

    async function roster() {
      const list = await memberApi(token, family).list();

      // 同一账号退组再加入会获得新的成员 ID。
      if (!list.some((member) => member.memberId === family.memberId)) {
        throw new ApiError(404);
      }

      // 轮值和交接需要及时反映离组成员，不等待便签或记事读取完成。
      if (!signal.aborted && isLatest()) {
        setMembers(list);
      }

      return list;
    }

    const [people, items, note] = await Promise.all([
      read(roster()),
      read(taskApi(token, family.familyId).list(signal)),
      read(noteApi(token, family.familyId)()),
    ]);

    if (signal.aborted || !isLatest()) {
      return;
    }

    setStale(!navigator.onLine || !people || !items || !note);

    if (!people) {
      return;
    }

    setLatest(note?.note);

    if (items && tasks && !busy && idle()) {
      // 起止两端都要空闲。期间若已完成写入，保留新列表，下一轮再核对。
      setTasks((current) => current === tasks ? items : current);
    }
  });

  usePageActivity(() => refreshNow.current?.(), { visibleIntervalMs: 30_000 });

  useEffect(() => {
    const lifetime = new AbortController();
    const { signal } = lifetime;
    let generation = 0;

    function refresh() {
      refreshDesk();
    }

    function refreshDesk(tasksOnly = false) {
      if (!document.hidden) {
        // 返回前台时重新核权。较早的轮次仍可报告失权，但不能回填数据。
        const id = ++generation;

        void syncInbox();

        if (!tasksOnly) {
          void syncPolls(signal);
        }

        void sync(signal, () => id === generation);
      }
    }

    void syncInbox();
    void syncPolls(signal);
    refreshNow.current = refreshDesk;
    window.addEventListener("offline", () => setStale(true), { signal });
    window.addEventListener("online", refresh, { signal });

    return () => {
      refreshNow.current = null;
      lifetime.abort();
    };
  }, []);

  const denied = useEffectEvent(deny);
  const ready = !!tasks && !busy;
  const subscribed = useRef(false);

  // 写入只暂停订阅。已确认支持通知的家庭在恢复时返回 404 也表示失权。
  useEffect(() => {
    subscribed.current = false;
  }, [token, family.familyId, family.memberId]);

  useEffect(() => {
    if (ready) {
      return watchChanges(token, family.familyId, subscribed, () => refreshNow.current?.(), (error) => denied(error));
    }
  }, [ready, token, family.familyId, family.memberId]);

  const refresh = () => refreshNow.current?.();

  async function schedule(...args: Parameters<typeof votes.schedule>) {
    const saved = await votes.schedule(...args);
    // 另一位家人可能先完成创建，冲突后也要同步记事。
    refreshNow.current?.(true);
    return saved;
  }

  return { members, latest, stale, inbox: { ...inbox, refreshDesk: refresh }, votes: { ...votes, schedule }, refresh };
}
