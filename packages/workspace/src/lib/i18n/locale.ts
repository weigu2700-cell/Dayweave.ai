import { createInstance } from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { resources } from "./messages";

export function preference(value: unknown) {
  return value === "en" || value === "zh" ? value : "auto";
}

export function createLanguage(choice: ReturnType<typeof preference>) {
  const instance = createInstance();

  // 仅用浏览器语言检测。手选偏好由界面保存，以便告知存储失败并允许恢复自动。
  void instance.use(LanguageDetector).init({
    resources,
    initAsync: false,
    lng: choice === "auto" ? undefined : choice,
    supportedLngs: ["zh", "en"],
    load: "languageOnly",
    fallbackLng: "zh",
    detection: { order: ["navigator"], caches: [] },
    interpolation: { escapeValue: false },
  });

  return instance;
}
