import type { Profile } from "@dayweave/contracts/auth";
import { useLayoutEffect } from "react";

// 主题跟随账号生命周期，退出时连同系统偏好监听一起清理。
export function useAccountTheme(profile?: Profile) {
  const theme = profile?.theme ?? "system";

  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const apply = () => {
      dataset.theme = theme === "system" ? (media.matches ? "dark" : "light") : theme;
      dataset.accent = profile?.accent ?? "indigo";
      dataset.reduceMotion = String(!!profile?.reduceMotion);
    };

    apply();
    media.addEventListener("change", apply);

    return () => {
      media.removeEventListener("change", apply);
      delete dataset.theme;
      delete dataset.accent;
      delete dataset.reduceMotion;
    };
  }, [theme, profile?.accent, profile?.reduceMotion]);
}
