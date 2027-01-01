"use client";

import { createContext, use, useLayoutEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import { Languages } from "lucide-react";
import { createLanguage, preference } from "./locale";

const storageKey = "dayweave.language";
const Settings = createContext<{
  choice: ReturnType<typeof preference>;
  change: (value: string) => void;
  failed: boolean;
} | null>(null);

function initialChoice() {
  try {
    return preference(localStorage.getItem(storageKey));
  } catch {
    return preference(null);
  }
}

function BrowserLanguage({ children }: { children: ReactNode }) {
  const [choice, setChoice] = useState<ReturnType<typeof preference>>(initialChoice);
  const [instance] = useState(() => createLanguage(choice));
  const [failed, setFailed] = useState(false);

  useLayoutEffect(() => {
    function syncLanguage() {
      document.documentElement.lang = instance.resolvedLanguage === "en" ? "en" : "zh-CN";
    }

    syncLanguage();
    instance.on("languageChanged", syncLanguage);

    return () => {
      instance.off("languageChanged", syncLanguage);
    };
  }, [instance]);

  function change(value: string) {
    const next = preference(value);
    setChoice(next);
    void instance.changeLanguage(next === "auto" ? undefined : next);

    try {
      localStorage.setItem(storageKey, next);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  return (
    <I18nextProvider i18n={instance}>
      <Settings value={{ choice, change, failed }}>{children}</Settings>
    </I18nextProvider>
  );
}

const subscribe = () => () => {};

// 静态外壳不缓存访客语言。挂载会话和演示前先读取本机偏好。
export function LanguageProvider({ children }: { children: ReactNode }) {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  return ready ? <BrowserLanguage>{children}</BrowserLanguage> : <p role="status">DayWeave.ai…</p>;
}

export function useText() {
  const { t, i18n } = useTranslation();
  const en = i18n.resolvedLanguage === "en";
  return { t, en, locale: en ? "en-US" : "zh-CN" };
}

export function LanguagePicker() {
  const settings = use(Settings);
  const { en, t } = useText();

  if (!settings) {
    throw new Error("Missing LanguageProvider");
  }

  return (
    <div className="relative shrink-0">
      <label className="relative flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm text-slate-600 hover:bg-slate-100 focus-within:ring-2">
        <Languages size={16} aria-hidden />
        <span aria-hidden>{en ? "EN" : "中文"}</span>
        <select aria-label={t("language")} value={settings.choice} onChange={(event) => settings.change(event.target.value)}
          className="absolute inset-0 w-full cursor-pointer opacity-0">
          <option value="auto">{t("automatic")}</option>
          <option value="zh" lang="zh-CN">简体中文</option>
          <option value="en" lang="en">English</option>
        </select>
      </label>
      {settings.failed && <p role="status" className="absolute right-0 z-20 w-48 rounded-lg bg-white p-2 text-xs shadow">
        {t("storageFailed")}
      </p>}
    </div>
  );
}

export function OpeningWorkspace() {
  const { t } = useText();
  return <p role="status">{t("opening")}</p>;
}

// 下载引导和登录页沿用浏览器偏好。工作区使用独立实例，避免切号时回写本机语言。
export function useLocalLanguage() {
  return use(Settings)?.choice ?? "auto";
}

export function WorkspaceLanguage({ choice, change, children }: {
  choice: ReturnType<typeof preference>;
  change: (language: ReturnType<typeof preference>) => void;
  children: ReactNode;
}) {
  const [instance] = useState(() => createLanguage(choice));

  useLayoutEffect(() => {
    void instance.changeLanguage(choice === "auto" ? undefined : choice);
    document.documentElement.lang = instance.resolvedLanguage === "en" ? "en" : "zh-CN";
  }, [choice, instance]);

  const { i18n } = useTranslation();

  useLayoutEffect(() => () => {
    document.documentElement.lang = i18n.resolvedLanguage === "en" ? "en" : "zh-CN";
  }, [i18n]);

  return (
    <I18nextProvider i18n={instance}>
      <Settings value={{ choice, failed: false, change: (value) => change(preference(value)) }}>{children}</Settings>
    </I18nextProvider>
  );
}
