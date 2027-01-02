import { useEffect, useEffectEvent } from "react";

type ActivityOptions = {
  initialAndPageShow?: boolean;
  visibleIntervalMs?: number;
};

// 只复用浏览器订阅。是否同步隐藏页面、如何使旧请求失效由各使用方决定。
export function usePageActivity(
  onChange: (signal: AbortSignal) => void,
  { initialAndPageShow = false, visibleIntervalMs }: ActivityOptions = {},
) {
  const notify = useEffectEvent(onChange);

  useEffect(() => {
    const controller = new AbortController();
    const options = { signal: controller.signal };
    const update = () => notify(controller.signal);
    window.addEventListener("focus", update, options);
    document.addEventListener("visibilitychange", update, options);

    if (initialAndPageShow) {
      window.addEventListener("pageshow", update, options);
      update();
    }

    // 隐藏事件仍要通知业务清理分享内容，仅跳过后台定时刷新。
    const timer = visibleIntervalMs && window.setInterval(() => {
      if (!document.hidden) {
        update();
      }
    }, visibleIntervalMs);

    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [initialAndPageShow, visibleIntervalMs]);
}
