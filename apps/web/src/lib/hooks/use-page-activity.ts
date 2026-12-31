import { useEffect, useEffectEvent } from "react";

// 只复用浏览器订阅。是否同步隐藏页面、如何使旧请求失效由各使用方决定。
export function usePageActivity(onChange: (signal: AbortSignal) => void, initialAndPageShow = false) {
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

    return () => controller.abort();
  }, [initialAndPageShow]);
}
