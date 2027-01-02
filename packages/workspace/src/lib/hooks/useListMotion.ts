import { useAutoAnimate } from "@formkit/auto-animate/react";
import { useLayoutEffect } from "react";
import { useAccount } from "@/components/AccountPanel";

export function useListMotion<T extends Element>(duration: number) {
  const { profile } = useAccount();
  // 始终初始化观察器，下面统一响应系统与账号偏好，避免首次禁用后无法恢复。
  const [ref, enable] = useAutoAnimate<T>({
    duration, animations: { remove: false }, disrespectUserMotionPreference: true,
  });

  useLayoutEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => enable(!media.matches && !profile?.reduceMotion);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [enable, profile?.reduceMotion]);

  return ref;
}
