import type { FamilyTask } from "@dayweave/contracts";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { useWorkspace } from "./useWorkspace";

export function useTaskList(
  list: () => Promise<FamilyTask[]>,
  run: ReturnType<typeof useWorkspace>["run"],
) {
  const [tasks, setTasks] = useState<FamilyTask[]>();
  const [failed, setFailed] = useState(false);
  const initialLoad = useRef<Promise<void> | null>(null);

  const load = () => run(async () => {
    try {
      setTasks(await list());
      setFailed(false);
    } catch (error) {
      setFailed(true);
      throw error;
    }
  });

  const start = useEffectEvent(load);

  useEffect(() => {
    // 同一成员面板只请求一次，避免旧列表覆盖后续勾选。
    initialLoad.current ??= start();
  }, []);

  function replaceTask(next: FamilyTask) {
    setTasks((items) => items?.map((item) => item.taskId === next.taskId ? next : item));
  }

  return { tasks, setTasks, replaceTask, failed, load };
}
